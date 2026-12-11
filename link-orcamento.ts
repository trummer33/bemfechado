/**
 * Link público do orçamento (/o/[token]): campos, itens e mensagens.
 * Sem imports de React/Supabase para poder ser usado no cliente, no servidor e nos testes.
 */

export const REGEX_TOKEN = /^[A-Za-z0-9_-]{20,40}$/;

export function tokenValido(t: unknown): t is string {
  return typeof t === 'string' && REGEX_TOKEN.test(t);
}

export type ItemOrcamento = { descricao: string; quantidade: number; valor_unitario: number };

export const MAX_ITENS = 30;

/** Campos novos (migration 0010) com valores vazios, para exemplos e modo demonstração. */
export function camposLinkVazios(): {
  token: string;
  itens: ItemOrcamento[];
  valido_ate: string | null;
  observacoes: string | null;
  visualizado_em: string | null;
  visualizacoes: number;
  aceito_em: string | null;
  pago_em: string | null;
  lembrete_ativo: boolean;
  lembrete_optin_em: string | null;
  lembrete_optin_por: string | null;
  lembrete_optout_em: string | null;
  cliente_respondeu_em: string | null;
  lembretes_enviados: number;
} {
  return {
    token: '',
    itens: [],
    valido_ate: null,
    observacoes: null,
    visualizado_em: null,
    visualizacoes: 0,
    aceito_em: null,
    pago_em: null,
    lembrete_ativo: false,
    lembrete_optin_em: null,
    lembrete_optin_por: null,
    lembrete_optout_em: null,
    cliente_respondeu_em: null,
    lembretes_enviados: 0,
  };
}

/** Lê itens vindos do banco (jsonb) sem confiar no formato. */
export function lerItens(bruto: unknown): ItemOrcamento[] {
  if (!Array.isArray(bruto)) return [];
  const itens: ItemOrcamento[] = [];
  for (const b of bruto.slice(0, MAX_ITENS)) {
    if (!b || typeof b !== 'object') continue;
    const o = b as Record<string, unknown>;
    const descricao = typeof o.descricao === 'string' ? o.descricao.trim().slice(0, 200) : '';
    const quantidade = Number(o.quantidade);
    const valor = Number(o.valor_unitario);
    if (!descricao) continue;
    itens.push({
      descricao,
      quantidade: Number.isFinite(quantidade) && quantidade > 0 ? Math.min(quantidade, 100000) : 1,
      valor_unitario: Number.isFinite(valor) && valor >= 0 ? Math.min(valor, 10_000_000) : 0,
    });
  }
  return itens;
}

export function totalItens(itens: ItemOrcamento[]): number {
  return Math.round(itens.reduce((s, i) => s + i.quantidade * i.valor_unitario, 0) * 100) / 100;
}

/** "AAAA-MM-DD" de hoje + n dias, no fuso de Campo Grande. */
export function dataMaisDias(dias: number, agora = new Date()): string {
  const base = new Date(agora.getTime() + dias * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Campo_Grande', year: 'numeric', month: '2-digit', day: '2-digit' }).format(base);
}

export function formatarDataCurta(iso: string | null | undefined): string {
  if (!iso) return '';
  const so = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00-04:00` : iso;
  const d = new Date(so);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Campo_Grande', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

export function caminhoOrcamento(token: string): string {
  return `/o/${token}`;
}

/** Link de avaliação do Google aceito (mesma regra da CHECK do banco). */
export function linkGoogleValido(url: string): boolean {
  const u = url.trim();
  if (!u || u.length > 300) return false;
  try {
    const p = new URL(u);
    if (p.protocol !== 'https:') return false;
    const h = p.hostname.toLowerCase();
    return ['google.com', 'google.com.br', 'g.page', 'goo.gl', 'g.co'].some((d) => h === d || h.endsWith(`.${d}`));
  } catch {
    return false;
  }
}
