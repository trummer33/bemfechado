'use client';

/**
 * Campo "Tenho um código" — o dono da loja, já logado, cola o código de cortesia.
 * A validação e o resgate acontecem no servidor; aqui só enviamos o texto.
 */
import { useState } from 'react';
import type { FormEvent } from 'react';

export default function CampoCodigoPromo({
  visivel,
  onResgatado,
}: {
  visivel: boolean;
  onResgatado: () => void | Promise<void>;
}) {
  const [codigo, setCodigo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  if (!visivel) return null;

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setErro(null);
    setOk(null);
    setEnviando(true);
    try {
      const r = await fetch('/api/assinatura/codigo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo }),
      });
      const corpo = (await r.json().catch(() => null)) as { erro?: string; ok?: boolean; validoAte?: string } | null;
      if (!r.ok || !corpo?.ok) {
        setErro(corpo?.erro ?? 'Não foi possível usar o código. Tente de novo em instantes.');
        return;
      }
      setOk('Código aplicado. Seu plano promocional já está ativo.');
      setCodigo('');
      await onResgatado();
    } catch {
      setErro('Não foi possível usar o código. Confira a conexão e tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={(e) => void enviar(e)} className="mt-3 rounded-xl border border-line bg-paper px-3 py-3 sm:px-4">
      <label htmlFor="codigo-promocional" className="block text-[15px] font-medium text-foreground">
        Tenho um código
      </label>
      <p className="mt-0.5 text-sm text-muted">Se você recebeu um código de cortesia, cole aqui. Não é preciso pagar pelo Mercado Pago.</p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          id="codigo-promocional"
          name="codigo"
          type="text"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={32}
          value={codigo}
          onChange={(e) => {
            setCodigo(e.target.value);
            setErro(null);
            setOk(null);
          }}
          placeholder="Digite seu código aqui"
          className="min-h-11 w-full rounded-xl border border-line bg-card px-3 text-[15px] text-foreground outline-none ring-accent placeholder:text-muted focus:border-accent focus:ring-1 sm:max-w-xs"
        />
        <button
          type="submit"
          disabled={enviando || codigo.trim().length < 5}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-4 text-[15px] font-medium text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {enviando ? 'Aplicando…' : 'Usar código'}
        </button>
      </div>
      {erro ? (
        <p role="alert" className="mt-2 text-[15px] text-[#B42318]">
          {erro}
        </p>
      ) : null}
      {ok ? (
        <p role="status" className="mt-2 text-[15px] text-accent">
          {ok}
        </p>
      ) : null}
    </form>
  );
}
