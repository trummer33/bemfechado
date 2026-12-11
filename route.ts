/**
 * POST /api/webhook/whatsapp — Evolution API e Z-API.
 * Origem: Agente 2. Integração com o schema do Agente 1:
 * - status 'em_negociacao' (enum status_orcamento, mesmo id do dashboard);
 * - ultima_resposta_em -> orcamentos.ultimo_contato;
 * - ultima_mensagem_cliente -> followups_log.resposta_cliente (último follow-up);
 * - disparos_agendados (tabela removida) -> pausa = orcamentos.proximo_followup = null;
 * - instancia_whatsapp (coluna removida) -> isolamento por empresas.whatsapp_comercial
 *   quando o provedor informa o número conectado;
 * - segredo em WEBHOOK_SECRET; URL em NEXT_PUBLIC_SUPABASE_URL.
 */
import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { normalizarTelefoneBR, variantesTelefoneBR } from "@/lib/whatsapp";
import type { StatusOrcamento } from "@/types/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* --------------------------- Configuração --------------------------- */

const STATUS_EM_NEGOCIACAO: StatusOrcamento = "em_negociacao";
/** Orçamentos nesses status não voltam para negociação quando o cliente responde. */
const STATUS_ABERTOS: StatusOrcamento[] = ["aguardando", "followup_enviado", "em_negociacao"];

/* ------------------------------ Tipos ------------------------------- */

type Provedor = "evolution" | "zapi";
type StatusEntrega = "pendente" | "enviado" | "entregue" | "lido" | "erro";

type EventoNormalizado =
  | {
      tipo: "mensagem_recebida";
      provedor: Provedor;
      instancia: string | null;
      /** Número da loja conectado no provedor (quando informado), para isolar o tenant. */
      numeroLoja: string | null;
      telefone: string;
      mensagemId: string | null;
      texto: string | null;
      nomeContato: string | null;
      recebidaEm: string;
    }
  | {
      tipo: "status_envio";
      provedor: Provedor;
      instancia: string | null;
      mensagemIds: string[];
      status: StatusEntrega;
    }
  | { tipo: "ignorado"; provedor: Provedor | "desconhecido"; motivo: string };

type Json = Record<string, unknown>;

const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/* --------------------------- Autenticação --------------------------- */

