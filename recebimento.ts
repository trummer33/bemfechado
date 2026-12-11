/**
 * Pix do negócio, link de avaliação no Google e ramo (Configurações > Recebimento e avaliações).
 * Grava direto em public.empresas pelo cliente do navegador: o banco só deixa o dono
 * alterar estas colunas (RLS + GRANT por coluna) e confere o formato com CHECKs (migration 0010).
 */
import { createClient } from '@/lib/supabase/client';
import { isTipoPix, normalizarChavePix, normalizarCidadePix, normalizarNomePix, type TipoPix } from './pix';
import { isIdRamo, type IdRamo } from './ramos';
import { linkGoogleValido } from './link-orcamento';

export interface ConfigRecebimento {
  pixTipo: TipoPix | '';
  pixChave: string;
  pixNome: string;
  pixCidade: string;
  google: string;
  ramo: IdRamo | '';
}

export const RECEBIMENTO_VAZIO: ConfigRecebimento = { pixTipo: '', pixChave: '', pixNome: '', pixCidade: '', google: '', ramo: '' };

type Linha = {
  pix_tipo: string | null;
  pix_chave: string | null;
  pix_nome: string | null;
  pix_cidade: string | null;
  google_avaliacao_url: string | null;
  ramo: string | null;
};

export type ResultadoValidacao = { ok: true; linha: Linha; config: ConfigRecebimento } | { ok: false; erro: string };

/** Valida e normaliza. `nomeEmpresa` e `cidade` preenchem o nome/cidade do Pix quando ficam em branco. */
export function validarRecebimento(c: ConfigRecebimento, nomeEmpresa: string, cidade: string): ResultadoValidacao {
  const google = c.google.trim();
  if (google && !linkGoogleValido(google)) {
    return { ok: false, erro: 'O link de avaliação precisa ser do Google (começa com https://g.page/ ou https://www.google.com/).' };
  }
  const ramo = isIdRamo(c.ramo) ? c.ramo : null;

  const chaveBruta = c.pixChave.trim();
  if (!chaveBruta) {
    return {
      ok: true,
      linha: { pix_tipo: null, pix_chave: null, pix_nome: null, pix_cidade: null, google_avaliacao_url: google || null, ramo },
      config: { ...RECEBIMENTO_VAZIO, google, ramo: ramo ?? '' },
    };
  }
  if (!isTipoPix(c.pixTipo)) return { ok: false, erro: 'Escolha o tipo da chave Pix.' };
  const chave = normalizarChavePix(c.pixTipo, chaveBruta);
  if (!chave.ok) return { ok: false, erro: chave.erro };
  const nome = normalizarNomePix(c.pixNome || nomeEmpresa);
  if (!nome) return { ok: false, erro: 'Informe o nome de quem recebe o Pix.' };
  const cid = normalizarCidadePix(c.pixCidade || cidade);
  if (!cid) return { ok: false, erro: 'Informe a cidade de quem recebe o Pix.' };
  return {
    ok: true,
    linha: { pix_tipo: c.pixTipo, pix_chave: chave.chave, pix_nome: nome, pix_cidade: cid, google_avaliacao_url: google || null, ramo },
    config: { pixTipo: c.pixTipo, pixChave: chave.chave, pixNome: nome, pixCidade: cid, google, ramo: ramo ?? '' },
  };
}

export async function carregarRecebimento(empresaId: string): Promise<ConfigRecebimento> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('empresas')
    .select('pix_tipo, pix_chave, pix_nome, pix_cidade, google_avaliacao_url, ramo')
    .eq('id', empresaId)
    .single();
  if (error) throw new Error('Não foi possível carregar os dados de recebimento.');
  return {
    pixTipo: isTipoPix(data.pix_tipo) ? data.pix_tipo : '',
    pixChave: data.pix_chave ?? '',
    pixNome: data.pix_nome ?? '',
    pixCidade: data.pix_cidade ?? '',
    google: data.google_avaliacao_url ?? '',
    ramo: isIdRamo(data.ramo) ? data.ramo : '',
  };
}

export async function salvarRecebimento(empresaId: string, linha: Linha): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase.from('empresas').update(linha).eq('id', empresaId).select('id');
  if (error) {
    if (error.code === '23514') throw new Error('Algum dado não está no formato aceito. Confira a chave Pix e o link.');
    throw new Error('Não foi possível salvar. Tente de novo.');
  }
  if (!data || data.length === 0) throw new Error('Somente o dono da empresa pode alterar estes dados.');
}
