'use client';

/**
 * "Pagar com Pix": gera um Pix avulso do plano (30 dias ou 12 meses) e mostra o QR Code
 * e o copia e cola. A liberação do plano é feita só pelo servidor, depois que o Mercado Pago
 * confirma o pagamento. Aqui o painel apenas pergunta ao servidor se já foi confirmado.
 */
import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Loader2, QrCode, X } from 'lucide-react';
import type { PeriodoPlano, PlanoPago } from '@/lib/assinatura';
import { formatBRL } from '@/lib/format';
import { copiarTexto } from '@/lib/followup';

type PixGerado = { id: string; copiaECola: string; qr: string; valor: number; expiraEm: string | null };

const INTERVALO_MS = 5000;
const MAX_CONSULTAS = 720; // 1 hora

function horaCurta(iso: string | null): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Campo_Grande' }).format(new Date(t));
}

export default function BotaoPagarPix({
  plano,
  nomePlano,
  periodo,
  texto = 'Pagar com Pix',
  desabilitado = false,
  onPago,
}: {
  plano: PlanoPago;
  nomePlano: string;
  periodo: PeriodoPlano;
  texto?: string;
  desabilitado?: boolean;
  onPago?: () => void;
}) {
  const [indo, setIndo] = useState(false);
  const [pix, setPix] = useState<PixGerado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pago, setPago] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [situacao, setSituacao] = useState<string | null>(null);
  const onPagoRef = useRef(onPago);
  useEffect(() => {
    onPagoRef.current = onPago;
  }, [onPago]);

  // Pergunta ao servidor se o Pix já foi confirmado (o servidor confere no Mercado Pago).
  useEffect(() => {
    if (!pix || pago) return;
    let vivo = true;
    let consultas = 0;
    const id = window.setInterval(async () => {
      consultas += 1;
      if (consultas > MAX_CONSULTAS || document.visibilityState !== 'visible') {
        if (consultas > MAX_CONSULTAS) window.clearInterval(id);
        return;
      }
      try {
        const r = await fetch('/api/assinatura/pix/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: pix.id }),
        });
        const corpo = (await r.json().catch(() => null)) as { status?: string } | null;
        if (!vivo || !corpo?.status) return;
        if (corpo.status === 'approved') {
          setPago(true);
          window.clearInterval(id);
          onPagoRef.current?.();
        } else if (['rejected', 'cancelled', 'expired', 'divergente', 'erro'].includes(corpo.status)) {
          setSituacao('Este Pix não vale mais. Gere outro para pagar.');
          window.clearInterval(id);
        }
      } catch {
        // sem conexão: tenta na próxima
      }
    }, INTERVALO_MS);
    return () => {
      vivo = false;
      window.clearInterval(id);
    };
  }, [pix, pago]);

  async function gerar() {
    setErro(null);
    setSituacao(null);
    setIndo(true);
    try {
      const res = await fetch('/api/assinatura/pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plano, periodo }),
      });
      const corpo = (await res.json().catch(() => null)) as (Partial<PixGerado> & { erro?: string }) | null;
      if (res.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent('/configuracoes#plano')}`;
        return;
      }
      if (res.ok && corpo?.id && corpo.copiaECola && corpo.qr && typeof corpo.valor === 'number') {
        setPix({ id: corpo.id, copiaECola: corpo.copiaECola, qr: corpo.qr, valor: corpo.valor, expiraEm: corpo.expiraEm ?? null });
      } else {
        setErro(corpo?.erro ?? 'Não deu para gerar o Pix. Tente de novo.');
      }
    } catch {
      setErro('Sem conexão. Confira a internet e tente de novo.');
    }
    setIndo(false);
  }

  async function copiar() {
    if (!pix) return;
    const ok = await copiarTexto(pix.copiaECola);
    if (ok) {
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1800);
    }
  }

  if (pago) {
    return (
      <p role="status" className="mt-2 rounded-xl bg-mint p-3 text-[15px] font-medium text-heading">
        Pix confirmado. Seu plano {nomePlano} já está liberado.
      </p>
    );
  }

  return (
    <div className="mt-2">
      {!pix ? (
        <button
          type="button"
          onClick={() => void gerar()}
          disabled={indo || desabilitado}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-accent bg-card px-4 text-base font-semibold text-accent transition hover:bg-mint disabled:cursor-not-allowed disabled:opacity-60"
        >
          {indo ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
          {indo ? 'Gerando o Pix…' : texto}
        </button>
      ) : (
        <div className="rounded-xl border border-[#16805F]/30 bg-mint p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[15px] font-semibold text-heading">
              Pix de {formatBRL(pix.valor)} · {nomePlano} {periodo === 'anual' ? '(12 meses)' : '(30 dias)'}
            </p>
            <button
              type="button"
              onClick={() => setPix(null)}
              aria-label="Fechar Pix"
              className="-mr-1 -mt-1 inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-card"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pix.qr} alt="QR Code do Pix" width={192} height={192} className="mx-auto mt-2 size-48 rounded-lg bg-white p-1" />
          <textarea
            readOnly
            value={pix.copiaECola}
            rows={3}
            aria-label="Pix copia e cola"
            onFocus={(e) => e.currentTarget.select()}
            className="mt-2 w-full resize-none break-all rounded-lg border border-line bg-card p-2 font-mono text-xs"
          />
          <button
            type="button"
            onClick={() => void copiar()}
            className="mt-1 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-btn px-4 font-semibold text-white hover:bg-btn-hover"
          >
            {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copiado ? 'Código copiado' : 'Copiar código Pix'}
          </button>
          <p className="mt-2 flex items-center gap-2 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            Aguardando o pagamento{pix.expiraEm ? `. O código vale até ${horaCurta(pix.expiraEm)}` : ''}. Pode deixar esta tela aberta.
          </p>
          {situacao ? <p className="mt-1 text-sm font-medium text-loss">{situacao}</p> : null}
        </div>
      )}
      {erro ? <p className="mt-2 text-center text-sm text-rose-700 dark:text-rose-300">{erro}</p> : null}
    </div>
  );
}
