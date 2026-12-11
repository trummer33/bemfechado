'use client';

/**
 * Lembrete automático de um orçamento: opt-in do cliente (com data) e o liga/desliga.
 * Sem opt-in o lembrete não liga (o servidor confere de novo). Mostra quantos foram enviados,
 * quando sai o próximo e se o cliente respondeu ou pediu para parar.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BellRing, Loader2 } from 'lucide-react';
import type { Orcamento } from '@/lib/types';
import { carregarStatusLembrete, chamar, type StatusLembrete } from '@/lib/lembrete/cliente';

export type CamposLembrete = Pick<
  Orcamento,
  'lembrete_ativo' | 'lembrete_optin_em' | 'lembrete_optout_em' | 'cliente_respondeu_em' | 'lembretes_enviados'
>;

const DIAS = [3, 10];

function dataCurta(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Campo_Grande' }).format(new Date(t));
}

function proximoLembrete(o: Orcamento): string | null {
  const n = o.lembretes_enviados ?? 0;
  if (n >= 2) return null;
  const base = Date.parse(o.created_at);
  if (!Number.isFinite(base)) return null;
  const quando = Math.max(base + DIAS[n]! * 86_400_000, Date.now());
  return dataCurta(new Date(quando).toISOString());
}

export default function LembreteOrcamento({
  orcamento: o,
  nomeEmpresa,
  disponivel,
  onAtualizado,
}: {
  orcamento: Orcamento;
  nomeEmpresa: string;
  disponivel: boolean;
  onAtualizado: (c: CamposLembrete) => void;
}) {
  const [st, setSt] = useState<StatusLembrete | null>(null);
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!disponivel) return;
    let vivo = true;
    void carregarStatusLembrete().then((s) => vivo && setSt(s));
    return () => {
      vivo = false;
    };
  }, [disponivel]);

  if (!disponivel || !st || !st.liberado) return null;

  if (!st.conectado) {
    return (
      <div className="mt-4 rounded-xl border border-line p-3 text-[15px] text-muted">
        <p className="flex items-center gap-2 font-medium text-foreground">
          <BellRing className="h-4 w-4" /> Lembrete automático
        </p>
        <p className="mt-1">
          Conecte o WhatsApp oficial da empresa para enviar lembretes automáticos.{' '}
          <Link href="/configuracoes#lembrete" className="font-medium text-accent underline">
            Configurar
          </Link>
        </p>
      </div>
    );
  }

  const optin = Boolean(o.lembrete_optin_em);
  const saiu = Boolean(o.lembrete_optout_em);
  const respondeu = Boolean(o.cliente_respondeu_em);
  const aberto = !o.aceito_em && !o.pago_em && (o.status === 'aguardando' || o.status === 'followup_enviado');

  async function mudar(ativo: boolean, comOptin: boolean) {
    setErro(null);
    setIndo(true);
    const r = await chamar<CamposLembrete>('/api/lembretes/orcamento', 'POST', { id: o.id, ativo, optin: comOptin });
    setIndo(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    onAtualizado({
      lembrete_ativo: r.dados.lembrete_ativo,
      lembrete_optin_em: r.dados.lembrete_optin_em,
      lembrete_optout_em: r.dados.lembrete_optout_em,
      cliente_respondeu_em: r.dados.cliente_respondeu_em,
      lembretes_enviados: r.dados.lembretes_enviados,
    });
  }

  const proximo = o.lembrete_ativo ? proximoLembrete(o) : null;

  return (
    <div className="mt-4 rounded-xl border border-line p-3 text-[15px]">
      <p className="flex items-center gap-2 font-semibold text-foreground">
        <BellRing className="h-4 w-4 text-accent" /> Lembrete automático
      </p>

      {saiu ? (
        <p className="mt-2 font-medium text-loss">O cliente pediu para parar em {dataCurta(o.lembrete_optout_em!)}. Nenhum lembrete será enviado.</p>
      ) : respondeu ? (
        <p className="mt-2 font-medium text-amber-800 dark:text-amber-200">Cliente respondeu em {dataCurta(o.cliente_respondeu_em!)}. Os lembretes pararam.</p>
      ) : (
        <>
          <label className="mt-2 flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5 accent-[#16805F]"
              checked={optin}
              disabled={indo}
              onChange={(e) => void mudar(false, e.target.checked)}
            />
            <span>
              Cliente autorizou receber mensagens da {nomeEmpresa} sobre este orçamento
              {optin ? <span className="text-muted"> (marcado em {dataCurta(o.lembrete_optin_em!)})</span> : null}
            </span>
          </label>
          <label className={`mt-2 flex items-center gap-2 ${!optin || !aberto ? 'opacity-60' : ''}`}>
            <input
              type="checkbox"
              role="switch"
              className="h-5 w-5 accent-[#16805F]"
              checked={o.lembrete_ativo}
              disabled={indo || !optin || (!aberto && !o.lembrete_ativo)}
              onChange={(e) => void mudar(e.target.checked, true)}
            />
            <span className="font-medium">Lembrete automático {o.lembrete_ativo ? 'ligado' : 'desligado'}</span>
            {indo ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          </label>
          {!optin ? <p className="mt-1 text-sm text-muted">Marque a autorização do cliente para poder ligar.</p> : null}
          {!st.webhookOk && o.lembrete_ativo ? (
            <p className="mt-1 text-sm text-amber-800 dark:text-amber-200">Os envios começam depois do teste de envio em Configurações.</p>
          ) : null}
        </>
      )}
      <p className="mt-2 text-sm text-muted">
        Enviados: {o.lembretes_enviados ?? 0} de 2{proximo ? ` · próximo a partir de ${proximo}, entre 9h e 19h (seg. a sáb.)` : ''}.
      </p>
      {erro ? <p className="mt-1 text-sm font-medium text-loss">{erro}</p> : null}
    </div>
  );
}
