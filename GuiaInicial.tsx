'use client';

/**
 * Guia de boas-vindas (primeira visita): passos curtos. Quem controla se aparece é o painel,
 * que guarda "visto" em localStorage e reabre pelo menu da conta ("Ver guia novamente").
 */

import Link from 'next/link';
import { BellRing, ClipboardList, MessageCircle, QrCode, Send, X } from 'lucide-react';

const PASSOS = [
  {
    Icone: QrCode,
    titulo: 'Cadastre seu Pix e seu ramo',
    texto: 'Em Configurações, informe sua chave Pix, o link de avaliação no Google e o ramo do seu negócio. Assim o orçamento sai com Pix e as mensagens com as palavras do seu trabalho.',
  },
  {
    Icone: ClipboardList,
    titulo: 'Cadastre um orçamento',
    texto: 'Toque em Novo orçamento e informe o cliente, o WhatsApp, o que foi orçado e o valor.',
  },
  {
    Icone: BellRing,
    titulo: 'Veja quem chamar agora',
    texto: 'O bloco Quem chamar agora mostra os clientes que estão há mais tempo sem resposta. Comece sempre por ele.',
  },
  {
    Icone: MessageCircle,
    titulo: 'Gere a mensagem',
    texto:
      'O botão Gerar mensagem escreve um texto pronto para o cliente. Revise, edite se quiser e toque em Abrir no WhatsApp para enviar com o texto pronto.',
  },
  {
    Icone: Send,
    titulo: 'Registre o resultado',
    texto:
      'O botão WhatsApp do cartão abre a conversa com o cliente. Depois, use Atualizar situação para registrar se houve resposta, venda fechada ou não.',
  },
  {
    Icone: Send,
    titulo: 'Envie o link do orçamento',
    texto:
      'Em Link do orçamento e Pix, monte os itens e toque em Enviar link. O cliente vê tudo, aceita e paga com Pix. Você recebe o aviso aqui no painel.',
  },
] as const;

export default function GuiaInicial({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  if (!aberto) return null;
  return (
    <section
      aria-labelledby="titulo-guia"
      className="fz-toast-in rounded-2xl border border-line border-t-4 border-t-[#16805F] bg-card p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="titulo-guia" className="font-display text-xl font-semibold text-heading">
            Bem-vindo ao Bem Fechado
          </h2>
          <p className="mt-1 text-[15px] text-muted">Veja em 4 passos como fechar mais orçamentos pelo WhatsApp.</p>
        </div>
        <button
          type="button"
          onClick={onFechar}
          aria-label="Fechar o guia"
          className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-paper"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <ol className="mt-4 space-y-4">
        {PASSOS.map(({ Icone, titulo, texto }, i) => (
          <li key={titulo} className="flex items-start gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-mint text-accent">
              <Icone className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-base font-semibold text-foreground">
                {i + 1}. {titulo}
              </p>
              <p className="mt-0.5 text-[15px] leading-snug text-muted">{texto}</p>
            </div>
          </li>
        ))}
      </ol>

      <Link href="/configuracoes#recebimento" onClick={onFechar} className="mt-4 inline-flex min-h-11 items-center text-[15px] font-medium text-accent underline">
        Cadastrar Pix e ramo agora
      </Link>

      <button
        type="button"
        onClick={onFechar}
        className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-btn px-5 text-base font-semibold text-white transition hover:bg-btn-hover sm:w-auto"
      >
        Entendi, vamos começar
      </button>
    </section>
  );
}