function iguaisSeguro(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/**
 * Configure a URL do webhook no provedor como:
 *   https://seu-dominio.com/api/webhook/whatsapp?token=SEU_SEGREDO
 * (ou envie o header x-webhook-token). Funciona com Evolution e Z-API.
 */
function autorizado(req: NextRequest): boolean {
  const segredo = process.env.WEBHOOK_SECRET;
  if (!segredo) {
    if (process.env.NODE_ENV === "production") {
      console.error("[webhook/whatsapp] WEBHOOK_SECRET não definido; recusando em produção.");
      return false;
    }
    return true;
  }
  const recebido =
    req.nextUrl.searchParams.get("token") ??
    req.headers.get("x-webhook-token") ??
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";
  return iguaisSeguro(recebido, segredo);
}

/* ------------------------- Evolution API ---------------------------- */

const STATUS_EVOLUTION: Record<string, StatusEntrega> = {
  ERROR: "erro",
  "0": "erro",
  PENDING: "pendente",
  "1": "pendente",
  SERVER_ACK: "enviado",
  "2": "enviado",
  DELIVERY_ACK: "entregue",
  "3": "entregue",
  READ: "lido",
  "4": "lido",
  PLAYED: "lido",
  "5": "lido",
};

function textoEvolution(message: unknown): string | null {
  if (!isObj(message)) return null;
  const ext = isObj(message.extendedTextMessage) ? message.extendedTextMessage : null;
  const img = isObj(message.imageMessage) ? message.imageMessage : null;
  const vid = isObj(message.videoMessage) ? message.videoMessage : null;
  const btn = isObj(message.buttonsResponseMessage) ? message.buttonsResponseMessage : null;
  const lst = isObj(message.listResponseMessage) ? message.listResponseMessage : null;
  return (
    str(message.conversation) ??
    str(ext?.text) ??
    str(img?.caption) ??
    str(vid?.caption) ??
    str(btn?.selectedDisplayText) ??
    str(lst?.title) ??
    (isObj(message.audioMessage) ? "[áudio]" : null) ??
    (isObj(message.documentMessage) ? "[documento]" : null) ??
    (isObj(message.stickerMessage) ? "[figurinha]" : null)
  );
}

function normalizarEvolution(body: Json): EventoNormalizado[] {
  const evento = String(body.event ?? "").toLowerCase().replace(/_/g, ".");
  const instancia = str(body.instance);
  const data = body.data;

  if (evento === "messages.upsert") {
    const lista: unknown[] = Array.isArray(data)
      ? data
      : isObj(data) && Array.isArray(data.messages)
        ? data.messages
        : [data];

    return lista.map((m): EventoNormalizado => {
      if (!isObj(m) || !isObj(m.key)) return { tipo: "ignorado", provedor: "evolution", motivo: "payload sem key" };
      const key = m.key;
      if (key.fromMe === true) return { tipo: "ignorado", provedor: "evolution", motivo: "mensagem enviada por nós" };

      const remoteJid = str(key.remoteJid) ?? "";
      if (remoteJid.endsWith("@g.us") || remoteJid.includes("broadcast")) {
        return { tipo: "ignorado", provedor: "evolution", motivo: "grupo/broadcast" };
      }

      // Contas com LID (@lid) trazem o número real em senderPn / remoteJidAlt.
      const jidTelefone = remoteJid.endsWith("@lid")
        ? (str(key.senderPn) ?? str(key.remoteJidAlt) ?? str(m.senderPn))
        : remoteJid;
      const telefone = normalizarTelefoneBR(jidTelefone);
      if (!telefone) return { tipo: "ignorado", provedor: "evolution", motivo: `telefone não reconhecido (${remoteJid})` };

      const ts = Number(m.messageTimestamp);
      return {
        tipo: "mensagem_recebida",
        provedor: "evolution",
        instancia,
        numeroLoja: normalizarTelefoneBR(str(body.sender)),
        telefone,
        mensagemId: str(key.id),
        texto: textoEvolution(m.message),
        nomeContato: str(m.pushName),
        recebidaEm: Number.isFinite(ts) && ts > 0 ? new Date(ts * 1000).toISOString() : new Date().toISOString(),
      };
    });
  }

  if (evento === "messages.update") {
    const lista: unknown[] = Array.isArray(data) ? data : [data];
    const porStatus = new Map<StatusEntrega, string[]>();

    for (const u of lista) {
      if (!isObj(u)) continue;
      const key = isObj(u.key) ? u.key : null;
      const update = isObj(u.update) ? u.update : null;
      if ((u.fromMe ?? key?.fromMe) === false) continue; // status de mensagem do cliente não interessa
      const id = str(u.keyId) ?? str(key?.id);
      const status = STATUS_EVOLUTION[String(u.status ?? update?.status ?? "").toUpperCase()];
      if (!id || !status) continue;
      porStatus.set(status, [...(porStatus.get(status) ?? []), id]);
    }

    if (porStatus.size === 0) return [{ tipo: "ignorado", provedor: "evolution", motivo: "update sem status útil" }];
    return [...porStatus].map(([status, mensagemIds]) => ({
      tipo: "status_envio",
      provedor: "evolution",
      instancia,
      mensagemIds,
      status,
    }));
  }

  return [{ tipo: "ignorado", provedor: "evolution", motivo: `evento ${evento || "vazio"} não tratado` }];
}

/* ------------------------------ Z-API ------------------------------- */

const STATUS_ZAPI: Record<string, StatusEntrega> = {
  SENT: "enviado",
  RECEIVED: "entregue",
  READ: "lido",
  PLAYED: "lido",
};

function normalizarZApi(body: Json): EventoNormalizado[] {
  const tipo = String(body.type ?? "");
  const instancia = str(body.instanceId);

  if (tipo === "ReceivedCallback") {
    if (body.fromMe === true) return [{ tipo: "ignorado", provedor: "zapi", motivo: "mensagem enviada por nós" }];
    if (body.isGroup === true || body.isNewsletter === true || body.broadcast === true) {
      return [{ tipo: "ignorado", provedor: "zapi", motivo: "grupo/broadcast" }];
    }
    const telefone = normalizarTelefoneBR(str(body.phone));
    if (!telefone) return [{ tipo: "ignorado", provedor: "zapi", motivo: "telefone não reconhecido" }];

    const text = isObj(body.text) ? body.text : null;
    const image = isObj(body.image) ? body.image : null;
    const video = isObj(body.video) ? body.video : null;
    const momento = Number(body.momment);

    return [
      {
        tipo: "mensagem_recebida",
        provedor: "zapi",
        instancia,
        numeroLoja: normalizarTelefoneBR(str(body.connectedPhone)),
        telefone,
        mensagemId: str(body.messageId),
        texto:
          str(text?.message) ??
          str(image?.caption) ??
          str(video?.caption) ??
          (isObj(body.audio) ? "[áudio]" : null) ??
          (isObj(body.document) ? "[documento]" : null),
        nomeContato: str(body.senderName) ?? str(body.chatName),
        recebidaEm: Number.isFinite(momento) && momento > 0 ? new Date(momento).toISOString() : new Date().toISOString(),
      },
    ];
  }

  if (tipo === "MessageStatusCallback") {
    const status = STATUS_ZAPI[String(body.status ?? "").toUpperCase()];
    const ids = Array.isArray(body.ids) ? body.ids.map(str).filter((x): x is string => !!x) : [];
    if (!status || ids.length === 0) return [{ tipo: "ignorado", provedor: "zapi", motivo: "status sem uso" }];
    return [{ tipo: "status_envio", provedor: "zapi", instancia, mensagemIds: ids, status }];
  }

  if (tipo === "DeliveryCallback") {
    const id = str(body.messageId) ?? str(body.zaapId);
    if (!id) return [{ tipo: "ignorado", provedor: "zapi", motivo: "delivery sem id" }];
    return [{ tipo: "status_envio", provedor: "zapi", instancia, mensagemIds: [id], status: body.error ? "erro" : "enviado" }];
  }

  return [{ tipo: "ignorado", provedor: "zapi", motivo: `callback ${tipo || "vazio"} não tratado` }];
}

function normalizar(body: unknown): EventoNormalizado[] {
  if (!isObj(body)) return [{ tipo: "ignorado", provedor: "desconhecido", motivo: "corpo não é objeto" }];
  if (typeof body.event === "string") return normalizarEvolution(body);
  if (typeof body.type === "string" && body.type.endsWith("Callback")) return normalizarZApi(body);
  return [{ tipo: "ignorado", provedor: "desconhecido", motivo: "formato não reconhecido" }];
}

/* ---------------------------- Supabase ------------------------------ */

async function processarMensagemRecebida(e: Extract<EventoNormalizado, { tipo: "mensagem_recebida" }>) {
  const supabase = getSupabaseAdmin();
  const variantes = variantesTelefoneBR(e.telefone);

  let consulta = supabase
    .from("orcamentos")
    .select("id, status, empresa_id")
    .in("cliente_whatsapp", variantes)
    .in("status", STATUS_ABERTOS);

  // Multi-tenant: se o provedor informou o número conectado e ele pertence a
  // empresas cadastradas, só os orçamentos dessas empresas podem ser movidos.
  if (e.numeroLoja) {
    const { data: empresas, error: erroEmpresas } = await supabase
      .from("empresas")
      .select("id")
      .in("whatsapp_comercial", variantesTelefoneBR(e.numeroLoja));
    if (erroEmpresas) throw new Error(`Busca de empresa falhou: ${erroEmpresas.message}`);
    if (empresas && empresas.length > 0) {
      consulta = consulta.in("empresa_id", empresas.map((x) => x.id));
    }
  }

  const { data: orcamentos, error: erroBusca } = await consulta;
  if (erroBusca) throw new Error(`Busca de orçamentos falhou: ${erroBusca.message}`);
  if (!orcamentos?.length) {
    return { orcamentos_atualizados: 0, followups_pausados: 0, motivo: "nenhum orçamento aberto para o número" };
  }

  const ids = orcamentos.map((o) => o.id);
  const pausados = orcamentos.length;

  // Cliente respondeu: vai para Em Negociação e a régua automática pausa
  // (proximo_followup = null tira o orçamento da fila do cron).
  const { error: erroUpdate } = await supabase
    .from("orcamentos")
    .update({
      status: STATUS_EM_NEGOCIACAO,
      ultimo_contato: e.recebidaEm,
      proximo_followup: null,
    })
    .in("id", ids);
  if (erroUpdate) throw new Error(`Atualização de orçamentos falhou: ${erroUpdate.message}`);

  // Guarda a resposta no follow-up mais recente de cada orçamento (se houver).
  let respostasRegistradas = 0;
  if (e.texto) {
    for (const id of ids) {
      const { data: ultimo, error: erroLog } = await supabase
        .from("followups_log")
        .select("id")
        .eq("orcamento_id", id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (erroLog) throw new Error(`Busca de follow-up falhou: ${erroLog.message}`);
      if (!ultimo) continue;
      const { error: erroResp } = await supabase
        .from("followups_log")
        .update({ resposta_cliente: e.texto.slice(0, 1000) })
        .eq("id", ultimo.id);
      if (erroResp) throw new Error(`Registro da resposta falhou: ${erroResp.message}`);
      respostasRegistradas += 1;
    }
  }

  return { orcamentos_atualizados: ids.length, followups_pausados: pausados, respostas_registradas: respostasRegistradas };
}

async function processarStatusEnvio(e: Extract<EventoNormalizado, { tipo: "status_envio" }>) {
  // O schema do Agente 1 não guarda o id da mensagem no provedor, então o
  // status de entrega é só reconhecido (200) para o provedor não reenviar.
  return { mensagens: e.mensagemIds.length, registrado: false };
}

/* ------------------------------ Handler ----------------------------- */

export async function POST(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ erro: "Não autorizado." }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, erro: "JSON inválido." }, { status: 400 });
  }

  const eventos = normalizar(body);
  const resultados: Array<Record<string, unknown>> = [];
  let falhou = false;

  for (const evento of eventos) {
    try {
      if (evento.tipo === "mensagem_recebida") {
        resultados.push({ tipo: evento.tipo, telefone: evento.telefone, ...(await processarMensagemRecebida(evento)) });
      } else if (evento.tipo === "status_envio") {
        resultados.push({ tipo: evento.tipo, status: evento.status, ...(await processarStatusEnvio(evento)) });
      } else {
        resultados.push({ tipo: evento.tipo, motivo: evento.motivo });
      }
    } catch (erro) {
      falhou = true;
      console.error("[webhook/whatsapp] erro ao processar evento:", evento.tipo, erro);
      resultados.push({ tipo: evento.tipo, erro: erro instanceof Error ? erro.message : String(erro) });
    }
  }

  // 500 em falha de banco faz o provedor reenviar; as operações são idempotentes.
  return NextResponse.json({ ok: !falhou, resultados }, { status: falhou ? 500 : 200 });
}

/** Health check para validar a URL no painel da Evolution/Z-API. */
export async function GET(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ erro: "Não autorizado." }, { status: 401 });
  return NextResponse.json({ ok: true, servico: "webhook-whatsapp" });
}
