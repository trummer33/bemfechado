'use client';

/**
 * Configurações da empresa e da conta (página /configuracoes).
 * - Com Supabase: lê e grava em public.empresas pelo cliente do navegador (RLS: só o dono altera;
 *   o banco só aceita mudar nome, whatsapp, segmento, cidade, assinatura, o tempo de "Quem chamar agora" e o logo).
 * - Sem Supabase (demonstração): fica no navegador.
 */
import { createClient } from '@/lib/supabase/client';
import { supabaseConfigurado } from '@/lib/supabase/env';

export const HORAS_PADRAO = 12;
export const OPCOES_HORAS = [2, 4, 6, 12, 24, 48, 72] as const;

export const SEGMENTOS = [
  'Autopeças',
  'Oficina mecânica',
  'Clínica ou consultório',
  'Estética e beleza',
  'Material de construção',
  'Móveis e decoração',
  'Prestação de serviços',
  'Comércio em geral',
];

export interface ConfigEmpresa {
  nome: string;
  segmento: string;
  /** Somente dígitos, com 55 (ou vazio). */
  whatsapp: string;
  cidade: string;
  /** Nome de quem assina as mensagens (ou vazio). */
  assinatura: string;
  horasChamar: number;
  /** URL pública do logo (vazia = sem foto). */
  logoUrl: string;
}

export interface DadosConfiguracoes {
  modo: 'supabase' | 'demo';
  empresaId: string;
  dono: boolean;
  email: string | null;
  nomeConta: string | null;
  config: ConfigEmpresa;
}

const CHAVE_DEMO = 'fz-config-demo';
const CONFIG_DEMO_PADRAO: ConfigEmpresa = {
  nome: 'Loja Demonstração',
  segmento: '',
  whatsapp: '',
  cidade: '',
  assinatura: '',
  horasChamar: HORAS_PADRAO,
  logoUrl: '',
};

export function horasValidas(h: unknown): number {
  const n = typeof h === 'number' ? Math.round(h) : Number.NaN;
  return Number.isFinite(n) && n >= 1 && n <= 168 ? n : HORAS_PADRAO;
}

export function lerConfigDemo(): ConfigEmpresa {
  try {
    const bruto = window.localStorage.getItem(CHAVE_DEMO);
    if (!bruto) return { ...CONFIG_DEMO_PADRAO };
    const v = JSON.parse(bruto) as Partial<ConfigEmpresa>;
    return {
      nome: typeof v.nome === 'string' && v.nome.trim() ? v.nome : CONFIG_DEMO_PADRAO.nome,
      segmento: typeof v.segmento === 'string' ? v.segmento : '',
      whatsapp: typeof v.whatsapp === 'string' ? v.whatsapp : '',
      cidade: typeof v.cidade === 'string' ? v.cidade : '',
      assinatura: typeof v.assinatura === 'string' ? v.assinatura : '',
      horasChamar: horasValidas(v.horasChamar),
      logoUrl: typeof v.logoUrl === 'string' ? v.logoUrl : '',
    };
  } catch {
    return { ...CONFIG_DEMO_PADRAO };
  }
}

/** Limpa e limita os campos antes de gravar. Devolve uma mensagem de erro ou null. */
export function validarConfig(c: ConfigEmpresa): string | null {
  if (c.nome.trim().length < 2) return 'Informe o nome da empresa.';
  if (c.nome.trim().length > 80) return 'O nome da empresa pode ter até 80 caracteres.';
  if (c.segmento.trim().length > 60) return 'O ramo pode ter até 60 caracteres.';
  if (c.cidade.trim().length > 80) return 'A cidade pode ter até 80 caracteres.';
  if (c.assinatura.trim().length > 60) return 'A assinatura pode ter até 60 caracteres.';
  if (c.whatsapp && !/^[0-9]{10,15}$/.test(c.whatsapp)) return 'Confira o WhatsApp da empresa (DDD e número).';
  return null;
}

