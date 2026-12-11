/**
 * Pix "copia e cola" (BR Code estático, padrão EMV do Banco Central).
 * Sem imports para rodar também nos testes do Node.
 *
 * Importante: este código só MONTA o texto com a chave do próprio negócio.
 * O Bem Fechado não recebe nem intermedeia o dinheiro.
 */

export const TIPOS_PIX = ['cpf', 'cnpj', 'email', 'telefone', 'aleatoria'] as const;
export type TipoPix = (typeof TIPOS_PIX)[number];

export const ROTULO_TIPO_PIX: Record<TipoPix, string> = {
  cpf: 'CPF',
  cnpj: 'CNPJ',
  email: 'E-mail',
  telefone: 'Celular',
  aleatoria: 'Chave aleatória',
};

export function isTipoPix(v: unknown): v is TipoPix {
  return typeof v === 'string' && (TIPOS_PIX as readonly string[]).includes(v);
}

const soDigitos = (s: string) => s.replace(/\D/g, '');

export function cpfValido(valor: string): boolean {
  const d = soDigitos(valor);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

export function cnpjValido(valor: string): boolean {
  const d = soDigitos(valor);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * pesos[i];
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

export type ResultadoChave = { ok: true; chave: string } | { ok: false; erro: string };

/** Valida e normaliza a chave no formato que vai dentro do BR Code (e que o banco aceita). */
export function normalizarChavePix(tipo: TipoPix, bruta: string): ResultadoChave {
  const v = bruta.trim();
  switch (tipo) {
    case 'cpf': {
      const d = soDigitos(v);
      return cpfValido(d) ? { ok: true, chave: d } : { ok: false, erro: 'CPF inválido. Confira os números.' };
    }
    case 'cnpj': {
      const d = soDigitos(v);
      return cnpjValido(d) ? { ok: true, chave: d } : { ok: false, erro: 'CNPJ inválido. Confira os números.' };
    }
    case 'email': {
      const e = v.toLowerCase();
      return e.length <= 77 && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e)
        ? { ok: true, chave: e }
        : { ok: false, erro: 'E-mail inválido.' };
    }
    case 'telefone': {
      let d = soDigitos(v);
      if (d.length === 10 || d.length === 11) d = `55${d}`;
      return /^55[1-9][0-9][0-9]{8,9}$/.test(d) && (d.length === 12 || d.length === 13)
        ? { ok: true, chave: `+${d}` }
        : { ok: false, erro: 'Celular inválido. Use DDD + número, ex.: (67) 99999-0000.' };
    }
    case 'aleatoria': {
      const e = v.toLowerCase();
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(e)
        ? { ok: true, chave: e }
        : { ok: false, erro: 'Chave aleatória inválida. Copie do app do seu banco (formato com hífens).' };
    }
  }
}

/** Maiúsculas, sem acento e só letras/números/espaço, cortado no limite do padrão. */
export function normalizarTextoPix(texto: string, max: number, comNumeros = true): string {
  const semAcento = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const filtro = comNumeros ? /[^A-Z0-9 ]/g : /[^A-Z ]/g;
  return semAcento.replace(filtro, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();
}

export const normalizarNomePix = (t: string) => normalizarTextoPix(t, 25, true);
export const normalizarCidadePix = (t: string) => normalizarTextoPix(t, 15, false);

/** CRC16/CCITT-FALSE (poly 0x1021, init 0xFFFF), em 4 dígitos hexadecimais maiúsculos. */
export function crc16(payload: string): string {
  let crc = 0xffff;
  const bytes = new TextEncoder().encode(payload);
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function campo(id: string, valor: string): string {
  const tam = new TextEncoder().encode(valor).length;
  if (tam > 99) throw new Error(`Campo ${id} do Pix maior que 99 bytes.`);
  return `${id}${String(tam).padStart(2, '0')}${valor}`;
}

export type DadosPix = {
  chave: string;
  nome: string;
  cidade: string;
  /** Em reais. Sem valor (ou 0), o cliente digita no banco. */
  valor?: number | null;
  /** Identificador (txid). Estático aceita "***" ou até 25 letras/números. */
  txid?: string;
};

/** Monta o BR Code. Lança erro se os dados não estiverem normalizados. */
export function montarPixCopiaECola(d: DadosPix): string {
  const nome = normalizarNomePix(d.nome);
  const cidade = normalizarCidadePix(d.cidade);
  if (!d.chave || d.chave.length > 77) throw new Error('Chave Pix inválida.');
  if (!nome) throw new Error('Nome do recebedor vazio.');
  if (!cidade) throw new Error('Cidade do recebedor vazia.');
  const txid = d.txid && /^[A-Za-z0-9]{1,25}$/.test(d.txid) ? d.txid : '***';

  let valor = '';
  if (d.valor != null && Number.isFinite(d.valor) && d.valor > 0) {
    if (d.valor > 9_999_999_999.99) throw new Error('Valor alto demais para o Pix.');
    valor = campo('54', d.valor.toFixed(2));
  }

  const conta = campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', d.chave));
  const semCrc =
    campo('00', '01') +
    conta +
    campo('52', '0000') +
    campo('53', '986') +
    valor +
    campo('58', 'BR') +
    campo('59', nome) +
    campo('60', cidade) +
    campo('62', campo('05', txid)) +
    '6304';
  return semCrc + crc16(semCrc);
}

/** Confere o CRC de um BR Code (útil em testes). */
export function crcConfere(codigo: string): boolean {
  if (codigo.length < 8 || codigo.slice(-8, -4) !== '6304') return false;
  return crc16(codigo.slice(0, -4)) === codigo.slice(-4);
}
