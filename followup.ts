/** Parser tolerante da resposta da IA + copiar. Origem: Agente 3 (sem alterações de contrato). */
import type { OpcaoMensagem } from './types';

const TIPOS_PADRAO = ['Consultiva', 'Direta', 'Com urgência'] as const;

function textoDeItem(item: unknown): string | null {
  if (typeof item === 'string' && item.trim()) return item.trim();
  if (item && typeof item === 'object') {
    const o = item as Record<string, unknown>;
    const candidatos = [o.texto, o.mensagem, o.message, o.content, o.body];
    for (const c of candidatos) {
      if (typeof c === 'string' && c.trim()) return c.trim();
    }
  }
  return null;
}

function tipoDeItem(item: unknown, index: number): string | undefined {
  if (item && typeof item === 'object') {
    const o = item as Record<string, unknown>;
    const t = o.tipo ?? o.label ?? o.title ?? o.estilo;
    if (typeof t === 'string' && t.trim()) return t.trim();
  }
  return TIPOS_PADRAO[index] ?? `Opção ${index + 1}`;
}

/**
 * Aceita formatos comuns da API de follow-up:
 * - { mensagens: string[] }
 * - { opcoes: [{ tipo?, texto }] }
 * - { messages } / { options } / array puro
 */
export function parseOpcoesIA(data: unknown): OpcaoMensagem[] {
  if (!data) return [];

  let lista: unknown[] | null = null;

  if (Array.isArray(data)) {
    lista = data;
  } else if (typeof data === 'object') {
    const o = data as Record<string, unknown>;
    const candidato =
      o.opcoes ?? o.mensagens ?? o.messages ?? o.options ?? o.data ?? o.result;
    if (Array.isArray(candidato)) lista = candidato;
  }

  if (!lista) return [];

  const opcoes: OpcaoMensagem[] = [];
  lista.forEach((item, index) => {
    const texto = textoDeItem(item);
    if (!texto) return;
    opcoes.push({ tipo: tipoDeItem(item, index), texto });
  });

  return opcoes;
}

export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // cai no fallback
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = texto;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
