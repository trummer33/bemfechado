'use client';

/**
 * Preferências de aviso DESTE aparelho (ficam no navegador, não na conta):
 * som ao aparecer alguém em "Quem chamar agora" e aviso do navegador.
 * Os dois começam desligados: o navegador só toca som depois de um toque na página.
 */
import { useCallback, useEffect, useState } from 'react';

export interface PreferenciasAviso {
  som: boolean;
  navegador: boolean;
}

const CHAVE = 'fz-avisos';
const EVENTO = 'fz-avisos-mudou';
export const AVISOS_PADRAO: PreferenciasAviso = { som: false, navegador: false };

export function lerAvisos(): PreferenciasAviso {
  try {
    const bruto = window.localStorage.getItem(CHAVE);
    if (!bruto) return { ...AVISOS_PADRAO };
    const v = JSON.parse(bruto) as Partial<PreferenciasAviso>;
    return { som: v.som === true, navegador: v.navegador === true };
  } catch {
    return { ...AVISOS_PADRAO };
  }
}

export function salvarAvisos(p: PreferenciasAviso): void {
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(p));
  } catch {
    // sem armazenamento: vale só nesta visita
  }
  window.dispatchEvent(new Event(EVENTO));
}

export function useAvisos() {
  const [avisos, setAvisos] = useState<PreferenciasAviso>(AVISOS_PADRAO);
  useEffect(() => {
    const atualizar = () => setAvisos(lerAvisos());
    atualizar();
    window.addEventListener(EVENTO, atualizar);
    window.addEventListener('storage', atualizar);
    return () => {
      window.removeEventListener(EVENTO, atualizar);
      window.removeEventListener('storage', atualizar);
    };
  }, []);
  const definir = useCallback((parcial: Partial<PreferenciasAviso>) => {
    salvarAvisos({ ...lerAvisos(), ...parcial });
  }, []);
  return { avisos, definir };
}

export type PermissaoNavegador = 'granted' | 'denied' | 'default' | 'indisponivel';

export function permissaoNavegador(): PermissaoNavegador {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'indisponivel';
  return Notification.permission;
}

/** Pede permissão de aviso do navegador. Chame SOMENTE a partir de um botão. */
export async function pedirPermissaoNavegador(): Promise<PermissaoNavegador> {
  if (!('Notification' in window)) return 'indisponivel';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/** Mostra um aviso do navegador, se permitido. Alguns celulares não aceitam sem app instalado: falha em silêncio. */
export function avisoNavegador(titulo: string, corpo: string): boolean {
  if (permissaoNavegador() !== 'granted') return false;
  try {
    const n = new Notification(titulo, { body: corpo, icon: '/icons/icon-192.png', tag: 'fz-chamar-agora' });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
