/**
 * Mercado Pago (Assinaturas / Preapproval API) com fetch puro.
 * SOMENTE NO SERVIDOR: usa MP_ACCESS_TOKEN e MP_WEBHOOK_SECRET.
 * Nunca importe este arquivo em componentes 'use client'.
 * Nunca registre o token ou o segredo em log.
 */
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { supabaseConfigurado } from '@/lib/supabase/env';
import { lerPagamentoMp, type PagamentoMp } from '@/lib/pagamento-pix';

const API = 'https://api.mercadopago.com';
const TIMEOUT_MS = 15_000;

export type StatusPreapproval = 'pending' | 'authorized' | 'paused' | 'cancelled';

export interface Preapproval {
  id: string;
  status: StatusPreapproval | string;
  external_reference: string | null;
  date_created: string | null;
  init_point: string | null;
  valor: number | null;
  moeda: string | null;
  frequencia: number | null;
  tipoFrequencia: string | null;
}

export class ErroMercadoPago extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ErroMercadoPago';
  }
}

/** true só quando tudo que o fluxo de pagamento precisa está configurado. */
export function pagamentosConfigurados(): boolean {
  return Boolean(
    process.env.MP_ACCESS_TOKEN &&
      process.env.MP_WEBHOOK_SECRET &&
      process.env.SUPABASE_SERVICE_ROLE_KEY &&
      supabaseConfigurado,
  );
}

