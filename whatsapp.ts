/**
 * Utilitários de WhatsApp do Bem Fechado. Origem: Agente 2 (sem alterações).
 *
 * - Links wa.me para disparo manual com 1 clique (funciona no client e no server).
 * - Disparo automático via Evolution API (prioridade) ou Z-API, só no server,
 *   quando as variáveis de ambiente estiverem configuradas. Sem elas, cai no modo manual.
 */

export type ProvedorWhatsApp = "evolution" | "zapi";

export type ResultadoEnvio =
  | { ok: true; modo: ProvedorWhatsApp; messageId: string | null; telefone: string; link: string }
  | { ok: true; modo: "manual"; telefone: string; link: string }
  | { ok: false; modo: ProvedorWhatsApp | "manual"; erro: string; telefone: string | null; link: string | null };

export interface EnviarMensagemOpcoes {
  telefone: string;
  texto: string;
  /** Atraso (ms) para a Evolution simular "digitando..." antes de enviar. */
  delayMs?: number;
  /** Força o modo manual mesmo com API configurada. */
  forcarManual?: boolean;
  /** Timeout da chamada HTTP ao provedor. Padrão: 15s. */
  timeoutMs?: number;
}

const TIMEOUT_PADRAO_MS = 15_000;

export function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}

/**
 * Normaliza um telefone brasileiro para o formato E.164 sem "+": 55 + DDD + número.
 * Aceita "(67) 99999-9999", "+55 67 99999-9999", "067999999999" e JIDs do WhatsApp
 * ("5567999999999@s.whatsapp.net", "5567999999999:12@s.whatsapp.net").
 * Retorna null se não parecer um número brasileiro válido.
 */
export function normalizarTelefoneBR(entrada: string | null | undefined): string | null {
  if (!entrada) return null;
  const semSufixo = String(entrada).split(/[@:]/)[0] ?? "";
  let d = somenteDigitos(semSufixo).replace(/^0+/, "");

  // Sem código do país: DDD + 8 ou 9 dígitos.
  if (d.length === 10 || d.length === 11) d = `55${d}`;

  if (!d.startsWith("55") || (d.length !== 12 && d.length !== 13)) return null;

  const ddd = Number(d.slice(2, 4));
  if (ddd < 11 || ddd > 99) return null;

  return d;
}

/**
 * Variações do mesmo número com e sem o 9º dígito (o WhatsApp ainda entrega JIDs
 * antigos sem o 9 para muitos celulares) e com/sem o 55. Útil para buscar no banco.
 */
export function variantesTelefoneBR(entrada: string | null | undefined): string[] {
  const n = normalizarTelefoneBR(entrada);
  if (!n) return [];

  const ddd = n.slice(2, 4);
  const local = n.slice(4);
  const variantes = new Set<string>([n]);

  if (local.length === 9 && local.startsWith("9")) {
    variantes.add(`55${ddd}${local.slice(1)}`);
  } else if (local.length === 8 && /^[6-9]/.test(local)) {
    variantes.add(`55${ddd}9${local}`);
  }

  for (const v of [...variantes]) variantes.add(v.slice(2));
  return [...variantes];
}

/**
 * Gera o link https://wa.me/55... com a mensagem já encodada.
 * Lança erro se o telefone for inválido, para não gerar link quebrado.
 */
export function gerarLinkWhatsApp(telefone: string, texto?: string): string {
  const numero = normalizarTelefoneBR(telefone);
  if (!numero) throw new Error(`Telefone inválido para WhatsApp: "${telefone}"`);
  const query = texto?.trim() ? `?text=${encodeURIComponent(texto.trim())}` : "";
  return `https://wa.me/${numero}${query}`;
}

/** Versão que não lança: devolve null quando o telefone é inválido. */
export function tentarGerarLinkWhatsApp(telefone: string, texto?: string): string | null {
  try {
    return gerarLinkWhatsApp(telefone, texto);
  } catch {
    return null;
  }
}

/** Qual provedor de disparo automático está configurado (só faz sentido no server). */
export function provedorAutomaticoConfigurado(): ProvedorWhatsApp | null {
  if (process.env.EVOLUTION_API_URL) return "evolution";
  if (process.env.ZAPI_INSTANCE_ID && process.env.ZAPI_TOKEN) return "zapi";
  return null;
}

/**
 * Envia a mensagem automaticamente quando há API configurada; caso contrário
 * devolve o link wa.me para o disparo manual com 1 clique.
 * Use apenas no server (rotas, server actions, cron), nunca no client.
 */
