'use client';

/**
 * Pedido do desconto "Empresa verificada" (20%) dentro do cartão de assinatura.
 * Mostra o campo de CNPJ, ou a situação do pedido (em análise, aprovado, negado).
 * O desconto e o valor final são decididos no servidor; aqui só se exibe o resultado.
 */

import { useState, type FormEvent } from 'react';
import { BadgeCheck, Building2, Clock, Loader2 } from 'lucide-react';
import { cnpjValido, formatarCnpj, somenteDigitos } from '@/lib/cnpj';
import type { DescontoStatus } from '@/lib/assinatura';

export default function CnpjDesconto({
  desconto,
  onAtualizado,
}: {
  desconto: DescontoStatus | null | undefined;
  onAtualizado: () => void | Promise<void>;
}) {
  const [cnpj, setCnpj] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    const digitos = somenteDigitos(cnpj);
    if (!cnpjValido(digitos)) {
      setErro('CNPJ inválido. Confira os 14 números.');
      return;
    }
    setEnviando(true);
    try {
      const r = await fetch('/api/assinatura/cnpj', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cnpj: digitos }),
      });
      const corpo = (await r.json().catch(() => ({}))) as { erro?: string };
      if (!r.ok) {
        setErro(corpo.erro ?? 'Não foi possível verificar o CNPJ. Tente novamente.');
        return;
      }
      await onAtualizado();
    } catch {
      setErro('Sem conexão. Tente novamente.');
    } finally {
      setEnviando(false);
    }
  }

  if (desconto?.status === 'aprovado') {
    return (
      <div className="mb-4 rounded-2xl border border-[#16805F] bg-mint p-4">
        <p className="inline-flex items-center gap-2 text-[15px] font-semibold text-accent">
          <BadgeCheck className="h-5 w-5" aria-hidden="true" />
          Desconto Empresa verificada -{desconto.percentual}%
        </p>
        <p className="mt-1 text-[15px] text-foreground">
          {desconto.razaoSocial ? `${desconto.razaoSocial} (${desconto.cnpj}). ` : `${desconto.cnpj}. `}
          O desconto vale para novas assinaturas. Quem já assina continua com o valor atual.
        </p>
      </div>
    );
  }

  if (desconto?.status === 'pendente') {
    return (
      <div className="mb-4 rounded-2xl border border-line bg-paper p-4">
        <p className="inline-flex items-center gap-2 text-[15px] font-semibold text-foreground">
          <Clock className="h-5 w-5 text-muted" aria-hidden="true" />
          Em análise
        </p>
        <p className="mt-1 text-[15px] text-muted">
          Recebemos o CNPJ {desconto.cnpj}. Vamos conferir e liberar o desconto de {desconto.percentual}% assim que
          possível. Depois de liberado, recarregue a página.
        </p>
      </div>
    );
  }

  if (desconto?.status === 'negado') {
    return (
      <div className="mb-4 rounded-2xl border border-line bg-paper p-4">
        <p className="text-[15px] font-semibold text-foreground">Desconto não liberado</p>
        <p className="mt-1 text-[15px] text-muted">
          Não foi possível liberar o desconto para o CNPJ {desconto.cnpj}. Se acha que houve engano, fale com o
          suporte do Bem Fechado.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} className="mb-4 rounded-2xl border border-line bg-paper p-4" noValidate>
      <p className="inline-flex items-center gap-2 text-[15px] font-semibold text-foreground">
        <Building2 className="h-5 w-5 text-accent" aria-hidden="true" />
        Sua empresa é de grande porte?
      </p>
      <p className="mt-1 text-[15px] text-muted">
        Informe o CNPJ e ganhe 20% de desconto nas novas assinaturas. Conferimos na Receita Federal.
      </p>
      <label htmlFor="cnpj-desconto" className="mt-3 block text-sm font-medium text-foreground">
        CNPJ (opcional)
      </label>
      <div className="mt-1 flex flex-col gap-2 sm:flex-row">
        <input
          id="cnpj-desconto"
          inputMode="numeric"
          autoComplete="off"
          placeholder="00.000.000/0000-00"
          value={cnpj}
          onChange={(ev) => setCnpj(formatarCnpj(ev.target.value))}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? 'cnpj-erro' : undefined}
          className="min-h-12 w-full rounded-xl border border-line bg-card px-3 text-base text-foreground placeholder:text-muted focus:border-accent focus:outline-none sm:max-w-xs"
        />
        <button
          type="submit"
          disabled={enviando}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-btn bg-btn px-4 text-[15px] font-semibold text-white transition hover:bg-btn-hover disabled:opacity-60"
        >
          {enviando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          {enviando ? 'Verificando...' : 'Verificar CNPJ'}
        </button>
      </div>
      {erro ? (
        <p id="cnpj-erro" role="alert" className="mt-2 text-[15px] text-red-600 dark:text-red-400">
          {erro}
        </p>
      ) : null}
    </form>
  );
}