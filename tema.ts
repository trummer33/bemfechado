'use client';

/**
 * Tema do painel e do login: claro, escuro ou automático (segue o aparelho).
 * A preferência fica em localStorage ("fz-tema": claro | escuro; ausente = automático).
 * O script do layout aplica a classe .dark antes da pintura; aqui só trocamos depois.
 */

import { useCallback, useEffect, useState } from 'react';

export type PreferenciaTema = 'claro' | 'escuro' | 'sistema';

export const CHAVE_TEMA = 'fz-tema';
const EVENTO = 'fz-tema-mudou';

function lerPreferencia(): PreferenciaTema {
  try {
    const v = window.localStorage.getItem(CHAVE_TEMA);
    return v === 'claro' || v === 'escuro' ? v : 'sistema';
  } catch {
    return 'sistema';
  }
}

function resolverEscuro(p: PreferenciaTema): boolean {
  return p === 'escuro' || (p === 'sistema' && window.matchMedia('(prefers-color-scheme: dark)').matches);
}

export function useTema() {
  const [preferencia, setPreferencia] = useState<PreferenciaTema>('sistema');
  const [escuro, setEscuro] = useState(false);

  useEffect(() => {
    function sincronizar() {
      const p = lerPreferencia();
      const e = resolverEscuro(p);
      document.documentElement.classList.toggle('dark', e);
      setPreferencia(p);
      setEscuro(e);
    }
    sincronizar();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', sincronizar);
    window.addEventListener(EVENTO, sincronizar);
    window.addEventListener('storage', sincronizar);
    return () => {
      mq.removeEventListener('change', sincronizar);
      window.removeEventListener(EVENTO, sincronizar);
      window.removeEventListener('storage', sincronizar);
    };
  }, []);

  const definir = useCallback((p: PreferenciaTema) => {
    try {
      if (p === 'sistema') window.localStorage.removeItem(CHAVE_TEMA);
      else window.localStorage.setItem(CHAVE_TEMA, p);
    } catch {
      // sem armazenamento: o tema vale só até recarregar
    }
    window.dispatchEvent(new Event(EVENTO));
  }, []);

  return { preferencia, escuro, definir };
}