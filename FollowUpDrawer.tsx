'use client';

/**
 * Drawer "Gerar Mensagem IA". Origem: Agente 3.
 * Integração: envia o contrato do Agente 2 ({cliente_nome, item_orcado, valor,
 * objecao, horas_sem_resposta, nome_empresa}), lê `opcoes` da resposta e monta
 * o link com gerarLinkWhatsApp (lib/whatsapp.ts do Agente 2).
 */

import { useEffect, useId, useState } from 'react';
import { Check, Copy, Loader2, MessageCircle, RefreshCw, X } from 'lucide-react';
import {
  referenciaContato,
  rotuloObjecao,
  type GerarFollowupPayload,
  type OpcaoMensagem,
  type Orcamento,
} from '@/lib/types';
import { calcularTempoParado, formatBRL } from '@/lib/format';
import { tentarGerarLinkWhatsApp } from '@/lib/whatsapp';
import { copiarTexto, parseOpcoesIA } from '@/lib/followup';

interface FollowUpDrawerProps {
  orcamento: Orcamento | null;
  nowMs: number;
  nomeEmpresa: string;
  onClose: () => void;
  onWhatsAppAberto: (id: string, mensagem: string) => void;
}

export default function FollowUpDrawer({
  orcamento,
  nowMs,
  nomeEmpresa,
  onClose,
  onWhatsAppAberto,
}: FollowUpDrawerProps) {
  const titleId = useId();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opcoes, setOpcoes] = useState<OpcaoMensagem[]>([]);
  const [copied, setCopied] = useState<number | null>(null);
  const [requestKey, setRequestKey] = useState(0);

  const aberto = Boolean(orcamento);

  useEffect(() => {
    if (!orcamento) {
      setOpcoes([]);
      setError(null);
      setLoading(false);
      setCopied(null);
      return;
    }

    const alvo = orcamento;
    const controller = new AbortController();
    const tempo = calcularTempoParado(referenciaContato(alvo), nowMs);

    async function carregar() {
      setLoading(true);
      setError(null);
      setOpcoes([]);
      setCopied(null);
      try {
        const res = await fetch('/api/gerar-followup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            cliente_nome: alvo.cliente_nome,
            item_orcado: alvo.item_orcado,
            valor: alvo.valor,
            objecao: alvo.objecao ? rotuloObjecao(alvo.objecao) : '',
            horas_sem_resposta: Math.round(tempo.horas),
            nome_empresa: nomeEmpresa,
          } satisfies GerarFollowupPayload),
        });

        if (!res.ok) {
          const corpo = (await res.json().catch(() => null)) as { erro?: string } | null;
          throw new Error(corpo?.erro ?? `A API retornou ${res.status}. Tente novamente.`);
        }

        const data: unknown = await res.json();
        const parsed = parseOpcoesIA(data);
        if (parsed.length === 0) {
          throw new Error('A API não devolveu mensagens utilizáveis.');
        }
        setOpcoes(parsed);
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg =
          err instanceof Error && err.name !== 'AbortError'
            ? err.message
            : 'Não foi possível gerar as mensagens.';
        if (!(err instanceof Error && err.name === 'AbortError')) {
          setError(msg || 'Não foi possível gerar as mensagens.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void carregar();
    return () => controller.abort();
    // requestKey força o retry; nowMs propositalmente de fora para não re-disparar a cada minuto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orcamento, requestKey]);

  useEffect(() => {
    if (!aberto) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [aberto, onClose]);

  if (!orcamento) return null;
  const alvo = orcamento;

  async function handleCopiar(index: number, texto: string) {
    const ok = await copiarTexto(texto);
    if (ok) {
      setCopied(index);
      window.setTimeout(() => setCopied((atual) => (atual === index ? null : atual)), 2000);
    }
  }

  function handleWhatsApp(texto: string) {
    const url = tentarGerarLinkWhatsApp(alvo.cliente_whatsapp, texto);
    if (!url) return;
    window.open(url, '_blank', 'noopener,noreferrer');
    onWhatsAppAberto(alvo.id, texto);
  }

  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        className="absolute inset-0 bg-black/70 backdrop-blur-[2px]"
        aria-label="Fechar gerador de mensagem"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="absolute inset-x-0 bottom-0 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-zinc-800 bg-[#18181B] shadow-2xl md:inset-y-0 md:bottom-auto md:right-0 md:left-auto md:h-full md:max-h-none md:w-full md:max-w-md md:rounded-none md:rounded-l-2xl md:border-y-0 md:border-r-0"
      >
        <header className="flex items-start justify-between gap-3 border-b border-zinc-800 px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-[#10B981]">
              Mensagem com IA
            </p>
            <h2 id={titleId} className="mt-1 truncate text-lg font-semibold text-zinc-50">
              {orcamento.cliente_nome}
            </h2>
            <p className="mt-0.5 truncate text-sm text-zinc-400">
              {orcamento.item_orcado} · {formatBRL(orcamento.valor)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? <SkeletonMensagens /> : null}

          {error ? (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4">
              <p className="text-sm text-red-300">{error}</p>
              <button
                type="button"
                onClick={() => setRequestKey((k) => k + 1)}
                className="mt-3 inline-flex items-center gap-2 rounded-lg bg-red-500/20 px-3 py-2 text-sm font-medium text-red-100 transition hover:bg-red-500/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
              >
                <RefreshCw className="h-4 w-4" />
                Tentar novamente
              </button>
            </div>
          ) : null}

          {!loading && !error
            ? opcoes.map((opcao, index) => (
                <article
                  key={`${index}-${opcao.tipo ?? 'opcao'}`}
                  className="mb-3 rounded-xl border border-zinc-800 bg-zinc-950/50 p-4 last:mb-0"
                >
                  {opcao.tipo ? (
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#F59E0B]">
                      {opcao.tipo}
                    </p>
                  ) : null}
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
                    {opcao.texto}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopiar(index, opcao.texto)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
                    >
                      {copied === index ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#10B981]" />
                          Copiado!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copiar
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleWhatsApp(opcao.texto)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Abrir no WhatsApp
                    </button>
                  </div>
                </article>
              ))
            : null}
        </div>
      </aside>
    </div>
  );
}

function SkeletonMensagens() {
  return (
    <div className="space-y-3" aria-live="polite" aria-busy="true">
      <p className="mb-3 flex items-center gap-2 text-sm text-zinc-400">
        <Loader2 className="h-4 w-4 animate-spin" />
        Gerando 3 opções de mensagem…
      </p>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="animate-pulse rounded-xl border border-zinc-800 bg-zinc-950/50 p-4"
        >
          <div className="mb-3 h-3 w-24 rounded bg-zinc-800" />
          <div className="mb-2 h-3 w-full rounded bg-zinc-800" />
          <div className="mb-2 h-3 w-11/12 rounded bg-zinc-800" />
          <div className="mb-4 h-3 w-8/12 rounded bg-zinc-800" />
          <div className="flex gap-2">
            <div className="h-7 w-20 rounded-lg bg-zinc-800" />
            <div className="h-7 w-36 rounded-lg bg-zinc-800" />
          </div>
        </div>
      ))}
    </div>
  );
}
