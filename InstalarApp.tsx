'use client';

/**
 * Dica discreta (só no celular) para instalar o Bem Fechado na tela inicial.
 * iPhone: instruções do Safari. Android/Chrome: botão de instalar, quando disponível.
 * Some depois de instalar ou ao dispensar. Não usa service worker.
 */

import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

interface PromptInstalacao extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const CHAVE = 'fz-instalar-oculto';

export default function InstalarApp() {
  const [visivel, setVisivel] = useState(false);
  const [ios, setIos] = useState(false);
  const [prompt, setPrompt] = useState<PromptInstalacao | null>(null);

  useEffect(() => {
    let oculto = false;
    try {
      oculto = window.localStorage.getItem(CHAVE) === '1';
    } catch {
      // sem acesso ao armazenamento: mostra a dica mesmo assim
    }
    const jaInstalado =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (oculto || jaInstalado) return;

    const ehIos =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIos(ehIos);
    if (ehIos) setVisivel(true);

    function antes(e: Event) {
      e.preventDefault();
      setPrompt(e as PromptInstalacao);
      setVisivel(true);
    }
    function instalado() {
      setVisivel(false);
    }
    window.addEventListener('beforeinstallprompt', antes);
    window.addEventListener('appinstalled', instalado);
    return () => {
      window.removeEventListener('beforeinstallprompt', antes);
      window.removeEventListener('appinstalled', instalado);
    };
  }, []);

  function dispensar() {
    try {
      window.localStorage.setItem(CHAVE, '1');
    } catch {
      // ignora
    }
    setVisivel(false);
  }

  async function instalar() {
    if (!prompt) return;
    await prompt.prompt();
    const r = await prompt.userChoice;
    if (r.outcome === 'accepted') setVisivel(false);
    setPrompt(null);
  }

  if (!visivel || (!ios && !prompt)) return null;

  return (
    <section
      aria-label="Instalar o aplicativo"
      className="rounded-2xl border border-line bg-card p-4 sm:hidden"
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-mint text-accent">
          {ios ? <Share className="h-5 w-5" /> : <Download className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold text-foreground">Instale o Bem Fechado no seu celular</p>
          <p className="mt-0.5 text-[15px] leading-snug text-muted">
            {ios
              ? 'No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início. O Bem Fechado abrirá como um aplicativo.'
              : 'Adicione o Bem Fechado à tela inicial para abrir como um aplicativo.'}
          </p>
        </div>
        <button
          type="button"
          onClick={dispensar}
          aria-label="Fechar esta dica"
          className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-paper"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="mt-3 flex gap-2">
        {!ios && prompt ? (
          <button
            type="button"
            onClick={() => void instalar()}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-btn px-4 text-[15px] font-semibold text-white"
          >
            Instalar aplicativo
          </button>
        ) : null}
        <button
          type="button"
          onClick={dispensar}
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-line px-4 text-[15px] font-medium text-muted"
        >
          Agora não
        </button>
      </div>
    </section>
  );
}