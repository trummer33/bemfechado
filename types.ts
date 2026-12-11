/**
 * Tipos compartilhados da interface do Bem Fechado.
 * O modelo de dados é a linha da tabela `orcamentos` (types/database.ts).
 * Status e motivo vêm dos enums do banco; aqui ficam só os rótulos em
 * linguagem simples (mapa central de exibição) e listas de apoio.
 */
import type { Objecao, Orcamento, StatusOrcamento } from '@/types/database';

export type { Objecao, Orcamento, StatusOrcamento } from '@/types/database';

/** Rótulo exibido para cada status (o valor no banco não muda). */
export const STATUS_LABELS: Record<StatusOrcamento, string> = {
  aguardando: 'Aguardando resposta',
  followup_enviado: 'Nova mensagem enviada',
  em_negociacao: 'Em conversa',
  recuperado: 'Venda fechada',
  perdido: 'Não fechou',
};

export const STATUS_ORDER: StatusOrcamento[] = [
  'aguardando',
  'followup_enviado',
  'em_negociacao',
  'recuperado',
  'perdido',
];

export const STATUS_ABERTOS: StatusOrcamento[] = [
  'aguardando',
  'followup_enviado',
  'em_negociacao',
];

export const STATUS_FINAIS: StatusOrcamento[] = ['recuperado', 'perdido'];

/** Rótulo exibido para cada valor do enum objecao_orcamento. */
export const OBJECAO_LABELS: Record<Objecao, string> = {
  preco: 'Achou caro',
  prazo: 'Prazo / entrega',
  pensando: 'Está pensando',
  concorrencia: 'Vendo concorrente',
  sem_resposta: 'Sumiu / sem resposta',
  outro: 'Outro motivo',
};

export const OBJECOES_RAPIDAS: Objecao[] = ['preco', 'pensando', 'concorrencia', 'sem_resposta'];

export function rotuloObjecao(objecao: Objecao | null): string {
  return objecao ? OBJECAO_LABELS[objecao] : 'Sem motivo anotado';
}

/** Data de referência para "tempo parado": último contato ou, se nunca houve, a criação. */
export function referenciaContato(o: Pick<Orcamento, 'ultimo_contato' | 'created_at'>): string {
  return o.ultimo_contato ?? o.created_at;
}

/** Dados que o formulário de novo orçamento devolve (nomes das colunas do banco). */
export interface NovoOrcamentoInput {
  cliente_nome: string;
  cliente_whatsapp: string;
  item_orcado: string;
  valor: number;
  objecao: Objecao | null;
}

export interface OpcaoMensagem {
  tipo?: string;
  texto: string;
}

/** Contrato de entrada da rota /api/gerar-followup. */
export interface GerarFollowupPayload {
  cliente_nome: string;
  item_orcado: string;
  valor: number;
  objecao: string;
  horas_sem_resposta: number;
  nome_empresa: string;
}

/** Contrato de saída da rota /api/gerar-followup. */
export interface FollowUpGerado {
  curta_direta: string;
  quebra_objecao: string;
  ultima_chamada: string;
}

export interface GerarFollowupResposta extends FollowUpGerado {
  opcoes: { tipo: string; chave: keyof FollowUpGerado; texto: string }[];
  fonte: 'xai' | 'modelo_local';
}