function vazioParaNulo(s: string): string | null {
  const t = s.trim();
  return t ? t : null;
}

export async function carregarConfiguracoes(): Promise<DadosConfiguracoes> {
  if (!supabaseConfigurado) {
    return { modo: 'demo', empresaId: 'demo-empresa', dono: true, email: null, nomeConta: null, config: lerConfigDemo() };
  }
  const supabase = createClient();
  const { data: auth, error: erroAuth } = await supabase.auth.getUser();
  if (erroAuth || !auth.user) throw new Error('Sessão expirada. Entre novamente.');
  const { data: vinculo, error } = await supabase
    .from('usuarios_empresa')
    .select('empresa_id, papel, empresas ( id, nome, segmento, whatsapp_comercial, cidade, assinatura_mensagem, horas_chamar_agora, logo_url )')
    .eq('user_id', auth.user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error('Não foi possível carregar as configurações. Tente novamente.');
  if (!vinculo || !vinculo.empresas) throw new Error('Seu usuário ainda não está ligado a nenhuma empresa.');
  const e = vinculo.empresas;
  const meta = (auth.user.user_metadata ?? {}) as Record<string, unknown>;
  const nomeConta = [meta.nome, meta.full_name, meta.name].find((v): v is string => typeof v === 'string' && v.trim() !== '') ?? null;
  return {
    modo: 'supabase',
    empresaId: vinculo.empresa_id,
    dono: vinculo.papel === 'dono',
    email: auth.user.email ?? null,
    nomeConta,
    config: {
      nome: e.nome,
      segmento: e.segmento ?? '',
      whatsapp: e.whatsapp_comercial ?? '',
      cidade: e.cidade ?? '',
      assinatura: e.assinatura_mensagem ?? '',
      horasChamar: horasValidas(e.horas_chamar_agora),
      logoUrl: e.logo_url ?? '',
    },
  };
}

export async function salvarConfiguracoes(dados: DadosConfiguracoes, c: ConfigEmpresa): Promise<void> {
  const erro = validarConfig(c);
  if (erro) throw new Error(erro);
  if (dados.modo === 'demo') {
    try {
      window.localStorage.setItem(CHAVE_DEMO, JSON.stringify({ ...c, nome: c.nome.trim() }));
    } catch {
      throw new Error('Não foi possível salvar neste navegador.');
    }
    return;
  }
  const supabase = createClient();
  const { data, error } = await supabase
    .from('empresas')
    .update({
      nome: c.nome.trim(),
      segmento: vazioParaNulo(c.segmento),
      whatsapp_comercial: vazioParaNulo(c.whatsapp),
      cidade: vazioParaNulo(c.cidade),
      assinatura_mensagem: vazioParaNulo(c.assinatura),
      horas_chamar_agora: horasValidas(c.horasChamar),
    })
    .eq('id', dados.empresaId)
    .select('id');
  if (error) throw new Error('Não foi possível salvar. Tente novamente.');
  if (!data || data.length === 0) throw new Error('Somente o dono da loja pode alterar estes dados.');
}

/** Envia o e-mail de troca de senha (fluxo de recuperação do Supabase). */
export async function enviarLinkTrocaSenha(email: string): Promise<void> {
  const supabase = createClient();
  const destino = `${window.location.origin}/auth/confirm?next=${encodeURIComponent('/configuracoes?senha=nova')}`;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: destino });
  if (error) throw new Error('Não foi possível enviar o e-mail agora. Tente novamente em alguns minutos.');
}

export async function definirNovaSenha(senha: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.auth.updateUser({ password: senha });
  if (error) {
    throw new Error(
      /different|same/i.test(error.message)
        ? 'A nova senha precisa ser diferente da atual.'
        : 'Não foi possível trocar a senha. Abra o link do e-mail novamente.',
    );
  }
}

export async function sairDaConta(): Promise<void> {
  if (!supabaseConfigurado) return;
  await createClient().auth.signOut();
}
