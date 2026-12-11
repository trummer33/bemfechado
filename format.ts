/** Formatação pt-BR e máscaras. Origem: Agente 3 (toWaMeNumber removido: usar lib/whatsapp.ts). */
const BRL = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatBRL(valor: number): string {
  return BRL.format(valor);
}

/** Converte dígitos digitados (centavos) em valor numérico. "123456" → 1234.56 */
export function centavosParaValor(digits: string): number {
  const limpo = digits.replace(/\D/g, '');
  if (!limpo) return 0;
  return Number(limpo) / 100;
}

/** Máscara de moeda a partir dos dígitos (centavos). */
export function maskBRLFromDigits(digits: string): string {
  const limpo = digits.replace(/\D/g, '');
  if (!limpo) return '';
  return formatBRL(Number(limpo) / 100);
}

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

/**
 * Máscara brasileira de WhatsApp.
 * 10 dígitos: (67) 3383-1200
 * 11 dígitos: (67) 99999-9999
 */
export function maskWhatsApp(input: string): string {
  const d = onlyDigits(input).slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  }
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function isWhatsAppValido(whatsapp: string): boolean {
  const d = onlyDigits(whatsapp);
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) {
    const nacional = d.slice(2);
    return nacional.length === 10 || nacional.length === 11;
  }
  return d.length === 10 || d.length === 11;
}

export type NivelParado = 'ok' | 'alerta' | 'critico';

export interface TempoParado {
  label: string;
  horas: number;
  nivel: NivelParado;
}

export function calcularTempoParado(
  fromIso: string,
  nowMs: number = Date.now(),
): TempoParado {
  const ms = Math.max(0, nowMs - new Date(fromIso).getTime());
  const horas = ms / 3_600_000;
  const minutosTotais = Math.floor(ms / 60_000);
  const dias = Math.floor(horas / 24);
  const horasRestantes = Math.floor(horas % 24);
  const minutos = minutosTotais % 60;

  let label: string;
  if (minutosTotais < 1) {
    label = 'agora';
  } else if (minutosTotais < 60) {
    label = `${minutosTotais} min`;
  } else if (horas < 24) {
    label = minutos > 0 ? `${Math.floor(horas)}h ${minutos}min` : `${Math.floor(horas)}h`;
  } else if (dias === 1) {
    label = horasRestantes > 0 ? `1 dia e ${horasRestantes}h` : '1 dia';
  } else {
    label = horasRestantes > 0 ? `${dias} dias e ${horasRestantes}h` : `${dias} dias`;
  }

  const nivel: NivelParado = horas >= 48 ? 'critico' : horas >= 24 ? 'alerta' : 'ok';
  return { label, horas, nivel };
}

export function isNoMesAtual(iso: string, now: Date = new Date()): boolean {
  const d = new Date(iso);
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/** Tempo parado em palavras simples: "parado há 3 dias". */
export function textoParado(fromIso: string, nowMs: number = Date.now()): string {
  const minutos = Math.max(0, Math.floor((nowMs - new Date(fromIso).getTime()) / 60_000));
  if (minutos < 5) return 'agora há pouco';
  if (minutos < 60) return `parado há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `parado há ${horas} ${horas === 1 ? 'hora' : 'horas'}`;
  const dias = Math.floor(horas / 24);
  if (dias < 30) return `parado há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
  const meses = Math.floor(dias / 30);
  return `parado há ${meses} ${meses === 1 ? 'mês' : 'meses'}`;
}

/** Data curta pt-BR: "04/12". */
export function dataCurta(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}