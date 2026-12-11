/**
 * Desconto "Empresa verificada" (20%) para CNPJ de grande porte.
 * Regras de elegibilidade e aprovação do CNPJ, sem dependências, testadas em scripts/testar-desconto.mts.
 * Os valores (preço de lançamento, anual e 20%) ficam em lib/precos.ts.
 */

export type StatusDesconto = 'pendente' | 'aprovado' | 'negado';

/** Dados da empresa na Receita Federal (já normalizados pela consulta). */
export interface DadosReceita {
  razaoSocial: string;
  situacao: string;
  porte: string;
  email: string | null;
}

export function normalizarTexto(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
}

export type Elegibilidade = { ok: true } | { ok: false; motivo: 'inativa' | 'porte' };

/** Elegível: situação cadastral ATIVA e porte "DEMAIS" (não é ME nem EPP). */
export function avaliarElegibilidade(d: DadosReceita): Elegibilidade {
  if (normalizarTexto(d.situacao) !== 'ATIVA') return { ok: false, motivo: 'inativa' };
  if (normalizarTexto(d.porte) !== 'DEMAIS') return { ok: false, motivo: 'porte' };
  return { ok: true };
}

/** Provedores de e-mail gratuito: o domínio deles não prova que a pessoa é da empresa. */
const DOMINIOS_GRATUITOS = new Set([
  'gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.com.br', 'outlook.com', 'outlook.com.br',
  'live.com', 'live.com.br', 'msn.com', 'yahoo.com', 'yahoo.com.br', 'ymail.com', 'icloud.com',
  'me.com', 'mac.com', 'aol.com', 'bol.com.br', 'uol.com.br', 'terra.com.br', 'ig.com.br',
  'globo.com', 'globomail.com', 'r7.com', 'oi.com.br', 'zipmail.com.br', 'protonmail.com',
  'proton.me', 'pm.me', 'tutanota.com', 'zoho.com', 'gmx.com', 'mail.com', 'yandex.com',
]);

export function emailNormalizado(email: string | null | undefined): string | null {
  if (!email) return null;
  const e = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

export function dominioDoEmail(email: string | null | undefined): string | null {
  const e = emailNormalizado(email);
  return e ? e.slice(e.lastIndexOf('@') + 1) : null;
}

export function dominioGratuito(dominio: string): boolean {
  return DOMINIOS_GRATUITOS.has(dominio.toLowerCase());
}

export type MotivoDecisao =
  | 'email_igual'
  | 'dominio_igual'
  | 'email_nao_confirmado'
  | 'sem_email_receita'
  | 'email_diferente';

export interface DecisaoDesconto {
  status: 'aprovado' | 'pendente';
  motivo: MotivoDecisao;
}

/**
 * Aprova sozinho SOMENTE quando o e-mail da conta (confirmado) é igual ao e-mail da Receita,
 * ou quando tem o mesmo domínio e esse domínio não é de e-mail gratuito. Senão fica "pendente".
 */
export function decidirDesconto(
  receita: DadosReceita,
  emailConta: string,
  emailContaConfirmado: boolean,
): DecisaoDesconto {
  if (!emailContaConfirmado) return { status: 'pendente', motivo: 'email_nao_confirmado' };
  const doCnpj = emailNormalizado(receita.email);
  const daConta = emailNormalizado(emailConta);
  if (!doCnpj || !daConta) return { status: 'pendente', motivo: 'sem_email_receita' };
  if (doCnpj === daConta) return { status: 'aprovado', motivo: 'email_igual' };
  const dCnpj = dominioDoEmail(doCnpj);
  const dConta = dominioDoEmail(daConta);
  if (dCnpj && dConta && dCnpj === dConta && !dominioGratuito(dCnpj)) {
    return { status: 'aprovado', motivo: 'dominio_igual' };
  }
  return { status: 'pendente', motivo: 'email_diferente' };
}