export async function enviarMensagemWhatsApp(opcoes: EnviarMensagemOpcoes): Promise<ResultadoEnvio> {
  const telefone = normalizarTelefoneBR(opcoes.telefone);
  const texto = opcoes.texto?.trim() ?? "";

  if (!telefone) {
    return { ok: false, modo: "manual", erro: "Telefone inválido.", telefone: null, link: null };
  }
  if (!texto) {
    return { ok: false, modo: "manual", erro: "Mensagem vazia.", telefone, link: null };
  }

  const link = gerarLinkWhatsApp(telefone, texto);
  const provedor = opcoes.forcarManual ? null : provedorAutomaticoConfigurado();

  if (!provedor) return { ok: true, modo: "manual", telefone, link };

  try {
    const messageId =
      provedor === "evolution"
        ? await enviarViaEvolution(telefone, texto, opcoes)
        : await enviarViaZApi(telefone, texto, opcoes);
    return { ok: true, modo: provedor, messageId, telefone, link };
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : String(erro);
    // O link volta junto para a UI oferecer o envio manual como plano B.
    return { ok: false, modo: provedor, erro: mensagem, telefone, link };
  }
}

async function enviarViaEvolution(
  telefone: string,
  texto: string,
  opcoes: EnviarMensagemOpcoes,
): Promise<string | null> {
  const base = process.env.EVOLUTION_API_URL?.replace(/\/+$/, "");
  const apiKey = process.env.EVOLUTION_API_KEY;
  const instancia = process.env.EVOLUTION_INSTANCE;

  if (!base || !apiKey || !instancia) {
    throw new Error("Evolution API incompleta: defina EVOLUTION_API_URL, EVOLUTION_API_KEY e EVOLUTION_INSTANCE.");
  }

  // Evolution API v2: POST /message/sendText/{instance} { number, text, delay }
  const resposta = await fetchComTimeout(
    `${base}/message/sendText/${encodeURIComponent(instancia)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: apiKey },
      body: JSON.stringify({ number: telefone, text: texto, delay: opcoes.delayMs ?? 1200 }),
    },
    opcoes.timeoutMs,
  );

  const corpo = (await lerJsonSeguro(resposta)) as { key?: { id?: string } } | null;
  if (!resposta.ok) {
    throw new Error(`Evolution API respondeu ${resposta.status}: ${JSON.stringify(corpo)?.slice(0, 300)}`);
  }
  return corpo?.key?.id ?? null;
}

async function enviarViaZApi(
  telefone: string,
  texto: string,
  opcoes: EnviarMensagemOpcoes,
): Promise<string | null> {
  const instancia = process.env.ZAPI_INSTANCE_ID;
  const token = process.env.ZAPI_TOKEN;
  const clientToken = process.env.ZAPI_CLIENT_TOKEN;

  if (!instancia || !token) throw new Error("Z-API incompleta: defina ZAPI_INSTANCE_ID e ZAPI_TOKEN.");

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (clientToken) headers["Client-Token"] = clientToken;

  const resposta = await fetchComTimeout(
    `https://api.z-api.io/instances/${encodeURIComponent(instancia)}/token/${encodeURIComponent(token)}/send-text`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        phone: telefone,
        message: texto,
        delayTyping: Math.min(15, Math.max(1, Math.round((opcoes.delayMs ?? 1200) / 1000))),
      }),
    },
    opcoes.timeoutMs,
  );

  const corpo = (await lerJsonSeguro(resposta)) as { messageId?: string; id?: string } | null;
  if (!resposta.ok) {
    throw new Error(`Z-API respondeu ${resposta.status}: ${JSON.stringify(corpo)?.slice(0, 300)}`);
  }
  return corpo?.messageId ?? corpo?.id ?? null;
}

async function fetchComTimeout(url: string, init: RequestInit, timeoutMs = TIMEOUT_PADRAO_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } catch (erro) {
    if (erro instanceof Error && erro.name === "AbortError") {
      throw new Error(`Timeout de ${timeoutMs}ms ao chamar o provedor de WhatsApp.`);
    }
    throw erro;
  } finally {
    clearTimeout(timer);
  }
}

async function lerJsonSeguro(resposta: Response): Promise<unknown> {
  const texto = await resposta.text();
  if (!texto) return null;
  try {
    return JSON.parse(texto);
  } catch {
    return { raw: texto.slice(0, 500) };
  }
}
