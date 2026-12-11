/**
 * Modo demonstração: usado SOMENTE quando NEXT_PUBLIC_SUPABASE_URL /
 * NEXT_PUBLIC_SUPABASE_ANON_KEY não estão definidas. Os dados ficam no
 * localStorage do navegador e o dashboard mostra uma faixa "Modo demonstração".
 *
 * Origem: ideia e persistência do Agente 3 (lib/seed.ts + lib/storage.ts);
 * os 8 orçamentos são os mesmos do supabase/seed.sql do Agente 1, já no
 * formato da tabela `orcamentos`.
 */
import type { Orcamento } from '@/types/database';
import { STATUS_ORDER } from './types';
import { camposLinkVazios } from './link-orcamento';

export const DEMO_EMPRESA = { id: 'demo-empresa', nome: 'Loja Demonstração' } as const;

/**
 * true para os orçamentos de exemplo: demo-1..demo-8 (este arquivo) e
 * orc_001..orc_008 (lib/seed.ts). Orçamentos reais usam UUID.
 */
export function isExemplo(id: string): boolean {
  return /^demo-\d{1,2}$/.test(id) || /^orc_\d{3}$/.test(id);
}

const STORAGE_KEY = 'caixa-recuperado:demo:orcamentos:v2';
const H = 3_600_000;

function iso(deltaHoras: number): string {
  return new Date(Date.now() + deltaHoras * H).toISOString();
}

type Semente = Omit<Orcamento, 'id' | 'empresa_id' | 'fechado_em' | keyof ReturnType<typeof camposLinkVazios>> & { fechado?: boolean };

function sementes(): Semente[] {
  return [
    { cliente_nome: 'Carlos Mendes', cliente_whatsapp: '5511987654321', item_orcado: 'Kit de embreagem completo para Fiat Palio 2012', valor: 890, objecao: 'preco', status: 'followup_enviado', ultimo_contato: iso(-48), proximo_followup: iso(24), created_at: iso(-120) },
    { cliente_nome: 'Fernanda Lima', cliente_whatsapp: '5511977123456', item_orcado: 'Par de amortecedores dianteiros para Chevrolet Onix 2020', valor: 1240, objecao: 'prazo', status: 'aguardando', ultimo_contato: iso(-6), proximo_followup: iso(48), created_at: iso(-24) },
    { cliente_nome: 'Ana Beatriz Rocha', cliente_whatsapp: '5521999887766', item_orcado: 'Pacote de limpeza de pele + avaliação dermatológica', valor: 450, objecao: 'pensando', status: 'followup_enviado', ultimo_contato: iso(-24), proximo_followup: iso(18), created_at: iso(-96) },
    { cliente_nome: 'Roberto Alves', cliente_whatsapp: '5521988776655', item_orcado: 'Pacote de 10 sessões de fisioterapia (lombar)', valor: 1800, objecao: 'concorrencia', status: 'em_negociacao', ultimo_contato: iso(-8), proximo_followup: iso(72), created_at: iso(-192) },
    { cliente_nome: 'João Pedro Santos', cliente_whatsapp: '5531991234567', item_orcado: 'Revisão completa de 60 mil km (Honda Civic 2018)', valor: 2150, objecao: 'preco', status: 'recuperado', ultimo_contato: iso(-72), proximo_followup: null, created_at: iso(-288), fechado: true },
    { cliente_nome: 'Luciana Costa', cliente_whatsapp: '5531987654321', item_orcado: 'Troca de correia dentada e tensor no Gol G6 2014', valor: 760, objecao: 'sem_resposta', status: 'perdido', ultimo_contato: iso(-216), proximo_followup: null, created_at: iso(-432), fechado: true },
    { cliente_nome: 'Marcelo Souza', cliente_whatsapp: '5541998877665', item_orcado: '4 latas de 18 L de tinta acrílica Suvinil, rolos e fitas crepe', valor: 1380, objecao: 'preco', status: 'followup_enviado', ultimo_contato: iso(-20), proximo_followup: iso(6), created_at: iso(-72) },
    { cliente_nome: 'Patrícia Nogueira', cliente_whatsapp: '5541988123456', item_orcado: 'Massa corrida 25 kg, selador acrílico e 2 galões de esmalte acetinado', valor: 520, objecao: 'outro', status: 'aguardando', ultimo_contato: iso(-3), proximo_followup: iso(36), created_at: iso(-10) },
  ];
}

export function criarDemoOrcamentos(): Orcamento[] {
  return sementes().map(({ fechado, ...s }, i) => ({
    ...s,
    id: `demo-${i + 1}`,
    empresa_id: DEMO_EMPRESA.id,
    fechado_em: fechado ? s.ultimo_contato : null,
    ...camposLinkVazios(),
  }));
}

const STATUS_SET = new Set<string>(STATUS_ORDER);

function isOrcamento(v: unknown): v is Orcamento {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.cliente_nome === 'string' &&
    typeof o.cliente_whatsapp === 'string' &&
    typeof o.item_orcado === 'string' &&
    typeof o.valor === 'number' &&
    typeof o.status === 'string' &&
    STATUS_SET.has(o.status) &&
    typeof o.created_at === 'string'
  );
}

export function carregarDemo(): Orcamento[] {
  if (typeof window === 'undefined') return criarDemoOrcamentos();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(isOrcamento)) return parsed.map((o) => ({ ...camposLinkVazios(), ...o }));
    }
  } catch {
    // ignora e recria
  }
  return criarDemoOrcamentos();
}

export function salvarDemo(orcamentos: Orcamento[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(orcamentos));
  } catch {
    // quota / modo privado
  }
}