function token(): string {
  const t = process.env.MP_ACCESS_TOKEN;
  if (!t) throw new ErroMercadoPago('MP_ACCESS_TOKEN não configurado.', 503);
  return t;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function texto(v: unknown): string | null {
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
}

async function mp(
  caminho: string,
  init: { method: 'GET' | 'POST' | 'PUT'; body?: unknown; idempotencia?: string },
): Promise<Record<string, unknown>> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token()}`,
    Accept: 'application/json',
  };
  if (init.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    headers['X-Idempotency-Key'] = init.idempotencia ?? randomUUID();
  }
  const res = await fetch(`${API}${caminho}`, {
    method: init.method,
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  let dados: unknown = null;
  try {
    dados = await res.json();
  } catch {
    dados = null;
  }
  if (!res.ok) {
    // Só a mensagem do Mercado Pago (nunca headers/token).
    const msg = isRecord(dados) ? (texto(dados.message) ?? texto(dados.error) ?? '') : '';
    throw new ErroMercadoPago(`Mercado Pago respondeu ${res.status}${msg ? `: ${msg}` : ''}`, res.status);
  }
  if (!isRecord(dados)) throw new ErroMercadoPago('Resposta inesperada do Mercado Pago.', 502);
  return dados;
}

function lerPreapproval(d: Record<string, unknown>): Preapproval {
  const id = texto(d.id);
  if (!id) throw new ErroMercadoPago('Assinatura sem id na resposta do Mercado Pago.', 502);
  const rec = isRecord(d.auto_recurring) ? d.auto_recurring : {};
  const valor = typeof rec.transaction_amount === 'number' ? rec.transaction_amount : Number(rec.transaction_amount);
  return {
    id,
    status: texto(d.status) ?? 'pending',
    external_reference: texto(d.external_reference),
    date_created: texto(d.date_created),
    init_point: texto(d.init_point),
    valor: Number.isFinite(valor) ? valor : null,
    moeda: texto(rec.currency_id),
    frequencia: Number.isFinite(Number(rec.frequency)) ? Number(rec.frequency) : null,
    tipoFrequencia: texto(rec.frequency_type),
  };
}

/** Cria a assinatura (status pending): o cliente paga no init_point. */
export async function criarAssinatura(entrada: {
  motivo: string;
  referencia: string;
  emailPagador: string;
  valor: number;
  /** 1 = mensal (padrão); 12 = anual, cobrado uma vez a cada 12 meses. */
  frequencia?: number;
  backUrl: string;
  notificationUrl?: string;
}): Promise<Preapproval> {
  const frequencia = entrada.frequencia === 12 ? 12 : 1;
  const d = await mp('/preapproval', {
    method: 'POST',
    body: {
      reason: entrada.motivo,
      external_reference: entrada.referencia,
      payer_email: entrada.emailPagador,
      auto_recurring: {
        frequency: frequencia,
        frequency_type: 'months',
        transaction_amount: entrada.valor,
        currency_id: 'BRL',
      },
      back_url: entrada.backUrl,
      ...(entrada.notificationUrl ? { notification_url: entrada.notificationUrl } : {}),
      status: 'pending',
    },
  });
  return lerPreapproval(d);
}

const ID_SEGURO = /^[a-z0-9-]{1,64}$/i;

export async function buscarAssinatura(id: string): Promise<Preapproval> {
  if (!ID_SEGURO.test(id)) throw new ErroMercadoPago('id de assinatura inválido.', 400);
  return lerPreapproval(await mp(`/preapproval/${encodeURIComponent(id)}`, { method: 'GET' }));
}

/** Procura assinaturas pelo external_reference (o filtro final é feito por quem chama). */
export async function buscarAssinaturasPorReferencia(referencia: string): Promise<Preapproval[]> {
  const q = new URLSearchParams({ external_reference: referencia, limit: '10' });
  const d = await mp(`/preapproval/search?${q.toString()}`, { method: 'GET' });
  const lista = Array.isArray(d.results) ? d.results : [];
  const saida: Preapproval[] = [];
  for (const item of lista) {
    if (!isRecord(item)) continue;
    try {
      saida.push(lerPreapproval(item));
    } catch {
      // item sem id: ignora
    }
  }
  return saida;
}

export async function cancelarAssinatura(id: string): Promise<void> {
  if (!ID_SEGURO.test(id)) throw new ErroMercadoPago('id de assinatura inválido.', 400);
  await mp(`/preapproval/${encodeURIComponent(id)}`, { method: 'PUT', body: { status: 'cancelled' } });
}

/** Fatura de assinatura (tópico subscription_authorized_payment) -> id da assinatura. */
export async function assinaturaDaFatura(id: string): Promise<string | null> {
  if (!ID_SEGURO.test(id)) return null;
  const d = await mp(`/authorized_payments/${encodeURIComponent(id)}`, { method: 'GET' });
  return texto(d.preapproval_id);
}

/** Pagamento (tópico payment) -> id da assinatura, se o pagamento for de uma. */
export async function assinaturaDoPagamento(id: string): Promise<string | null> {
  const p = await buscarPagamento(id);
  return p?.preapprovalId ?? null;
}

/** Busca um pagamento na API (fonte da verdade). null se o id não for numérico. */
export async function buscarPagamento(id: string): Promise<PagamentoMp | null> {
  if (!/^[0-9]{1,24}$/.test(id)) return null;
  const d = await mp(`/v1/payments/${encodeURIComponent(id)}`, { method: 'GET' });
  const p = lerPagamentoMp(d);
  if (!p) throw new ErroMercadoPago('Pagamento sem id na resposta do Mercado Pago.', 502);
  return p;
}

/**
 * Cria um pagamento Pix avulso (Payments API, payment_method_id "pix").
 * `idempotencia` = id do registro em pagamentos_plano: repetir o pedido não cria outro Pix.
 */
export async function criarPagamentoPix(entrada: {
  valor: number;
  descricao: string;
  referencia: string;
  emailPagador: string;
  expiraEm: string;
  notificationUrl?: string;
  idempotencia: string;
}): Promise<PagamentoMp> {
  const d = await mp('/v1/payments', {
    method: 'POST',
    idempotencia: entrada.idempotencia,
    body: {
      transaction_amount: entrada.valor,
      description: entrada.descricao,
      payment_method_id: 'pix',
      external_reference: entrada.referencia,
      date_of_expiration: entrada.expiraEm,
      payer: { email: entrada.emailPagador },
      ...(entrada.notificationUrl ? { notification_url: entrada.notificationUrl } : {}),
    },
  });
  const p = lerPagamentoMp(d);
  if (!p) throw new ErroMercadoPago('Pagamento sem id na resposta do Mercado Pago.', 502);
  return p;
}

/** Cancela um Pix ainda pendente (o QR Code deixa de valer). */
export async function cancelarPagamento(id: string): Promise<void> {
  if (!/^[0-9]{1,24}$/.test(id)) return;
  await mp(`/v1/payments/${encodeURIComponent(id)}`, { method: 'PUT', body: { status: 'cancelled' } });
}

/**
 * Valida o header x-signature do webhook (doc oficial):
 *   x-signature: "ts=<ts>,v1=<hmac hex>"
 *   manifesto:   "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"
 *   (data.id em minúsculas; partes ausentes são omitidas)
 *   v1 = HMAC-SHA256(manifesto, MP_WEBHOOK_SECRET) em hex.
 * Comparação em tempo constante.
 */
export function assinaturaWebhookValida(entrada: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
  segredo: string;
}): boolean {
  if (!entrada.xSignature || !entrada.segredo) return false;
  let ts = '';
  let v1 = '';
  for (const parte of entrada.xSignature.split(',')) {
    const i = parte.indexOf('=');
    if (i < 0) continue;
    const chave = parte.slice(0, i).trim();
    const valor = parte.slice(i + 1).trim();
    if (chave === 'ts') ts = valor;
    else if (chave === 'v1') v1 = valor;
  }
  if (!/^\d+$/.test(ts) || !/^[0-9a-f]{64}$/i.test(v1)) return false;

  let manifesto = '';
  if (entrada.dataId) manifesto += `id:${entrada.dataId.toLowerCase()};`;
  if (entrada.xRequestId) manifesto += `request-id:${entrada.xRequestId};`;
  manifesto += `ts:${ts};`;

  const esperado = createHmac('sha256', entrada.segredo).update(manifesto).digest();
  const recebido = Buffer.from(v1, 'hex');
  return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
}