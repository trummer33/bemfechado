'use client';

/**
 * "O cliente respondeu?": a pessoa cola o que o cliente disse ("tá caro", "vou pensar"...) e recebe
 * 3 respostas curtas no tom da empresa, cada uma com Copiar e Abrir no WhatsApp.
 * - variante "cartao": dentro do cartão do orçamento (usa nome, item e valor do orçamento).
 * - variante "ferramenta": avulsa no painel, com campo opcional de WhatsApp do cliente.
 * Se a IA não responder, mostra respostas prontas para o tipo de objeção.
 */

import { useId, useRef, useState } from 'react';
import { Check, Copy, Loader2, MessageCircle, Sparkles, X } from 'lucide-react';
import EsqueletoIa from '@/components/EsqueletoIa';
import type { Orcamento } from '@/lib/types';
import { copiarTexto } from '@/lib/followup';
import { assinarMensagem, linkWhatsApp, primeiroNome } from '@/lib/mensagem';
import { maskWhatsApp, onlyDigits } from '@/lib/format';
import { CHIPS_OBJECAO, prontasComoResultado, type ResultadoObjecao } from '@/lib/ia/nucleo';

interface Props {
  variante: 'cartao' | 'ferramenta';
  orcamento?: Orcamento | null;
  nomeEmpresa: string;
  assinatura?: string;
  /** Orçamento de exemplo: não abre o WhatsApp de verdade. */
  simular?: boolean;
  onCopiado: (ok: boolean) => void;
  onWhatsAppAberto?: (texto: string) => void;
  onFechar?: () => void;
}

const TIMEOUT_MS = 12_000;

