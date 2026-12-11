/**
 * Consulta de CNPJ na Receita Federal. SOMENTE NO SERVIDOR (nunca importe em 'use client').
 * Fonte principal: BrasilAPI. Se estiver fora do ar, usa a publica.cnpj.ws.
 * A BrasilAPI costuma vir sem e-mail; nesse caso tenta pegar o e-mail na publica.cnpj.ws
 * (se não conseguir, a empresa fica "pendente"). Toda resposta externa é tratada como não confiável.
 */
import type { DadosReceita } from './desconto';

const BRASILAPI = 'https://brasilapi.com.br/api/cnpj/v1';
const CNPJ_WS = 'https://publica.cnpj.ws/cnpj';
const TIMEOUT_MS = 8_000;

export class ErroConsultaCnpj extends Error {
  constructor(
    message: string,
    public readonly tipo: 'nao_encontrado' | 'indisponivel',
  ) {
    super(message);
    this.name = 'ErroConsultaCnpj';
  }
}

interface Resposta {
  status: number;
  json: unknown;
}

async function pegar(url: string): Promise<Resposta | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'BemFechado/1.0' },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    return { status: res.status, json };
  } catch {
    return null;
  }
}

function rec(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function digitos(v: unknown): string {
  return typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\D/g, '') : '';
}

function daBrasilApi(json: unknown, cnpj: string): DadosReceita | null {
  const j = rec(json);
  if (!j || digitos(j.cnpj) !== cnpj) return null;
  const razaoSocial = str(j.razao_social);
  const situacao = str(j.descricao_situacao_cadastral);
  const porte = str(j.porte);
  if (!razaoSocial || !situacao || !porte) return null;
  return { razaoSocial, situacao, porte, email: str(j.email) };
}

function daCnpjWs(json: unknown, cnpj: string): DadosReceita | null {
  const j = rec(json);
  const est = j ? rec(j.estabelecimento) : null;
  if (!j || !est || digitos(est.cnpj) !== cnpj) return null;
  const razaoSocial = str(j.razao_social);
  const situacao = str(est.situacao_cadastral);
  const porteObj = rec(j.porte);
  const porte = porteObj ? str(porteObj.descricao) : null;
  if (!razaoSocial || !situacao || !porte) return null;
  return { razaoSocial, situacao, porte, email: str(est.email) };
}

/** `cnpj` já deve estar validado (14 dígitos, dígitos verificadores corretos). */
export async function consultarCnpj(cnpj: string): Promise<DadosReceita> {
  if (!/^\d{14}$/.test(cnpj)) throw new ErroConsultaCnpj('CNPJ inválido.', 'nao_encontrado');

  const a = await pegar(`${BRASILAPI}/${cnpj}`);
  if (a && a.status === 200) {
    const d = daBrasilApi(a.json, cnpj);
    if (d) {
      if (!d.email) {
        const b = await pegar(`${CNPJ_WS}/${cnpj}`);
        const extra = b && b.status === 200 ? daCnpjWs(b.json, cnpj) : null;
        if (extra?.email) d.email = extra.email;
      }
      return d;
    }
  }

  const b = await pegar(`${CNPJ_WS}/${cnpj}`);
  if (b && b.status === 200) {
    const d = daCnpjWs(b.json, cnpj);
    if (d) return d;
  }

  const naoAchou = (r: Resposta | null) => r !== null && (r.status === 404 || r.status === 400);
  if (naoAchou(a) || naoAchou(b)) {
    throw new ErroConsultaCnpj('CNPJ não encontrado na Receita Federal.', 'nao_encontrado');
  }
  throw new ErroConsultaCnpj('Consulta da Receita indisponível.', 'indisponivel');
}