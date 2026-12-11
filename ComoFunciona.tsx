'use client';

/**
 * Faixa de boas-vindas em linguagem simples, para contas novas ou vazias:
 * o que o Bem Fechado faz, "Como funciona" em 3 passos e "Ver exemplo".
 */

import { BellRing, ClipboardList, Eye, Plus, Send, X } from 'lucide-react';

export default function ComoFunciona({
  horasChamar,
  podeOcultar,
  temExemplo,
  onNovo,
  onExemplo,
  onRemoverExemplo,
  onOcultar,
  podeCriar,
}: {
  horasChamar: number;
  podeOcultar: boolean;
  temExemplo: boolean;
  onNovo: () => void;
  onExemplo: () => void;
  onRemoverExemplo: () => void;
  onOcultar: () => void;
  podeCriar: boolean;
}) {
  const passos = [
    { Icone: ClipboardList, titulo: 'Anote o orçamento', texto: 'Nome do cliente, WhatsApp e o que você orçou. Leva menos de um minuto.' },
    {
      Icone: BellRing,
      titulo: 'Receba o aviso',
      texto: `Se o cliente não responder em ${horasChamar} ${horasChamar === 1 ? 'hora' : 'horas'}, ele aparece em Quem chamar agora.`,
    },
    { Icone: Send, titulo: 'Mande a mensagem pronta', texto: 'O Bem Fechado escreve o texto. Você confere e envia pelo WhatsApp.' },
  ];

  return (
    <section aria-labelledby="titulo-valor" className="overflow-hidden rounded-2xl border border-line bg-card">
      <div className="relative bg-[#0E5A43] px-5 py-5 text-white sm:px-6 dark:bg-[#0f4a3a]">
        <h2 id="titulo-valor" className="pr-10 font-display text-xl font-semibold sm:text-2xl">
          Feche mais orçamentos pelo WhatsApp
        </h2>
        <p className="mt-2 max-w-3xl text-base leading-relaxed text-white/90">
          O Bem Fechado avisa quando um cliente pediu orçamento e sumiu, e escreve a mensagem para você cobrar no WhatsApp.
          Cada cliente que volta é dinheiro que estava perdido.
        </p>
        {podeOcultar ? (
          <button
            type="button"
            onClick={onOcultar}
            aria-label="Ocultar esta explicação"
            className="absolute right-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-white/80 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      <div className="px-5 py-4 sm:px-6">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Como funciona</h3>
        <ol className="mt-3 grid gap-3 sm:grid-cols-3">
          {passos.map(({ Icone, titulo, texto }, i) => (
            <li key={titulo} className="flex items-start gap-3 rounded-xl bg-paper p-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-mint text-accent">
                <Icone className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-base font-semibold text-foreground">
                  {i + 1}. {titulo}
                </span>
                <span className="mt-0.5 block text-[15px] leading-snug text-muted">{texto}</span>
              </span>
            </li>
          ))}
        </ol>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            onClick={onNovo}
            disabled={!podeCriar}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-btn px-5 text-base font-semibold text-white transition hover:bg-btn-hover disabled:opacity-50"
          >
            <Plus className="h-5 w-5" />
            Anotar meu primeiro orçamento
          </button>
          {temExemplo ? (
            <button
              type="button"
              onClick={onRemoverExemplo}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line px-5 text-base font-medium text-foreground hover:border-accent"
            >
              <X className="h-5 w-5" />
              Remover exemplo
            </button>
          ) : (
            <button
              type="button"
              onClick={onExemplo}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line px-5 text-base font-medium text-foreground hover:border-accent"
            >
              <Eye className="h-5 w-5" />
              Ver exemplo
            </button>
          )}
        </div>
        {temExemplo ? (
          <p className="mt-2 text-sm text-muted">
            O exemplo aparece só nesta tela, marcado como Exemplo. Ele não é salvo e nenhuma mensagem é enviada.
          </p>
        ) : null}
      </div>
    </section>
  );
}
