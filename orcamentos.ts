/**
 * Acesso a dados do dashboard (escrito na integração).
 * - Com Supabase: browser client + RLS. A empresa vem de usuarios_empresa.
 * - Sem Supabase: modo demonstração em localStorage (lib/demo.ts).
 * Todas as funções usam os nomes de colunas do Agente 1.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Orcamento, OrcamentoUpdate } from '@/types/database';
import { createClient } from '@/lib/supabase/client';
import { supabaseConfigurado } from '@/lib/supabase/env';
import { normalizarTelefoneBR } from '@/lib/whatsapp';
import { carregarDemo, DEMO_EMPRESA, isExemplo, salvarDemo } from './demo';
import { horasValidas, lerConfigDemo } from './configuracoes';

/** Limite do plano Grátis atingido (o banco recusa a inserção; ver migration 0009). */
export const MENSAGEM_LIMITE_GRATIS =
  'Você chegou ao limite de 10 orçamentos deste mês no plano Grátis. Para continuar, assine o plano Essencial em Assinatura: orçamentos ilimitados.';

export class ErroLimitePlano extends Error {
  constructor() {
    super(MENSAGEM_LIMITE_GRATIS);
    this.name = 'ErroLimitePlano';
  }
}
import { camposLinkVazios, lerItens, type ItemOrcamento } from './link-orcamento';
import { STATUS_FINAIS, type NovoOrcamentoInput, type StatusOrcamento } from './types';

const H = 3_600_000;
/** Intervalos da régua de follow-up automático (usados para preencher proximo_followup). */
const PRIMEIRO_FOLLOWUP_H = 24;
const PROXIMO_FOLLOWUP_H = 48;

export interface EmpresaAtual {
  id: string;
  nome: string;
  /** Horas sem resposta para aparecer em "Quem chamar agora" (Configurações; padrão 12). */
  horasChamar: number;
  /** Quem assina as mensagens (vazio = sem assinatura). */
  assinatura: string;
  /** Ramo (lib/ramos.ts) para os modelos de mensagem; null = genérico. */
  ramo: string | null;
  /** Link de avaliação no Google (vazio = não configurado). */
  googleAvaliacao: string;
  /** Pix configurado em Configurações. */
  pixConfigurado: boolean;
  /** URL pública do logo (vazia = sem foto). */
  logoUrl: string;
}

/** Dados do link do orçamento que o dono edita no painel. */
export interface DadosLinkOrcamento {
  itens: ItemOrcamento[];
  valido_ate: string | null;
  observacoes: string | null;
  /** Atualiza o valor do orçamento (soma dos itens), quando informado. */
  valor?: number;
}

export interface Repositorio {
  modo: 'supabase' | 'demo';
  empresa: EmpresaAtual;
  listar(): Promise<Orcamento[]>;
  criar(input: NovoOrcamentoInput): Promise<Orcamento>;
  atualizarStatus(id: string, status: StatusOrcamento): Promise<Orcamento>;
  registrarFollowupEnviado(orcamento: Orcamento, mensagem: string): Promise<Orcamento>;
  salvarLink(id: string, dados: DadosLinkOrcamento): Promise<Orcamento>;
  marcarPago(orcamento: Orcamento, pago: boolean): Promise<Orcamento>;
  sair(): Promise<void>;
}

function emHoras(h: number): string {
  return new Date(Date.now() + h * H).toISOString();
}

function patchStatus(atual: Orcamento, status: StatusOrcamento): OrcamentoUpdate {
  const patch: OrcamentoUpdate = { status };
  if (status !== atual.status) {
    patch.fechado_em = STATUS_FINAIS.includes(status) ? new Date().toISOString() : null;
  }
  if (STATUS_FINAIS.includes(status)) patch.proximo_followup = null;
  else if (STATUS_FINAIS.includes(atual.status)) patch.proximo_followup = emHoras(PROXIMO_FOLLOWUP_H);
  return patch;
}

