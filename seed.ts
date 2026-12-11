import type { Orcamento } from './types';
import { camposLinkVazios } from './link-orcamento';

function isoAgo(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

function isoAhead(hours: number): string {
  return new Date(Date.now() + hours * 3_600_000).toISOString();
}

/**
 * Orçamentos de exemplo com datas relativas a "agora",
 * para que os 4 KPIs do dashboard nasçam com valores realistas.
 */
export function criarSeedOrcamentos(): Orcamento[] {
  const empresaPadrao = process.env.NEXT_PUBLIC_EMPRESA_ID || 'seed-empresa';

  return [
    {
      id: 'orc_001',
      empresa_id: empresaPadrao,
      cliente_nome: 'Ana Souza',
      cliente_whatsapp: '67991554422',
      item_orcado: 'Geladeira Frost Free 400L',
      valor: 4290,
      status: 'aguardando',
      objecao: 'preco',
      created_at: isoAgo(40),
      ultimo_contato: isoAgo(36),
      proximo_followup: isoAhead(8),
      fechado_em: null,
      ...camposLinkVazios(),
    },
    {
      id: 'orc_002',
      empresa_id: empresaPadrao,
      cliente_nome: 'Carlos Mendes',
      cliente_whatsapp: '67998221100',
      item_orcado: 'Notebook Dell 16GB',
      valor: 3850,
      status: 'followup_enviado',
      objecao: 'concorrencia',
      created_at: isoAgo(30),
      ultimo_contato: isoAgo(8),
      proximo_followup: isoAhead(16),
      fechado_em: null,
      ...camposLinkVazios(),
    },
    {
      id: 'orc_003',
      empresa_id: empresaPadrao,
      cliente_nome: 'Juliana Prado',
      cliente_whatsapp: '67997445588',
      item_orcado: 'Cozinha planejada (projeto)',
      valor: 12700,
      status: 'em_negociacao',
      objecao: 'outro',
      created_at: isoAgo(80),
      ultimo_contato: isoAgo(52),
      proximo_followup: isoAhead(4),
      fechado_em: null,
      ...camposLinkVazios(),
    },
    {
      id: 'orc_004',
      empresa_id: empresaPadrao,
      cliente_nome: 'Ricardo Alves',
      cliente_whatsapp: '6733831200',
      item_orcado: 'Ar-condicionado 12.000 BTUs',
      valor: 2199,
      status: 'aguardando',
      objecao: 'sem_resposta',
      created_at: isoAgo(96),
      ultimo_contato: isoAgo(72),
      proximo_followup: isoAgo(24),
      fechado_em: null,
      ...camposLinkVazios(),
    },
    {
      id: 'orc_005',
      empresa_id: empresaPadrao,
      cliente_nome: 'Fernanda Lima',
      cliente_whatsapp: '67999112233',
      item_orcado: 'Sofá retrátil 3 lugares',
      valor: 3490,
      status: 'recuperado',
      objecao: 'preco',
      created_at: isoAgo(120),
      ultimo_contato: isoAgo(50),
      proximo_followup: null,
      fechado_em: isoAgo(48),
      ...camposLinkVazios(),
    },
    {
      id: 'orc_006',
      empresa_id: empresaPadrao,
      cliente_nome: 'Bruno Teixeira',
      cliente_whatsapp: '67996001122',
      item_orcado: 'iPhone 16 128GB',
      valor: 5999,
      status: 'perdido',
      objecao: 'concorrencia',
      created_at: isoAgo(200),
      ultimo_contato: isoAgo(90),
      proximo_followup: null,
      fechado_em: isoAgo(84),
      ...camposLinkVazios(),
    },
    {
      id: 'orc_007',
      empresa_id: empresaPadrao,
      cliente_nome: 'Patrícia Gomes',
      cliente_whatsapp: '67998887766',
      item_orcado: 'Sistema de energia solar',
      valor: 18500,
      status: 'em_negociacao',
      objecao: 'outro',
      created_at: isoAgo(18),
      ultimo_contato: isoAgo(5),
      proximo_followup: isoAhead(12),
      fechado_em: null,
      ...camposLinkVazios(),
    },
    {
      id: 'orc_008',
      empresa_id: empresaPadrao,
      cliente_nome: 'Diego Martins',
      cliente_whatsapp: '67991234567',
      item_orcado: 'TV 65" 4K',
      valor: 4150,
      status: 'recuperado',
      objecao: 'sem_resposta',
      created_at: isoAgo(260),
      ultimo_contato: isoAgo(250),
      proximo_followup: null,
      fechado_em: isoAgo(240),
      ...camposLinkVazios(),
    },
  ];
}