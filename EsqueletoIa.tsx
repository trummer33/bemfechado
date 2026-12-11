'use client';

import { Loader2 } from 'lucide-react';

/** Estado imediato enquanto a IA responde: esqueleto + aviso, para a tela não parecer travada. */
export default function EsqueletoIa({
  texto = 'A IA está escrevendo…',
  cartoes = 0,
}: {
  texto?: string;
  /** Se > 0, desenha essa quantidade de cartões vazios (respondedor de objeção). */
  cartoes?: number;
}) {
  return (
    <div className="space-y-3 py-2" role="status" aria-live="polite">
      <p className="flex items-center gap-2 text-base text-muted">
        <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#16805F]" />
        {texto}
      </p>
      {cartoes > 0 ? (
        <div className="space-y-2.5">
          {Array.from({ length: cartoes }, (_, i) => (
            <div key={i} className="rounded-xl border border-line bg-card p-3">
              <div className="h-3 w-24 animate-pulse rounded bg-track" />
              <div className="mt-2 h-4 w-11/12 animate-pulse rounded bg-track" />
              <div className="mt-1.5 h-4 w-4/5 animate-pulse rounded bg-track" />
              <div className="mt-1.5 h-4 w-2/3 animate-pulse rounded bg-track" />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="h-4 w-11/12 animate-pulse rounded bg-track" />
          <div className="h-4 w-4/5 animate-pulse rounded bg-track" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-track" />
        </div>
      )}
    </div>
  );
}
