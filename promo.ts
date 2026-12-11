/**
 * Códigos promocionais (ex.: Pro grátis por 90 dias).
 * Regras puras, testadas em scripts/testar-promo.mts.
 * O resgate em si roda no servidor (RPC no banco): o navegador só envia o código.
 */

export type PlanoPago = 'starter' | 'pro' | 'multi_loja';
export type PlanoDb = 'gratis' | PlanoPago;

export const ALFABETO_CODIGO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem 0, O, 1, I, L
export const PREFIXO_PINTOR = 'PINTOR';

export function normalizarCodigo(bruto: unknown): string {
  if (typeof bruto !== 'string') return '';
  return bruto.trim().toUpperCase().replace(/\s+/g, '');
}

export function codigoBemFormado(codigo: string): boolean {
  return /^[A-Z0-9][A-Z0-9-]{3,30}[A-Z0-9]$/.test(codigo) && !/--/.test(codigo);
}

/** Gera um código legível e difícil de adivinhar, no formato PREFIXO-XXXXXX. */
export function gerarCodigo(prefixo = PREFIXO_PINTOR, aleatorio: () => number = Math.random): string {
  const p = prefixo.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || PREFIXO_PINTOR;
  let corpo = '';
  for (let i = 0; i < 6; i++) {
    corpo += ALFABETO_CODIGO[Math.floor(aleatorio() * ALFABETO_CODIGO.length)]!;
  }
  return `${p}-${corpo}`;
}

export interface DadosPlanoEmpresa {
  plano: PlanoDb;
  assinatura_status: string | null;
  mp_preapproval_id: string | null;
  promo_ate: string | null;
  promo_plano: PlanoPago | PlanoDb | null;
  /** Plano pago com Pix (avulso) e até quando vale. */
  plano_avulso?: PlanoDb | null;
  plano_avulso_ate?: string | null;
}

export interface PlanoVigente {
  plano: PlanoDb;
  /** pago = assinatura no cartão; pix = plano pago com Pix (avulso); promo = cortesia. */
  origem: 'pago' | 'pix' | 'promo' | 'gratis';
  /** Fim da cortesia, se ainda estiver válida. */
  promoAte: string | null;
  pagaAtiva: boolean;
  /** Fim do plano pago com Pix, se ainda estiver válido. */
  pixAte?: string | null;
}

export function pagaAtiva(e: Pick<DadosPlanoEmpresa, 'assinatura_status' | 'mp_preapproval_id'>): boolean {
  return e.assinatura_status === 'authorized' && Boolean(e.mp_preapproval_id);
}

export function promoAtiva(promoAte: string | null, agora = new Date()): boolean {
  if (!promoAte) return false;
  const t = Date.parse(promoAte);
  return Number.isFinite(t) && t > agora.getTime();
}

/**
 * Plano que vale AGORA. Ordem (igual a plano_efetivo_empresa no banco):
 * assinatura no cartão > plano pago com Pix ainda válido > cortesia > Grátis. Depois que a cortesia acaba, volta para Grátis
 * (ou para o plano pago, se houver assinatura autorizada no Mercado Pago),
 * mesmo que a coluna `plano` ainda esteja como "pro".
 */
export function planoVigente(e: DadosPlanoEmpresa, agora = new Date()): PlanoVigente {
  const paga = pagaAtiva(e);
  const cortesia = promoAtiva(e.promo_ate, agora);
  const planoPromo: PlanoDb =
    e.promo_plano === 'starter' || e.promo_plano === 'pro' || e.promo_plano === 'multi_loja'
      ? e.promo_plano
      : e.plano !== 'gratis'
        ? e.plano
        : 'pro';
  if (paga) {
    const plano = e.plano === 'starter' || e.plano === 'pro' || e.plano === 'multi_loja' ? e.plano : 'gratis';
    return { plano, origem: 'pago', promoAte: cortesia ? e.promo_ate : null, pagaAtiva: true };
  }
  const avulso = e.plano_avulso;
  if ((avulso === 'starter' || avulso === 'pro' || avulso === 'multi_loja') && promoAtiva(e.plano_avulso_ate ?? null, agora)) {
    return { plano: avulso, origem: 'pix', promoAte: cortesia ? e.promo_ate : null, pagaAtiva: false, pixAte: e.plano_avulso_ate ?? null };
  }
  if (cortesia) {
    return { plano: planoPromo, origem: 'promo', promoAte: e.promo_ate, pagaAtiva: false };
  }
  return { plano: 'gratis', origem: 'gratis', promoAte: null, pagaAtiva: false };
}