function patchLink(d: DadosLinkOrcamento): OrcamentoUpdate {
  const itens = lerItens(d.itens);
  const patch: OrcamentoUpdate = {
    itens,
    valido_ate: d.valido_ate && /^\d{4}-\d{2}-\d{2}$/.test(d.valido_ate) ? d.valido_ate : null,
    observacoes: d.observacoes?.trim().slice(0, 1000) || null,
  };
  if (d.valor != null && Number.isFinite(d.valor) && d.valor > 0) patch.valor = Math.round(d.valor * 100) / 100;
  return patch;
}

function patchPago(atual: Orcamento, pago: boolean): OrcamentoUpdate {
  if (!pago) return { pago_em: null };
  return { ...patchStatus(atual, 'recuperado'), pago_em: new Date().toISOString() };
}

function patchFollowup(atual: Orcamento): OrcamentoUpdate {
  const agora = new Date().toISOString();
  const final = STATUS_FINAIS.includes(atual.status);
  return final
    ? { ultimo_contato: agora }
    : { status: 'followup_enviado', ultimo_contato: agora, proximo_followup: emHoras(PROXIMO_FOLLOWUP_H) };
}

/* ------------------------------ Supabase ------------------------------ */

async function repositorioSupabase(supabase: SupabaseClient<Database>): Promise<Repositorio> {
  const { data: auth, error: erroAuth } = await supabase.auth.getUser();
  if (erroAuth || !auth.user) throw new Error('Sessão expirada. Entre novamente.');

  const { data: vinculo, error: erroVinculo } = await supabase
    .from('usuarios_empresa')
    .select('empresa_id, empresas ( id, nome, horas_chamar_agora, assinatura_mensagem, ramo, google_avaliacao_url, pix_chave, logo_url )')
    .eq('user_id', auth.user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (erroVinculo) throw new Error(`Não foi possível carregar a empresa: ${erroVinculo.message}`);
  if (!vinculo) throw new Error('Seu usuário ainda não está vinculado a nenhuma empresa.');

  const empresa: EmpresaAtual = {
    id: vinculo.empresa_id,
    nome: vinculo.empresas?.nome ?? 'Minha Empresa',
    horasChamar: horasValidas(vinculo.empresas?.horas_chamar_agora),
    assinatura: vinculo.empresas?.assinatura_mensagem ?? '',
    ramo: vinculo.empresas?.ramo ?? null,
    googleAvaliacao: vinculo.empresas?.google_avaliacao_url ?? '',
    pixConfigurado: Boolean(vinculo.empresas?.pix_chave),
    logoUrl: vinculo.empresas?.logo_url ?? '',
  };

  async function atualizar(id: string, patch: OrcamentoUpdate): Promise<Orcamento> {
    const { data, error } = await supabase
      .from('orcamentos')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error(`Não foi possível salvar: ${error.message}`);
    return data;
  }

  return {
    modo: 'supabase',
    empresa,
    async listar() {
      const { data, error } = await supabase
        .from('orcamentos')
        .select('*')
        .eq('empresa_id', empresa.id)
        .order('created_at', { ascending: false });
      if (error) throw new Error(`Não foi possível carregar os orçamentos: ${error.message}`);
      return data ?? [];
    },
    async criar(input) {
      const agora = new Date().toISOString();
      const { data, error } = await supabase
        .from('orcamentos')
        .insert({
          empresa_id: empresa.id,
          cliente_nome: input.cliente_nome,
          cliente_whatsapp: normalizarTelefoneBR(input.cliente_whatsapp) ?? input.cliente_whatsapp,
          item_orcado: input.item_orcado,
          valor: input.valor,
          objecao: input.objecao,
          status: 'aguardando',
          ultimo_contato: agora,
          proximo_followup: emHoras(PRIMEIRO_FOLLOWUP_H),
        })
        .select('*')
        .single();
      if (error) {
        if (error.message?.startsWith('LIMITE_GRATIS')) throw new ErroLimitePlano();
        throw new Error(`Não foi possível cadastrar: ${error.message}`);
      }
      return data;
    },
    async atualizarStatus(id, status) {
      const { data: atual, error } = await supabase.from('orcamentos').select('*').eq('id', id).single();
      if (error) throw new Error(error.message);
      return atualizar(id, patchStatus(atual, status));
    },
    async registrarFollowupEnviado(orcamento, mensagem) {
      const { count } = await supabase
        .from('followups_log')
        .select('id', { count: 'exact', head: true })
        .eq('orcamento_id', orcamento.id);
      const etapa = Math.min(10, (count ?? 0) + 1);
      const { error } = await supabase.from('followups_log').insert({
        orcamento_id: orcamento.id,
        etapa,
        mensagem_gerada: mensagem,
        enviado: true,
      });
      if (error) throw new Error(`Não foi possível registrar a mensagem enviada: ${error.message}`);
      return atualizar(orcamento.id, patchFollowup(orcamento));
    },
    async salvarLink(id, dados) {
      return atualizar(id, patchLink(dados));
    },
    async marcarPago(orcamento, pago) {
      return atualizar(orcamento.id, patchPago(orcamento, pago));
    },
    async sair() {
      await supabase.auth.signOut();
    },
  };
}

/* -------------------------------- Demo -------------------------------- */

function repositorioDemo(): Repositorio {
  let dados = carregarDemo();
  const persistir = () => salvarDemo(dados);

  function aplicar(id: string, patch: OrcamentoUpdate): Orcamento {
    const atual = dados.find((o) => o.id === id);
    if (!atual) throw new Error('Orçamento não encontrado.');
    const novo: Orcamento = { ...atual, ...patch } as Orcamento;
    // Mesmo comportamento do trigger set_fechado_em do banco.
    if (patch.status && patch.status !== atual.status) {
      novo.fechado_em = STATUS_FINAIS.includes(patch.status) ? new Date().toISOString() : null;
    }
    dados = dados.map((o) => (o.id === id ? novo : o));
    persistir();
    return novo;
  }

  return {
    modo: 'demo',
    empresa: (() => {
      const c = lerConfigDemo();
      return { id: DEMO_EMPRESA.id, nome: c.nome, horasChamar: c.horasChamar, assinatura: c.assinatura, ramo: null, googleAvaliacao: '', pixConfigurado: false, logoUrl: c.logoUrl };
    })(),
    async listar() {
      return dados;
    },
    async criar(input) {
      const agora = new Date().toISOString();
      const novo: Orcamento = {
        id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `local-${Date.now()}`,
        empresa_id: DEMO_EMPRESA.id,
        cliente_nome: input.cliente_nome,
        cliente_whatsapp: normalizarTelefoneBR(input.cliente_whatsapp) ?? input.cliente_whatsapp,
        item_orcado: input.item_orcado,
        valor: input.valor,
        objecao: input.objecao,
        status: 'aguardando',
        ultimo_contato: agora,
        proximo_followup: emHoras(PRIMEIRO_FOLLOWUP_H),
        fechado_em: null,
        created_at: agora,
        ...camposLinkVazios(),
      };
      // O primeiro orçamento real tira os exemplos da demonstração.
      dados = [novo, ...dados.filter((o) => !isExemplo(o.id))];
      persistir();
      return novo;
    },
    async atualizarStatus(id, status) {
      const atual = dados.find((o) => o.id === id);
      if (!atual) throw new Error('Orçamento não encontrado.');
      return aplicar(id, patchStatus(atual, status));
    },
    async registrarFollowupEnviado(orcamento) {
      return aplicar(orcamento.id, patchFollowup(orcamento));
    },
    async salvarLink(id, dados) {
      return aplicar(id, patchLink(dados));
    },
    async marcarPago(orcamento, pago) {
      return aplicar(orcamento.id, patchPago(orcamento, pago));
    },
    async sair() {
      // nada a fazer no modo demonstração
    },
  };
}

export async function abrirRepositorio(): Promise<Repositorio> {
  if (!supabaseConfigurado) return repositorioDemo();
  return repositorioSupabase(createClient());
}