export default function RespondedorObjecao({
  variante,
  orcamento,
  nomeEmpresa,
  assinatura = '',
  simular = false,
  onCopiado,
  onWhatsAppAberto,
  onFechar,
}: Props) {
  const campoId = useId();
  const [texto, setTexto] = useState('');
  const [telefone, setTelefone] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoObjecao | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<number | null>(null);
  const pedido = useRef<AbortController | null>(null);

  const ctx = {
    clienteNome: orcamento?.cliente_nome,
    item: orcamento?.item_orcado,
    valor: orcamento && orcamento.valor > 0 ? orcamento.valor : null,
  };

  async function sugerir(conteudo = texto) {
    const t = conteudo.trim();
    if (t.length < 2) {
      setErro('Escreva ou escolha o que o cliente respondeu.');
      return;
    }
    pedido.current?.abort();
    const controller = new AbortController();
    pedido.current = controller;
    const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
    setCarregando(true);
    setErro(null);
    setAviso(null);
    try {
      const res = await fetch('/api/ia/responder-objecao', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          resposta_cliente: t.slice(0, 600),
          cliente_nome: ctx.clienteNome?.slice(0, 120),
          item_orcado: ctx.item?.slice(0, 300),
          valor: ctx.valor,
        }),
      });
      const json = (await res.json().catch(() => null)) as (ResultadoObjecao & { aviso?: string; erro?: string }) | null;
      if (res.status === 401) {
        setErro('Sua sessão terminou. Entre novamente.');
        return;
      }
      if (res.status === 422 && json?.erro) {
        setErro(json.erro);
        return;
      }
      if (!res.ok || !json?.respostas?.length) throw new Error('falha');
      setResultado(json);
      setAviso(json.aviso ?? null);
    } catch {
      if (pedido.current !== controller) return;
      setResultado(prontasComoResultado(t, ctx));
      setAviso('A inteligência artificial não respondeu agora. Mostramos respostas prontas para esse tipo de resposta.');
    } finally {
      window.clearTimeout(timer);
      if (pedido.current === controller) {
        pedido.current = null;
        setCarregando(false);
      }
    }
  }

  function final(t: string) {
    return assinarMensagem(t, assinatura, nomeEmpresa);
  }

  async function copiar(i: number, t: string) {
    const ok = await copiarTexto(final(t));
    onCopiado(ok);
    if (ok) {
      setCopiado(i);
      window.setTimeout(() => setCopiado((c) => (c === i ? null : c)), 1800);
    }
  }

  function abrir(t: string) {
    const msg = final(t);
    if (!simular) {
      const numero = orcamento?.cliente_whatsapp ?? onlyDigits(telefone);
      const url = numero && numero.length >= 10 ? linkWhatsApp(numero, msg) : `https://wa.me/?text=${encodeURIComponent(msg)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    }
    onWhatsAppAberto?.(msg);
  }

  const nome = orcamento ? primeiroNome(orcamento.cliente_nome) : '';
  const cartao = variante === 'cartao';

  return (
    <div className={cartao ? 'fz-toast-in mt-4 rounded-xl border border-sky-200 bg-sky-50/70 p-3 dark:border-sky-800 dark:bg-sky-950/40 sm:p-4' : ''}>
      {cartao ? (
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-base font-semibold text-heading">O que {nome || 'o cliente'} respondeu?</p>
          {onFechar ? (
            <button
              type="button"
              onClick={onFechar}
              aria-label="Fechar"
              className="-mr-1 inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted transition hover:bg-card"
            >
              <X className="h-5 w-5" />
            </button>
          ) : null}
        </div>
      ) : null}

      <p className="text-sm text-muted">Toque em uma resposta comum ou cole o que o cliente escreveu.</p>
      <div className="-mx-1 mt-2 flex flex-wrap gap-2 px-1" role="group" aria-label="Respostas comuns de clientes">
        {CHIPS_OBJECAO.map((c) => (
          <button
            key={c.rotulo}
            type="button"
            disabled={carregando}
            onClick={() => {
              setTexto(c.texto);
              void sugerir(c.texto);
            }}
            className={`min-h-11 rounded-full border px-3.5 text-sm font-medium transition disabled:opacity-60 ${
              texto === c.texto ? 'border-btn bg-btn text-white' : 'border-line bg-card text-foreground hover:border-accent'
            }`}
          >
            {c.rotulo}
          </button>
        ))}
      </div>

      <label htmlFor={campoId} className="mt-3 block text-[15px] font-medium text-foreground">
        Resposta do cliente
      </label>
      <textarea
        id={campoId}
        value={texto}
        onChange={(e) => setTexto(e.target.value.slice(0, 600))}
        rows={3}
        placeholder="Exemplo: achei caro, vi mais barato em outra loja"
        className="mt-1.5 w-full resize-y rounded-xl border border-line bg-card px-3.5 py-3 text-base leading-6 text-foreground outline-none transition placeholder:text-slate-400 focus:border-accent focus:ring-2 focus:ring-accent/25"
      />

      {!cartao ? (
        <label className="mt-3 block">
          <span className="mb-1.5 block text-[15px] font-medium text-foreground">WhatsApp do cliente (opcional)</span>
          <input
            value={maskWhatsApp(telefone)}
            onChange={(e) => setTelefone(onlyDigits(e.target.value).slice(0, 11))}
            placeholder="(67) 99999-9999"
            inputMode="tel"
            autoComplete="off"
            className="h-12 w-full rounded-xl border border-line bg-card px-3.5 text-base text-foreground outline-none transition placeholder:text-slate-400 focus:border-accent focus:ring-2 focus:ring-accent/25"
          />
          <span className="mt-1 block text-sm text-muted">Sem número, o WhatsApp abre para você escolher a conversa.</span>
        </label>
      ) : null}

      {erro ? <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">{erro}</p> : null}

      <button
        type="button"
        onClick={() => void sugerir()}
        disabled={carregando || texto.trim().length < 2}
        className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-btn px-5 text-base font-semibold text-white transition hover:bg-btn-hover disabled:opacity-50 sm:w-auto"
      >
        {carregando ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
        {carregando ? 'Pensando nas respostas…' : resultado ? 'Sugerir de novo' : 'Sugerir respostas'}
      </button>

      {carregando ? (
        <div className="mt-4">
          <EsqueletoIa texto="A IA está escrevendo…" cartoes={3} />
        </div>
      ) : null}

      {resultado && !carregando ? (
        <div className="mt-4 space-y-2.5" aria-live="polite">
          {aviso ? <p className="text-sm text-muted">{aviso}</p> : null}
          {resultado.respostas.map((r, i) => (
            <div key={`${i}-${r.texto.slice(0, 12)}`} className="rounded-xl border border-line bg-card p-3">
              <p className="text-sm font-semibold text-accent">{r.titulo}</p>
              <p className="mt-1 whitespace-pre-line text-base leading-6 text-foreground">{final(r.texto)}</p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void copiar(i, r.texto)}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line px-3 text-[15px] font-medium text-foreground transition hover:border-accent"
                >
                  {copiado === i ? <Check className="h-4 w-4 text-[#16805F]" /> : <Copy className="h-4 w-4" />}
                  {copiado === i ? 'Copiado' : 'Copiar'}
                </button>
                <button
                  type="button"
                  onClick={() => abrir(r.texto)}
                  className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-btn px-3 text-[15px] font-semibold text-white transition hover:bg-btn-hover"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span className="min-[380px]:hidden">WhatsApp</span>
                  <span className="hidden min-[380px]:inline">Abrir no WhatsApp</span>
                </button>
              </div>
            </div>
          ))}
          <p className="text-sm text-muted">
            {resultado.fonte === 'ia'
              ? 'Sugestões da inteligência artificial. Leia antes de enviar.'
              : 'Respostas prontas. Ajuste se quiser antes de enviar.'}
          </p>
        </div>
      ) : null}
    </div>
  );
}