/** Texto para a interface: "PRO grátis até DD/MM/AAAA". */
export function textoPromoAte(plano: PlanoDb, iso: string): string {
  const nome = plano === 'pro' ? 'Profissional' : plano === 'starter' ? 'Essencial' : plano === 'multi_loja' ? 'Equipe' : 'Plano';
  return `${nome} grátis até ${formatarDataBR(iso)}`;
}

/** Plano pago com Pix: "Profissional até 05/01/2027" ou, perto do fim, "Renove: Profissional vence em 3 dias". */
export function textoPixAte(plano: PlanoDb, iso: string, agora = new Date(), diasAviso = 7): string {
  const nome = plano === 'pro' ? 'Profissional' : plano === 'starter' ? 'Essencial' : plano === 'multi_loja' ? 'Equipe' : 'Plano';
  const t = Date.parse(iso);
  const dias = Number.isFinite(t) ? Math.max(0, Math.ceil((t - agora.getTime()) / 86_400_000)) : 0;
  if (dias <= diasAviso) return dias <= 1 ? `Renove: ${nome} vence hoje` : `Renove: ${nome} vence em ${dias} dias`;
  return `${nome} até ${formatarDataBR(iso)}`;
}

export function formatarDataBR(iso: string): string {
  const t = Date.parse(iso);
  const d = new Date(Number.isFinite(t) ? t : Date.now());
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Campo_Grande',
  }).format(d);
}

/** Plano a gravar quando a assinatura paga é pausada ou cancelada. */
export function planoAposFimDaAssinaturaPaga(e: DadosPlanoEmpresa, agora = new Date()): PlanoDb {
  return planoVigente({ ...e, assinatura_status: 'cancelled', mp_preapproval_id: null }, agora).plano;
}

export const MENSAGEM_JA_PAGO =
  'Sua loja já tem uma assinatura paga ativa. O código não foi usado. Se quiser usar a cortesia, cancele a assinatura no Mercado Pago (Assinaturas) e fale com o suporte.';

export const MENSAGEM_JA_PROMO = 'Sua loja já está com um plano promocional ativo. Este código não foi usado.';
export const MENSAGEM_INVALIDO = 'Código inválido ou já utilizado.';
export const MENSAGEM_NAO_DONO = 'Somente o dono da loja pode usar um código.';
export const MENSAGEM_LIMITE = 'Muitas tentativas. Espere alguns minutos e tente de novo.';

export class LimitadorTentativas {
  private usos = new Map<string, number[]>();
  constructor(
    private readonly limite: number,
    private readonly janelaMs: number,
  ) {}
  atingiu(chave: string, agora = Date.now()): boolean {
    const desde = agora - this.janelaMs;
    const lista = (this.usos.get(chave) ?? []).filter((t) => t > desde);
    return lista.length >= this.limite;
  }
  registrarFalha(chave: string, agora = Date.now()): void {
    const desde = agora - this.janelaMs;
    const lista = (this.usos.get(chave) ?? []).filter((t) => t > desde);
    lista.push(agora);
    this.usos.set(chave, lista);
  }
}

/** 8 tentativas erradas a cada 15 minutos, por pessoa. */
export const LIMITE_TENTATIVAS_CODIGO = { limite: 8, janelaMs: 15 * 60_000 };
