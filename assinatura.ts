/**
 * Planos pagos do Bem Fechado (tabela de preços usada pelo SERVIDOR).
 * O preço cobrado sai daqui, nunca do navegador.
 * Pode ser importado no client (não tem segredo nenhum).
 */
import { planos } from './landing/planos';
import type { Plano as PlanoDb } from '@/types/database';
import type { StatusDesconto } from './desconto';
import { isPeriodoPlano, type PeriodoPlano, type PlanoPago } from './precos';

export type { PeriodoPlano, PlanoPago } from './precos';

export const NOME_PLANO: Record<PlanoDb, string> = {
  gratis: 'Grátis',
  starter: 'Essencial',
  pro: 'Profissional',
  multi_loja: 'Equipe',
};

export type InfoPlano = (typeof planos)[number];

/** Devolve o plano pago (com o preço oficial) ou null se o id não existir. */
export function planoPago(id: unknown): InfoPlano | null {
  return planos.find((p) => p.id === id) ?? null;
}

/** external_reference: "<empresa_id>:<plano>" (mensal, inclusive as antigas) ou "<empresa_id>:<plano>:anual". */
export function montarReferencia(empresaId: string, plano: PlanoPago, periodo: PeriodoPlano = 'mensal'): string {
  return periodo === 'anual' ? `${empresaId}:${plano}:anual` : `${empresaId}:${plano}`;
}

const REF_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):(starter|pro|multi_loja)(?::(mensal|anual))?$/i;

export function lerReferencia(ref: unknown): { empresaId: string; plano: PlanoPago; periodo: PeriodoPlano } | null {
  if (typeof ref !== 'string') return null;
  const m = REF_RE.exec(ref.trim());
  if (!m) return null;
  const plano = planoPago(m[2]);
  if (!plano) return null;
  const periodo = isPeriodoPlano(m[3]) ? m[3] : 'mensal';
  return { empresaId: m[1].toLowerCase(), plano: plano.id, periodo };
}
/** Resposta de GET /api/assinatura/status. */
export interface StatusAssinatura {
  pagamentoAtivo: boolean;
  logado: boolean;
  dono: boolean;
  plano: PlanoDb | null;
  assinaturaStatus: string | null;
  desconto?: DescontoStatus | null;
  /** Como o plano vigente foi obtido: pago (Mercado Pago), promo (cortesia) ou grátis. */
  origem?: 'pago' | 'pix' | 'promo' | 'gratis' | null;
  /** Fim da cortesia, se ainda estiver válida. */
  promoAte?: string | null;
  /** Plano pago com Pix: até quando vale (ISO). */
  pixAte?: string | null;
}

/** Pedido de desconto da empresa (preços já calculados no servidor, só para exibir). */
export interface DescontoStatus {
  status: StatusDesconto;
  razaoSocial: string | null;
  cnpj: string;
  percentual: number;
  precos: Record<string, { cheio: number; final: number; anualCheio: number; anualFinal: number }> | null;
}