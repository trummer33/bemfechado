/**
 * Regras puras do webhook do Mercado Pago (sem I/O), testadas em scripts/testar-pix-planos.mts.
 * Os dois formatos que o MP manda:
 *   Webhook v1:  ?data.id=123&type=payment   corpo { type, action, data: { id } }   (com x-signature)
 *   Feed/IPN v2: ?id=123&topic=payment       corpo { resource, topic }             (sem x-signature)
 */

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function texto(v: unknown): string | null {
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
}

/** Último segmento de um "resource" do IPN (URL ou id puro). */
function idDoResource(resource: unknown): string | null {
  const r = texto(resource);
  if (!r) return null;
  const ultimo = r.split('?')[0]!.replace(/\/+$/, '').split('/').pop() ?? '';
  return ultimo || null;
}

export interface NotificacaoMp {
  /** id do recurso em minúsculas ('' se não veio). */
  dataId: string;
  /** payment | subscription_preapproval | subscription_authorized_payment | merchant_order | ... */
  tipo: string;
  /** id que entra no manifesto da assinatura (o data.id da URL, se veio). */
  idAssinado: string | null;
}

export function lerNotificacaoMp(url: URL, corpo: unknown): NotificacaoMp {
  const c = isRecord(corpo) ? corpo : {};
  const dados = isRecord(c.data) ? c.data : {};
  const idUrlData = url.searchParams.get('data.id');
  const bruto =
    idUrlData ?? texto(dados.id) ?? url.searchParams.get('id') ?? idDoResource(c.resource) ?? '';
  const tipo = (url.searchParams.get('type') ?? texto(c.type) ?? url.searchParams.get('topic') ?? texto(c.topic) ?? '').toLowerCase();
  const dataId = bruto.trim().toLowerCase();
  return { dataId, tipo, idAssinado: (idUrlData ?? texto(dados.id) ?? null)?.toLowerCase() ?? null };
}

export const TIPOS_RECONSULTAVEIS = new Set(['payment', 'subscription_preapproval', 'preapproval', 'subscription_authorized_payment']);

/** id aceitável para reconsultar na API (payment: só dígitos; assinatura: hex/alfanumérico). */
export function idValido(tipo: string, id: string): boolean {
  if (tipo === 'payment' || tipo === 'subscription_authorized_payment') return /^\d{1,20}$/.test(id);
  return /^[a-z0-9-]{1,64}$/.test(id);
}
