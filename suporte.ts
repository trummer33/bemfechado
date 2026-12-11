/**
 * Contato do suporte do Bem Fechado.
 * PREENCHA o número do WhatsApp do suporte (somente dígitos, com 55 e DDD, ex.: 5567999999999).
 * Enquanto estiver vazio, o botão "Falar com o suporte" não aparece (a Ajuda mostra só o guia e as dúvidas comuns).
 */
export const SUPORTE_WHATSAPP = '5567998034726';

export const suporteConfigurado = /^55\d{10,11}$/.test(SUPORTE_WHATSAPP);

export function linkSuporte(texto = 'Olá! Preciso de ajuda com o Bem Fechado.'): string | null {
  if (!suporteConfigurado) return null;
  return `https://wa.me/${SUPORTE_WHATSAPP}?text=${encodeURIComponent(texto)}`;
}
