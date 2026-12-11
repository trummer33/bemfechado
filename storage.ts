import type { Orcamento, StatusOrcamento } from './types';
import { STATUS_ORDER } from './types';

const STORAGE_KEY = 'caixa-recuperado:orcamentos:v1';

const STATUS_SET = new Set<string>(STATUS_ORDER);

function isOrcamento(value: unknown): value is Orcamento {
  if (!value || typeof value !== 'object') return false;
  const o = value as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.cliente === 'string' &&
    typeof o.whatsapp === 'string' &&
    typeof o.item === 'string' &&
    typeof o.valor === 'number' &&
    Number.isFinite(o.valor) &&
    typeof o.status === 'string' &&
    STATUS_SET.has(o.status) &&
    typeof o.objecao === 'string' &&
    typeof o.criadoEm === 'string' &&
    typeof o.ultimoContatoEm === 'string' &&
    (o.fechadoEm === undefined || typeof o.fechadoEm === 'string')
  );
}

export function loadOrcamentos(): Orcamento[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    if (!parsed.every(isOrcamento)) return null;
    return parsed as Orcamento[];
  } catch {
    return null;
  }
}

export function saveOrcamentos(orcamentos: Orcamento[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(orcamentos));
  } catch {
    // quota / modo privado — ignora
  }
}

export function assertStatus(value: string): value is StatusOrcamento {
  return STATUS_SET.has(value);
}
