/**
 * Fonte única dos valores de NOVAS assinaturas (e dos valores antigos ainda aceitos
 * na conferência do webhook, para não quebrar quem já assina).
 * O valor cobrado é calculado SÓ no servidor, a partir desta tabela + desconto_status no banco.
 * O navegador nunca envia o preço.
 */
import type { Plano as PlanoDb } from '@/types/database';

export type PlanoPago = Exclude<PlanoDb, 'gratis'>;
export type PeriodoPlano = 'mensal' | 'anual';

/**
 * Preço mensal das NOVAS assinaturas (relançamento Bem Fechado, dez/2026).
 * Ids do banco mantidos: starter = Essencial, pro = Profissional, multi_loja = Equipe.
 */
export const PRECO_MENSAL: Record<PlanoPago, number> = {
  starter: 47,
  pro: 97,
  multi_loja: 197,
};

/** No plano anual a pessoa paga 10 meses e usa 12. */
export const MESES_COBRADOS_NO_ANUAL = 10;

export function isPeriodoPlano(v: unknown): v is PeriodoPlano {
  return v === 'mensal' || v === 'anual';
}

/** Valor cobrado uma vez por ano (10 vezes o mensal). */
export function precoAnual(precoMensal: number): number {
  return Math.round(precoMensal * MESES_COBRADOS_NO_ANUAL * 100) / 100;
}

export function precoDoPeriodo(precoMensal: number, periodo: PeriodoPlano): number {
  return periodo === 'anual' ? precoAnual(precoMensal) : precoMensal;
}

/** Quanto o anual equivale por mês (para exibir "equivale a R$ X/mês"). */
export function equivalenteMensal(precoAnualReais: number): number {
  return Math.round((precoAnualReais / 12) * 100) / 100;
}

export function frequenciaMercadoPago(periodo: PeriodoPlano): number {
  return periodo === 'anual' ? 12 : 1;
}

/**
 * Valores antigos que ainda podem chegar no webhook/sincronização de quem já assinava.
 * Por plano, para um valor antigo de um plano não liberar outro. Quem já assina mantém o preço e o acesso.
 * - Tabela original: 147 / 297 / 497 (e com 20%: 117,60 / 237,60 / 397,60).
 * - Preço de lançamento FechaZap: 97 / 197 / 297 (com 20%: 77,60 / 157,60 / 237,60),
 *   anual 970 / 1970 / 2970 (com 20%: 776 / 1576 / 2376).
 * Todos são maiores que o novo mensal do mesmo plano (47 / 97 / 197), então a regra
 * "valor >= mensal" já os aceita; a lista fica explícita para não depender disso.
 */
export const PRECOS_ANTIGOS: Record<PlanoPago, readonly number[]> = {
  starter: [147, 117.6, 97, 77.6, 970, 776],
  pro: [297, 237.6, 197, 157.6, 1970, 1576],
  multi_loja: [497, 397.6, 297, 237.6, 2970, 2376],
};

export function planoDePrecoMensal(precoMensal: number): PlanoPago | null {
  const ids = Object.keys(PRECO_MENSAL) as PlanoPago[];
  return ids.find((id) => PRECO_MENSAL[id] === precoMensal) ?? null;
}

export const DESCONTO_PERCENTUAL = 20;

export type StatusDesconto = 'pendente' | 'aprovado' | 'negado';

/** 20% a menos, arredondado em centavos (47 -> 37,60; 97 -> 77,60; 197 -> 157,60; anual 470 -> 376). */
export function precoComDesconto(precoReais: number): number {
  const centavos = Math.round(precoReais * 100);
  return Math.round((centavos * (100 - DESCONTO_PERCENTUAL)) / 100) / 100;
}

/** Preço de uma NOVA assinatura: com desconto só se o status gravado no banco for "aprovado". */
export function precoFinal(precoReais: number, statusDesconto: string | null | undefined): number {
  return statusDesconto === 'aprovado' ? precoComDesconto(precoReais) : precoReais;
}

/**
 * Confere o valor de uma assinatura vinda do Mercado Pago (webhook/sincronização).
 * Aceita: o preço mensal atual (ou qualquer valor maior, o que cobre o anual
 * e os valores antigos cheios); o preço com 20% (mensal ou anual), só se o desconto
 * estiver aprovado; e os valores antigos daquele plano, para quem já era assinante.
 */
export function valorDeAssinaturaAceito(
  valor: number | null,
  precoPlano: number,
  statusDesconto: string | null | undefined,
  planoId?: PlanoPago | string | null,
): boolean {
  if (valor === null || !Number.isFinite(valor)) return false;
  const perto = (alvo: number) => Math.abs(valor - alvo) < 0.005;
  const mensal = precoPlano;
  const anual = precoAnual(precoPlano);
  if (valor + 0.001 >= mensal) return true;
  if (statusDesconto === 'aprovado' && (perto(precoComDesconto(mensal)) || perto(precoComDesconto(anual)))) {
    return true;
  }
  const id = (planoId === 'starter' || planoId === 'pro' || planoId === 'multi_loja' ? planoId : null) ?? planoDePrecoMensal(precoPlano);
  if (id && PRECOS_ANTIGOS[id].some(perto)) return true;
  return false;
}

