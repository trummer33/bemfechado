'use client';

/**
 * Botão "Assinar" de um plano. Chama /api/assinatura/checkout e leva o
 * cliente para a página segura do Mercado Pago. Sem pagamento configurado no
 * servidor, mostra "Pagamento em breve".
 */

import { useEffect, useState } from 'react';
import { Loader2, Lock } from 'lucide-react';
import type { PeriodoPlano, PlanoPago, StatusAssinatura } from '@/lib/assinatura';

let statusCache: Promise<boolean> | null = null;

/** Consulta (uma vez por página) se o pagamento está ativo no servidor. */
function pagamentoAtivoNoServidor(): Promise<boolean> {
  if (!statusCache) {
    statusCache = fetch('/api/assinatura/status', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<Partial<StatusAssinatura>>) : null))
      .then((j) => j?.pagamentoAtivo === true)
      .catch(() => false);
  }
  return statusCache;
}

const ESTILOS = {
  landing: {
    base: 'mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-accent px-4 text-sm font-semibold text-accent transition hover:bg-mint disabled:cursor-not-allowed disabled:opacity-60',
    erro: 'mt-2 text-center text-xs text-red-700',
  },
  painel: {
    base: 'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-btn px-4 text-base font-semibold text-white transition hover:bg-btn-hover disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600 dark:disabled:bg-slate-800 dark:disabled:text-slate-300',
    erro: 'mt-2 text-center text-sm text-rose-700 dark:text-rose-300',
  },
} as const;

interface BotaoAssinarProps {
  plano: PlanoPago;
  nomePlano: string;
  variante?: keyof typeof ESTILOS;
  /** Se o pai já sabe, evita outra consulta. */
  pagamentoAtivo?: boolean;
  desabilitado?: boolean;
  textoDesabilitado?: string;
  /** mensal (padrão) ou anual. O valor é calculado no servidor. */
  periodo?: PeriodoPlano;
}

export default function BotaoAssinar({
  plano,
  nomePlano,
  variante = 'painel',
  pagamentoAtivo,
  desabilitado = false,
  textoDesabilitado,
  periodo = 'mensal',
}: BotaoAssinarProps) {
  const [ativo, setAtivo] = useState<boolean | null>(pagamentoAtivo ?? null);
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const estilo = ESTILOS[variante];

  useEffect(() => {
    if (pagamentoAtivo !== undefined) {
      setAtivo(pagamentoAtivo);
      return;
    }
    let vivo = true;
    void pagamentoAtivoNoServidor().then((ok) => {
      if (vivo) setAtivo(ok);
    });
    return () => {
      vivo = false;
    };
  }, [pagamentoAtivo]);

  async function assinar() {
    setErro(null);
    setIndo(true);
    try {
      const res = await fetch('/api/assinatura/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plano, periodo }),
      });
      const dados: unknown = await res.json().catch(() => null);
      const corpo = dados && typeof dados === 'object' ? (dados as Record<string, unknown>) : {};

      if (res.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent(`/dashboard?assinar=${plano}&periodo=${periodo}`)}`;
        return;
      }
      if (res.status === 503) {
        setAtivo(false);
        setIndo(false);
        return;
      }
      if (res.ok && typeof corpo.url === 'string') {
        window.location.href = corpo.url;
        return;
      }
      setErro(typeof corpo.erro === 'string' ? corpo.erro : 'Não deu para abrir o pagamento. Tente de novo.');
    } catch {
      setErro('Sem conexão. Confira a internet e tente de novo.');
    }
    setIndo(false);
  }

  if (desabilitado) {
    return (
      <button type="button" disabled className={estilo.base}>
        {textoDesabilitado ?? 'Indisponível'}
      </button>
    );
  }

  if (ativo === false) {
    return (
      <button type="button" disabled className={estilo.base} title="Os pagamentos ainda estão sendo ativados">
        Pagamento em breve
      </button>
    );
  }

  return (
    <div>
      <button type="button" onClick={() => void assinar()} disabled={indo || ativo === null} className={estilo.base}>
        {indo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
        {indo ? 'Abrindo o Mercado Pago…' : `Assinar ${nomePlano}`}
      </button>
      {erro ? <p className={estilo.erro}>{erro}</p> : null}
    </div>
  );
}