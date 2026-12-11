'use client';

/** Janela de Ajuda: como funciona, dúvidas comuns, guia passo a passo e (se configurado) suporte pelo WhatsApp. */

import { useEffect, useId, useRef } from 'react';
import { BellRing, ClipboardList, ListChecks, MessageCircle, Send, X } from 'lucide-react';
import { linkSuporte } from '@/lib/suporte';

const DUVIDAS = [
  {
    p: 'O que é "Quem chamar agora"?',
    r: 'É a lista dos clientes que pediram orçamento e não responderam há algumas horas (12 horas, ou o tempo escolhido em Configurações). Comece o dia por ela.',
  },
  {
    p: 'Como a mensagem chega ao cliente?',
    r: 'Toque em Gerar mensagem e depois em Abrir no WhatsApp. A conversa abre com o texto pronto; você confere e envia.',
  },
  {
    p: 'Preciso instalar alguma coisa?',
    r: 'Não. Funciona no navegador do celular ou do computador. Se quiser, adicione o Bem Fechado à tela inicial do celular.',
  },
  {
    p: 'Recebo aviso com o Bem Fechado fechado?',
    r: 'Ainda não. Os avisos com som funcionam enquanto o painel estiver aberto em uma aba. Ative em Configurações, na parte Avisos.',
  },
];

export default function AjudaPainel({
  aberto,
  onFechar,
  onGuia,
}: {
  aberto: boolean;
  onFechar: () => void;
  onGuia: () => void;
}) {
  const tituloId = useId();
  const fecharRef = useRef<HTMLButtonElement>(null);
  const suporte = linkSuporte();

  useEffect(() => {
    if (!aberto) return;
    const t = window.setTimeout(() => fecharRef.current?.focus(), 30);
    function tecla(e: KeyboardEvent) {
      if (e.key === 'Escape') onFechar();
    }
    window.addEventListener('keydown', tecla);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', tecla);
    };
  }, [aberto, onFechar]);

  if (!aberto) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <button type="button" aria-label="Fechar ajuda" onClick={onFechar} className="absolute inset-0 bg-forest-deep/60 backdrop-blur-[2px]" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        className="fz-toast-in relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-line bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-foreground shadow-2xl sm:max-w-lg sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={tituloId} className="font-display text-xl font-semibold text-heading">
              Ajuda
            </h2>
            <p className="mt-1 text-[15px] text-muted">O Bem Fechado lembra você de chamar quem pediu orçamento e sumiu.</p>
          </div>
          <button
            ref={fecharRef}
            type="button"
            onClick={onFechar}
            aria-label="Fechar"
            className="-mr-2 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-paper"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <ol className="mt-4 grid gap-2">
          {[
            { Icone: ClipboardList, t: 'Anote o orçamento', d: 'Nome, WhatsApp e o que foi orçado.' },
            { Icone: BellRing, t: 'Receba o aviso', d: 'Quem não respondeu aparece em Quem chamar agora.' },
            { Icone: Send, t: 'Mande a mensagem pronta', d: 'O Bem Fechado escreve; você envia pelo WhatsApp.' },
          ].map(({ Icone, t, d }, i) => (
            <li key={t} className="flex items-start gap-3 rounded-xl bg-paper p-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-mint text-accent">
                <Icone className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-[15px] font-semibold">
                  {i + 1}. {t}
                </span>
                <span className="block text-[15px] text-muted">{d}</span>
              </span>
            </li>
          ))}
        </ol>

        <h3 className="mt-5 text-base font-semibold">Dúvidas comuns</h3>
        <div className="mt-2 divide-y divide-line rounded-xl border border-line">
          {DUVIDAS.map((d) => (
            <details key={d.p} className="group px-4">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-medium">
                {d.p}
                <span aria-hidden="true" className="text-muted transition group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="pb-3 text-[15px] text-muted">{d.r}</p>
            </details>
          ))}
        </div>

        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={onGuia}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line px-4 text-[15px] font-semibold text-foreground hover:border-accent"
          >
            <ListChecks className="h-5 w-5" />
            Ver guia passo a passo
          </button>
          {suporte ? (
            <a
              href={suporte}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-btn px-4 text-[15px] font-semibold text-white hover:bg-btn-hover"
            >
              <MessageCircle className="h-5 w-5" />
              Falar com o suporte
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}
