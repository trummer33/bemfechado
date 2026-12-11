/**
 * Pagamento de plano com Pix (pagamento avulso do Mercado Pago, não recorrente).
 * Regras puras, sem rede e sem segredo: usadas pelo servidor e pelos testes.
 *
 * Segurança: o plano só é liberado pelo SERVIDOR, depois de buscar o pagamento na API
 * do Mercado Pago com o token do servidor, e só se TUDO conferir com o registro criado
 * pelo próprio servidor em pagamentos_plano (empresa, plano, período, valor, moeda, Pix).
 * Nada que vem do navegador ou do corpo do webhook é usado para liberar plano.
 */

export type PlanoPix = 'starter' | 'pro' | 'multi_loja';
export type PeriodoPix = 'mensal' | 'anual';

export const DIAS_PERIODO_PIX: Record<PeriodoPix, number> = { mensal: 30, anual: 365 };

/** Validade do QR Code do Pix criado (minutos). */
export const MINUTOS_VALIDADE_PIX = 60;

/** A partir de quantos dias para o fim o painel lembra de renovar. */
export const DIAS_AVISO_RENOVACAO = 7;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const REF_PIX_RE = new RegExp(`^pix:(${UUID}):(starter|pro|multi_loja):(mensal|anual):(${UUID})$`);

/** external_reference do Pix: "pix:<empresa>:<plano>:<periodo>:<id do registro em pagamentos_plano>". */
export function montarReferenciaPix(empresaId: string, plano: PlanoPix, periodo: PeriodoPix, pagamentoId: string): string {
  return `pix:${empresaId.toLowerCase()}:${plano}:${periodo}:${pagamentoId.toLowerCase()}`;
}

export function lerReferenciaPix(
  ref: unknown,
): { empresaId: string; plano: PlanoPix; periodo: PeriodoPix; pagamentoId: string } | null {
  if (typeof ref !== 'string') return null;
  const m = REF_PIX_RE.exec(ref.trim().toLowerCase());
  if (!m) return null;
  return { empresaId: m[1], plano: m[2] as PlanoPix, periodo: m[3] as PeriodoPix, pagamentoId: m[4] };
}

/** Pagamento como lido da API do Mercado Pago (GET /v1/payments/{id}). */
export interface PagamentoMp {
  id: string;
  status: string;
  statusDetalhe: string | null;
  valor: number | null;
  moeda: string | null;
  metodo: string | null;
  tipo: string | null;
  referencia: string | null;
  preapprovalId: string | null;
  qrCode: string | null;
  ticketUrl: string | null;
  expiraEm: string | null;
  aprovadoEm: string | null;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function texto(v: unknown): string | null {
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
}

/** Lê a resposta do Mercado Pago sem confiar no formato. Devolve null se não tiver id numérico. */
export function lerPagamentoMp(d: unknown): PagamentoMp | null {
  if (!isRecord(d)) return null;
  const id = texto(d.id);
  if (!id || !/^[0-9]{1,24}$/.test(id)) return null;
  const valor = typeof d.transaction_amount === 'number' ? d.transaction_amount : Number(d.transaction_amount);
  const meta = isRecord(d.metadata) ? d.metadata : {};
  const poi = isRecord(d.point_of_interaction) ? d.point_of_interaction : {};
  const dadosTx = isRecord(poi.transaction_data) ? poi.transaction_data : {};
  return {
    id,
    status: texto(d.status) ?? 'unknown',
    statusDetalhe: texto(d.status_detail),
    valor: Number.isFinite(valor) ? valor : null,
    moeda: texto(d.currency_id),
    metodo: texto(d.payment_method_id),
    tipo: texto(d.payment_type_id),
    referencia: texto(d.external_reference),
    preapprovalId: texto(meta.preapproval_id) ?? texto(d.preapproval_id),
    qrCode: texto(dadosTx.qr_code),
    ticketUrl: texto(dadosTx.ticket_url),
    expiraEm: texto(d.date_of_expiration),
    aprovadoEm: texto(d.date_approved),
  };
}

/** Registro criado pelo servidor em pagamentos_plano (o que vale como verdade do pedido). */
export interface RegistroPagamentoPlano {
  id: string;
  empresa_id: string;
  plano: string;
  periodo: string;
  valor: number;
  mp_payment_id: string | null;
  status: string;
}

export type Avaliacao =
  | { ok: true; status: string }
  | { ok: false; motivo: string };

const STATUS_CONHECIDOS = new Set([
  'pending', 'in_process', 'authorized', 'approved', 'rejected', 'cancelled', 'expired', 'refunded', 'charged_back', 'in_mediation',
]);

export function centavos(v: number): number {
  return Math.round(v * 100);
}

/**
 * Confere o pagamento do Mercado Pago contra o registro do servidor.
 * Para liberar (approved) exige: referência Pix válida e igual ao registro, mesmo id de pagamento,
 * método pix, moeda BRL e valor exatamente igual (em centavos).
 * Estorno, recusa e pendência só precisam da referência e do id conferirem.
 */
export function avaliarPagamentoPix(p: PagamentoMp, r: RegistroPagamentoPlano | null): Avaliacao {
  const ref = lerReferenciaPix(p.referencia);
  if (!ref) return { ok: false, motivo: 'referencia_invalida' };
  if (!r) return { ok: false, motivo: 'registro_nao_encontrado' };
  if (r.id.toLowerCase() !== ref.pagamentoId) return { ok: false, motivo: 'registro_diferente' };
  if (r.empresa_id.toLowerCase() !== ref.empresaId) return { ok: false, motivo: 'empresa_diferente' };
  if (r.plano !== ref.plano || r.periodo !== ref.periodo) return { ok: false, motivo: 'plano_diferente' };
  if (r.mp_payment_id && r.mp_payment_id !== p.id) return { ok: false, motivo: 'id_diferente' };
  if (!STATUS_CONHECIDOS.has(p.status)) return { ok: false, motivo: 'status_desconhecido' };
  if (p.status === 'in_mediation') return { ok: true, status: 'in_process' };
  if (p.status === 'approved') {
    if (p.metodo !== 'pix') return { ok: false, motivo: 'metodo_diferente' };
    if (p.moeda !== 'BRL') return { ok: false, motivo: 'moeda_diferente' };
    if (p.valor === null || centavos(p.valor) !== centavos(r.valor)) return { ok: false, motivo: 'valor_diferente' };
  }
  return { ok: true, status: p.status };
}

/** Data de expiração no formato que o Mercado Pago aceita (fuso de Brasília, -03:00). */
export function dataExpiracaoMp(agora: Date, minutos = MINUTOS_VALIDADE_PIX): string {
  const alvo = new Date(agora.getTime() + minutos * 60_000 - 3 * 3_600_000);
  return `${alvo.toISOString().slice(0, 23)}-03:00`;
}

/** Dias inteiros que faltam até `ate` (arredondado para cima; 0 se já passou). */
export function diasRestantes(ate: string | null | undefined, agora = new Date()): number {
  if (!ate) return 0;
  const t = Date.parse(ate);
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.ceil((t - agora.getTime()) / 86_400_000));
}
