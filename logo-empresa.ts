/**
 * Logo da empresa no Storage (bucket público logos-empresa).
 * A pasta é o id da empresa; só o dono envia, troca ou apaga (RLS).
 */
import { createClient } from '@/lib/supabase/client';
import { SUPABASE_URL } from '@/lib/supabase/env';
import { ErroImagem, prepararLogoEmpresa } from '@/lib/imagem';

export const BUCKET_LOGOS = 'logos-empresa';
export const LIMITE_LOGO_BYTES = 2 * 1024 * 1024;
export const TIPOS_LOGO_ACEITOS = 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp';

const NOMES_LOGO = ['logo.webp', 'logo.jpg', 'logo.jpeg', 'logo.png'] as const;

export function extensaoLogo(tipo: string): 'webp' | 'jpg' {
  return tipo === 'image/jpeg' ? 'jpg' : 'webp';
}

export function caminhoLogo(empresaId: string, ext: 'webp' | 'jpg' | 'jpeg' | 'png' = 'webp'): string {
  return `${empresaId}/logo.${ext}`;
}

export function urlPublicaLogo(caminho: string, versao: string | number): string {
  const base = SUPABASE_URL.replace(/\/$/, '');
  return `${base}/storage/v1/object/public/${BUCKET_LOGOS}/${caminho}?v=${encodeURIComponent(String(versao))}`;
}

function mensagemErroStorage(erro: { message?: string } | null): string {
  const t = (erro?.message ?? '').toLowerCase();
  if (/row-level security|violat|not allowed|unauthorized|403/.test(t)) {
    return 'Somente o dono da loja pode alterar a foto.';
  }
  if (/payload|too large|maximum|size/.test(t)) {
    return 'A foto pode ter no máximo 2 MB.';
  }
  if (/mime|type|invalid/.test(t)) {
    return 'Use uma imagem PNG, JPG ou WEBP.';
  }
  return 'Não foi possível enviar a foto. Tente novamente.';
}

async function apagarLogosAntigos(empresaId: string, manter?: string): Promise<void> {
  const supabase = createClient();
  const { data } = await supabase.storage.from(BUCKET_LOGOS).list(empresaId);
  const nomes = (data ?? []).map((a) => a.name).filter((n) => NOMES_LOGO.includes(n as (typeof NOMES_LOGO)[number]) && n !== manter);
  if (nomes.length === 0) return;
  await supabase.storage.from(BUCKET_LOGOS).remove(nomes.map((n) => `${empresaId}/${n}`));
}

/** Recorta, envia e grava a URL em empresas.logo_url. Devolve a URL pública (com versão para o cache). */
export async function enviarLogoEmpresa(empresaId: string, file: File): Promise<string> {
  const blob = await prepararLogoEmpresa(file, LIMITE_LOGO_BYTES);
  const ext = extensaoLogo(blob.type);
  const caminho = caminhoLogo(empresaId, ext);
  const supabase = createClient();
  const { error } = await supabase.storage.from(BUCKET_LOGOS).upload(caminho, blob, {
    upsert: true,
    contentType: blob.type || 'image/webp',
    cacheControl: '3600',
  });
  if (error) throw new Error(mensagemErroStorage(error));
  await apagarLogosAntigos(empresaId, `logo.${ext}`);
  const url = urlPublicaLogo(caminho, Date.now());
  const { data, error: erroUpdate } = await supabase
    .from('empresas')
    .update({ logo_url: url })
    .eq('id', empresaId)
    .select('id');
  if (erroUpdate) throw new Error('A foto foi enviada, mas não deu para salvar. Tente de novo.');
  if (!data || data.length === 0) throw new Error('Somente o dono da loja pode alterar a foto.');
  return url;
}

export async function removerLogoEmpresa(empresaId: string): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase.from('empresas').update({ logo_url: null }).eq('id', empresaId).select('id');
  if (error) throw new Error('Não foi possível remover a foto. Tente novamente.');
  if (!data || data.length === 0) throw new Error('Somente o dono da loja pode alterar a foto.');
  try {
    await apagarLogosAntigos(empresaId);
  } catch {
    // A URL já saiu do cadastro; o arquivo órfão não aparece para o cliente.
  }
}

export { ErroImagem };
