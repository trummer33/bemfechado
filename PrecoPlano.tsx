/** Exibição do preço do plano (mensal ou anual) e, se houver, do desconto de 20% com o valor cheio riscado. */

import { BadgeCheck } from 'lucide-react';
import type { Plano } from '@/lib/landing/planos';
import { formatBRL } from '@/lib/format';
import { formatBrl } from '@/lib/landing/calculos';
import { precoComDesconto } from '@/lib/precos';
import { equivalenteMensal, precoDoPeriodo, type PeriodoPlano } from '@/lib/precos';

export default function PrecoPlano({
  plano,
  periodo,
  comDesconto = false,
  percentual = 20,
  variante = 'painel',
}: {
  plano: Plano;
  periodo: PeriodoPlano;
  comDesconto?: boolean;
  percentual?: number;
  variante?: 'painel' | 'landing';
}) {
  const anual = periodo === 'anual';
  const cheio = precoDoPeriodo(plano.price, periodo);
  const final = comDesconto ? precoComDesconto(cheio) : cheio;
  // Só existe valor riscado quando há desconto (o "de" é o preço cheio do período).
  const riscado = comDesconto ? cheio : null;
  const formatar = variante === 'landing' ? formatBrl : formatBRL;
  const periodoLabel = anual ? '/ano' : '/mês';
  const tamanho = variante === 'landing' ? 'font-display text-4xl font-semibold tracking-tight tabular-nums' : 'text-2xl font-semibold tabular-nums text-foreground';
  const riscadoCls = variante === 'landing' ? 'mr-2 text-lg font-medium text-muted line-through' : 'mr-2 text-base font-normal text-muted line-through';

  return (
    <div>
      <p className={tamanho}>
        {riscado !== null ? (
          <span className={riscadoCls}>
            <span className="sr-only">De </span>
            {formatar(riscado)}
            <span className="sr-only"> por </span>
          </span>
        ) : null}
        {formatar(final)}
        <span className={variante === 'landing' ? 'ml-1 text-base font-medium text-muted' : 'ml-1 text-sm font-normal text-muted'}>
          {periodoLabel}
        </span>
      </p>
      {anual ? (
        <p className={variante === 'landing' ? 'mt-1 text-sm font-medium text-leaf' : 'mt-1 text-[15px] text-muted'}>
          Equivale a {formatar(equivalenteMensal(final))}
          /mês. Pague 10 meses, leve 12.
        </p>
      ) : null}
      {comDesconto ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-mint px-2.5 py-0.5 text-sm font-medium text-accent">
            <BadgeCheck className="h-4 w-4" aria-hidden="true" />
            Desconto Empresa verificada -{percentual}%
          </span>
        </div>
      ) : null}
    </div>
  );
}