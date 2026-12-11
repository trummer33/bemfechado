/**
 * Mensagens do Supabase Auth em português, para o cadastro e o login.
 * Testado em scripts/testar-erros-auth.mts.
 */
export function mensagemErroAuth(bruta: string | null | undefined): string {
  const m = (bruta ?? '').toLowerCase();
  if (!m) return 'Não foi possível continuar. Tente de novo.';
  if (m.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (m.includes('email not confirmed'))
    return 'Falta confirmar o e-mail. Abra o link que enviamos (veja também Spam e Promoções) e depois entre aqui.';
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes'))
    return 'Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo, ou fale com a gente pelo WhatsApp.';
  if (m.includes('already registered') || m.includes('already been registered') || m.includes('user already exists'))
    return 'Este e-mail já tem conta. Toque em "Entrar" e use sua senha.';
  if (m.includes('password should be') || m.includes('weak password') || m.includes('password is too'))
    return 'A senha precisa ter pelo menos 6 caracteres.';
  if (m.includes('invalid email') || m.includes('unable to validate email') || (m.includes('email address') && m.includes('invalid')))
    return 'Confira o e-mail digitado.';
  if (m.includes('error sending') || m.includes('smtp'))
    return 'Não conseguimos enviar o e-mail de confirmação agora. Tente de novo em alguns minutos.';
  if (m.includes('failed to fetch') || m.includes('network'))
    return 'Sem conexão com a internet. Confira e tente de novo.';
  if (m.includes('signups not allowed') || m.includes('signup is disabled')) return 'O cadastro está temporariamente fechado.';
  return 'Não foi possível continuar. Tente de novo.';
}

/** Aviso mostrado em /login?erro=confirmacao (link aberto em outro aparelho/navegador ou já usado). */
export const AVISO_CONFIRMACAO =
  'Se você já tocou no link do e-mail, sua conta pode já estar confirmada: entre com seu e-mail e senha. Se não der, peça um novo cadastro ou fale com a gente.';
