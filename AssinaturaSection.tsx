'use client';

/**
 * Cartão "Plano e assinatura" do painel: plano atual em uma linha e, ao abrir,
 * os planos com o botão de assinar pelo Mercado Pago. Fica recolhido para não
 * competir com o trabalho do dia. A conferência do pagamento roda sempre.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { BadgeCheck, ChevronDown, CreditCard } from 'lucide-react';
import BotaoAssinar from '@/components/BotaoAssinar';
import BotaoPagarPix from '@/components/BotaoPagarPix';
import CnpjDesconto from '@/components/CnpjDesconto';
import PrecoPlano from '@/components/PrecoPlano';
import { GARANTIA_LINHA_PLANO, GARANTIA_REGRA } from '@/lib/garantia';
import SeletorPeriodo from '@/components/SeletorPeriodo';
import { planos } from '@/lib/landing/planos';
import { NOME_PLANO, type PeriodoPlano, type StatusAssinatura } from '@/lib/assinatura';
import CampoCodigoPromo from '@/components/CampoCodigoPromo';
import { formatarDataBR, textoPromoAte } from '@/lib/promo';
import { diasRestantes, DIAS_AVISO_RENOVACAO } from '@/lib/pagamento-pix';
import { isPeriodoPlano } from '@/lib/precos';

const TEXTO_STATUS: Record<string, string> = {
  pending: 'Pagamento iniciado, aguardando a confirmação do Mercado Pago.',
  authorized: 'Assinatura ativa. A cobrança segue o período combinado no Mercado Pago.',
  paused: 'Assinatura pausada. Assine novamente para voltar a usar o plano.',
  cancelled: 'Assinatura cancelada. Você está no plano Grátis.',
};

export default function AssinaturaSection({
  destaque,
  voltouDoPagamento = false,
  abrirSinal = 0,
  periodoInicial,
  onStatus,
}: {
  destaque?: string | null;
  voltouDoPagamento?: boolean;
  /** Muda de valor quando algo fora do cartão pede para abrir os planos. */
  abrirSinal?: number;
  periodoInicial?: PeriodoPlano | null;
  onStatus?: (status: StatusAssinatura | null) => void;
}) {
  const [status, setStatus] = useState<StatusAssinatura | null>(null);
  const [aberto, setAberto] = useState(false);
  const [periodo, setPeriodo] = useState<PeriodoPlano>(periodoInicial && isPeriodoPlano(periodoInicial) ? periodoInicial : 'mensal');
  const onStatusRef = useRef(onStatus);

  useEffect(() => {
    onStatusRef.current = onStatus;
  }, [onStatus]);

  const recarregarStatus = useCallback(async () => {
    try {
      const r = await fetch('/api/assinatura/status', { cache: 'no-store' });
      const s = r.ok ? ((await r.json()) as StatusAssinatura) : null;
      setStatus(s);
      onStatusRef.current?.(s);
    } catch {
      // mantém o que já está na tela
    }
  }, []);

  useEffect(() => {
    if (destaque || voltouDoPagamento || abrirSinal > 0) setAberto(true);
  }, [destaque, voltouDoPagamento, abrirSinal]);

  useEffect(() => {
    if (isPeriodoPlano(periodoInicial)) setPeriodo(periodoInicial);
  }, [periodoInicial]);

  useEffect(() => {
    let vivo = true;
    const timers: number[] = [];

    async function carregar(): Promise<StatusAssinatura | null> {
      try {
        const r = await fetch('/api/assinatura/status', { cache: 'no-store' });
        const s = r.ok ? ((await r.json()) as StatusAssinatura) : null;
        if (vivo) {
          setStatus(s);
          onStatusRef.current?.(s);
        }
        return s;
      } catch {
        return null;
      }
    }

    // Se o aviso do Mercado Pago não chegar, o servidor confere o pagamento por conta própria.
    async function confirmar(tentativa: number) {
      const s = await carregar();
      if (!vivo || !s || !s.pagamentoAtivo || !s.logado || !s.dono) return;
      if (s.assinaturaStatus === 'authorized') return;
      const querConferir = s.assinaturaStatus === 'pending' || voltouDoPagamento || s.plano === 'gratis';
      if (!querConferir) return;
      try {
        await fetch('/api/assinatura/sincronizar', { method: 'POST' });
      } catch {
        // tenta de novo abaixo
      }
      const depois = await carregar();
      if (!vivo || depois?.assinaturaStatus === 'authorized') return;
      // Logo depois de pagar, o Mercado Pago pode levar alguns segundos para aprovar.
      if (voltouDoPagamento && tentativa < 4) timers.push(window.setTimeout(() => void confirmar(tentativa + 1), 5000));
    }

    void confirmar(0);
    return () => {
      vivo = false;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [voltouDoPagamento]);

  const planoAtual = status?.plano ?? 'gratis';
  const origem = status?.origem ?? (status?.assinaturaStatus === 'authorized' ? 'pago' : 'gratis');
  const ativa = origem === 'pago' || origem === 'promo' || origem === 'pix';
  const textoCortesia = origem === 'promo' && status?.promoAte ? textoPromoAte(planoAtual, status.promoAte) : null;
  const pixAte = origem === 'pix' ? (status?.pixAte ?? null) : null;
  const diasPix = diasRestantes(pixAte);
  const avisoRenovar = Boolean(pixAte) && diasPix <= DIAS_AVISO_RENOVACAO;
  const textoPix = pixAte ? `Pago com Pix até ${formatarDataBR(pixAte)}. O Pix não renova sozinho.` : null;
  const cartaoAtivo = status?.assinaturaStatus === 'authorized' && origem === 'pago';
  const podeAssinar = !status?.logado || status.dono;

  return (
    <section
      id="planos"
      aria-labelledby="titulo-planos"
      className="rounded-2xl border border-line bg-card p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-mint text-accent">
          <CreditCard className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="titulo-planos" className="text-base font-semibold text-foreground">
            Plano e assinatura
          </h2>
          <p className="mt-0.5 text-[15px] text-muted">
            {status?.logado ? (
              <>
                Plano atual: <strong className="text-foreground">{NOME_PLANO[planoAtual]}</strong>.{' '}
                {textoPix ? (
                  <strong className="text-foreground">{textoPix}</strong>
                ) : textoCortesia ? (
                  <strong className="text-foreground">{textoCortesia}.</strong>
                ) : status.assinaturaStatus ? (
                  (TEXTO_STATUS[status.assinaturaStatus] ?? '')
                ) : (
                  ''
                )}
              </>
            ) : (
              'Escolha um plano. O pagamento é feito na página segura do Mercado Pago.'
            )}
          </p>
        </div>
      </div>

      {avisoRenovar ? (
        <div role="status" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-[15px] text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
          {diasPix <= 1 ? 'Seu plano pago com Pix vence hoje.' : `Seu plano pago com Pix vence em ${diasPix} dias.`} Renove com Pix para não voltar ao plano Grátis.
          {status?.dono && (planoAtual === 'starter' || planoAtual === 'pro' || planoAtual === 'multi_loja') ? (
            <div className="mt-2 max-w-xs">
              <BotaoPagarPix plano={planoAtual} nomePlano={NOME_PLANO[planoAtual]} periodo={periodo} texto="Renovar com Pix" onPago={() => void recarregarStatus()} />
            </div>
          ) : null}
        </div>
      ) : null}

      {status?.logado && status.dono ? (
        <CampoCodigoPromo visivel onResgatado={recarregarStatus} />
      ) : null}

      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        aria-controls="lista-planos"
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line px-4 text-[15px] font-medium text-foreground transition hover:border-accent sm:w-auto"
      >
        {aberto ? 'Ocultar planos' : 'Ver planos e valores'}
        <ChevronDown className={`h-4 w-4 transition-transform ${aberto ? 'rotate-180' : ''}`} />
      </button>

      {aberto ? (
        <div id="lista-planos" className="mt-4">
          {status?.logado && status.dono && status.pagamentoAtivo !== false ? (
            <CnpjDesconto desconto={status.desconto} onAtualizado={recarregarStatus} />
          ) : null}
          <div className="mb-4"><SeletorPeriodo valor={periodo} onChange={setPeriodo} /></div>
          <div className="grid gap-3 md:grid-cols-3">
            {planos.map((p) => {
              const atual = ativa && planoAtual === p.id;
              const comDesconto = status?.desconto?.status === 'aprovado';
              return (
                <article
                  key={p.id}
                  className={`flex flex-col rounded-2xl border bg-card p-4 ${
                    destaque === p.id || atual ? 'border-[#16805F] ring-1 ring-[#16805F]' : 'border-line'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-foreground">{p.name}</h3>
                    {atual ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-mint px-2.5 py-0.5 text-sm font-medium text-accent">
                        <BadgeCheck className="h-4 w-4" />
                        Seu plano
                      </span>
                    ) : p.highlighted ? (
                      <span className="rounded-full bg-paper px-2.5 py-0.5 text-sm text-muted">Mais escolhido</span>
                    ) : null}
                  </div>
                  <div className="mt-2">
                    <PrecoPlano
                      plano={p}
                      periodo={periodo}
                      comDesconto={comDesconto}
                      percentual={status?.desconto?.percentual ?? 20}
                    />
                  </div>
                  <p className="mt-1 text-[15px] text-muted">{p.limitLabel}</p>
                  <p className="mt-1 text-sm text-muted">{GARANTIA_LINHA_PLANO}.</p>
                  <div className="mt-4 flex-1" />
                  <BotaoAssinar
                    plano={p.id}
                    nomePlano={p.name}
                    periodo={periodo}
                    pagamentoAtivo={status ? status.pagamentoAtivo : undefined}
                    desabilitado={atual || !podeAssinar}
                    textoDesabilitado={atual ? (origem === 'pix' ? 'Plano ativo (Pix)' : 'Plano ativo') : 'Somente o dono da loja pode assinar'}
                  />
                  {status?.logado && status.pagamentoAtivo && !cartaoAtivo ? (
                    <BotaoPagarPix
                      plano={p.id}
                      nomePlano={p.name}
                      periodo={periodo}
                      texto={atual && origem === 'pix' ? 'Renovar com Pix' : periodo === 'anual' ? 'Pagar 12 meses com Pix' : 'Pagar 30 dias com Pix'}
                      desabilitado={!podeAssinar || (atual && origem !== 'pix')}
                      onPago={() => void recarregarStatus()}
                    />
                  ) : null}
                </article>
              );
            })}
          </div>
          <p className="mt-3 text-sm text-muted">
            Pagamento seguro pelo Mercado Pago, de dois jeitos. No cartão, a assinatura renova sozinha: no mensal, todo mês; no anual, uma vez por ano (pague 10, leve 12). No Pix, você paga 30 dias ou 12 meses de uma vez, o plano é liberado assim que o Mercado Pago confirma, e não há renovação automática: avisamos aqui antes de vencer. Os preços valem para novas assinaturas. Quem já assina continua com o valor e o acesso combinados. Você pode cancelar quando quiser, no aplicativo do Mercado Pago (Assinaturas). {GARANTIA_REGRA}
          </p>
        </div>
      ) : null}
    </section>
  );
}