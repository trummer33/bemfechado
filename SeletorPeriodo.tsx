'use client';

/** Alterna entre cobrança mensal e anual (pague 10, leve 12). */

import type { PeriodoPlano } from '@/lib/precos';

export default function SeletorPeriodo({
  valor,
  onChange,
  variante = 'painel',
}: {
  valor: PeriodoPlano;
  onChange: (periodo: PeriodoPlano) => void;
  variante?: 'painel' | 'landing';
}) {
  const pista = variante === 'landing' ? 'bg-mint' : 'bg-track';
  const ativo = variante === 'landing' ? 'bg-white text-forest shadow-sm' : 'bg-card text-heading shadow-sm';
  const inativo = variante === 'landing' ? 'text-forest/70 hover:text-forest' : 'text-muted hover:text-foreground';

  return (
    <div role="radiogroup" aria-label="Como você prefere pagar" className={`grid grid-cols-2 gap-1 rounded-xl p-1 ${pista}`}>
      {(
        [
          { id: 'mensal', label: 'Mensal' },
          { id: 'anual', label: 'Anual', detalhe: 'Pague 10, leve 12' },
        ] as const
      ).map((op) => {
        const ligado = valor === op.id;
        return (
          <button
            key={op.id}
            type="button"
            role="radio"
            aria-checked={ligado}
            onClick={() => onChange(op.id)}
            className={`inline-flex min-h-12 flex-col items-center justify-center rounded-lg px-3 text-[15px] font-semibold transition ${ligado ? ativo : inativo}`}
          >
            {op.label}
            {'detalhe' in op ? <span className="text-xs font-medium opacity-80">{op.detalhe}</span> : null}
          </button>
        );
      })}
    </div>
  );
}