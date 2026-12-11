'use client';

/**
 * Moldura das telas logadas (Painel e Configurações).
 * - Computador (1024px ou mais): barra lateral fixa com Painel, Orçamentos, Configurações e Ajuda.
 * - Celular e tablet: cabeçalho verde com o plano, o tema e o menu da conta.
 */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  CreditCard,
  HelpCircle,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Settings,
} from 'lucide-react';
import BotaoTema from '@/components/BotaoTema';
import SeletorTema from '@/components/SeletorTema';
import LogoBemFechado from '@/components/LogoBemFechado';
import AjudaPainel from '@/components/AjudaPainel';
import { supabaseConfigurado } from '@/lib/supabase/env';
import { sairDaConta } from '@/lib/configuracoes';
import { NOME_PLANO, type StatusAssinatura } from '@/lib/assinatura';
import { textoPixAte, textoPromoAte } from '@/lib/promo';

export type SecaoApp = 'painel' | 'configuracoes';

function usePlanoRotulo(): string | null {
  const [rotulo, setRotulo] = useState<string | null>(supabaseConfigurado ? null : 'Demonstração');
  useEffect(() => {
    if (!supabaseConfigurado) return;
    let vivo = true;
    void fetch('/api/assinatura/status', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<StatusAssinatura>) : null))
      .then((s) => {
        if (vivo && s?.logado) {
          setRotulo(
            s.origem === 'pix' && s.pixAte && s.plano
              ? textoPixAte(s.plano, s.pixAte)
              : s.origem === 'promo' && s.promoAte && s.plano
                ? textoPromoAte(s.plano, s.promoAte)
                : `Plano ${NOME_PLANO[s.plano ?? 'gratis']}`,
          );
        }
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);
  return rotulo;
}


function MarcaPainel({ logoUrl, className = 'size-9' }: { logoUrl?: string | null; className?: string }) {
  if (logoUrl) {
    return (
      <span className={`overflow-hidden rounded-lg bg-white/10 ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt="" className="h-full w-full object-cover" />
      </span>
    );
  }
  return (
    <span className="rounded-lg bg-white/10 p-0.5">
      <LogoBemFechado className={className} />
    </span>
  );
}

export default function AppShell({
  secao,
  nomeEmpresa,
  logoUrl,
  onGuia,
  ajudaSinal = 0,
  children,
}: {
  secao: SecaoApp;
  nomeEmpresa: string;
  /** Foto da empresa (Configurações). Sem ela, fica o logo do Bem Fechado. */
  logoUrl?: string | null;
  /** Reabre o guia passo a passo (só no Painel). Sem isso, o guia abre no Painel. */
  onGuia?: () => void;
  /** Muda de valor para abrir a Ajuda de fora (ex.: cartão de ajuda do painel). */
  ajudaSinal?: number;
  children: ReactNode;
}) {
  const router = useRouter();
  const planoRotulo = usePlanoRotulo();
  const [ajudaAberta, setAjudaAberta] = useState(false);

  useEffect(() => {
    if (ajudaSinal > 0) setAjudaAberta(true);
  }, [ajudaSinal]);

  async function sair() {
    await sairDaConta();
    router.replace('/login');
    router.refresh();
  }

  function abrirGuia() {
    setAjudaAberta(false);
    if (onGuia) onGuia();
    else router.push('/dashboard?guia=1');
  }

  const inicial = (nomeEmpresa.trim().charAt(0) || 'F').toUpperCase();
  const itemLateral = (ativo: boolean) =>
    `flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-[15px] font-medium transition ${
      ativo ? 'bg-white/15 text-white' : 'text-white/80 hover:bg-white/10 hover:text-white'
    }`;

  return (
    <div className="tema-app min-h-screen bg-paper text-foreground lg:pl-60">
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>

      {/* Barra lateral (computador) */}
      <aside
        aria-label="Navegação principal"
        className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-[#0E5A43] text-white lg:flex dark:border-r dark:border-white/10 dark:bg-[#082a21]"
      >
        <div className="flex h-16 items-center gap-3 px-4">
          <MarcaPainel logoUrl={logoUrl} />
          <div className="min-w-0 leading-tight">
            <p className="font-display text-base font-semibold tracking-tight">Bem Fechado</p>
            {nomeEmpresa ? <p className="truncate text-[13px] text-white/75">{nomeEmpresa}</p> : null}
          </div>
        </div>

        <nav className="mt-2 flex flex-col gap-1 px-3">
          <Link href="/dashboard" aria-current={secao === 'painel' ? 'page' : undefined} className={itemLateral(secao === 'painel')}>
            <LayoutDashboard className="h-5 w-5" />
            Painel
          </Link>
          <Link href="/dashboard#orcamentos" className={itemLateral(false)}>
            <ListChecks className="h-5 w-5" />
            Orçamentos
          </Link>
          <Link
            href="/configuracoes"
            aria-current={secao === 'configuracoes' ? 'page' : undefined}
            className={itemLateral(secao === 'configuracoes')}
          >
            <Settings className="h-5 w-5" />
            Configurações
          </Link>
          <button type="button" onClick={() => setAjudaAberta(true)} className={itemLateral(false)}>
            <HelpCircle className="h-5 w-5" />
            Ajuda
          </button>
        </nav>

        <div className="mt-auto space-y-3 border-t border-white/10 p-3">
          {planoRotulo ? (
            <Link
              href="/configuracoes#plano"
              className="flex min-h-11 items-center gap-2 rounded-lg bg-white/10 px-3 text-sm font-medium text-white hover:bg-white/15"
            >
              <CreditCard className="h-4 w-4" />
              {planoRotulo}
            </Link>
          ) : null}
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-white/75">Tema</span>
            <BotaoTema className="text-white hover:bg-white/10" />
          </div>
          {supabaseConfigurado ? (
            <button
              type="button"
              onClick={() => void sair()}
              className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-[15px] text-white/80 transition hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-5 w-5" />
              Sair da conta
            </button>
          ) : (
            <p className="px-1 text-[13px] leading-snug text-white/70">Demonstração: os dados ficam só neste aparelho.</p>
          )}
        </div>
      </aside>

      {/* Cabeçalho (celular e tablet) */}
      <header className="sticky top-0 z-30 bg-[#0E5A43] text-white shadow-sm lg:hidden">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-4 sm:px-6">
          <Link href="/dashboard" className="flex min-h-11 min-w-0 items-center gap-3">
            <MarcaPainel logoUrl={logoUrl} />
            <span className="min-w-0 leading-tight">
              <span className="block font-display text-base font-semibold tracking-tight">Bem Fechado</span>
              {nomeEmpresa ? <span className="block truncate text-[13px] text-white/75">{nomeEmpresa}</span> : null}
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-1">
            {planoRotulo ? (
              <Link
                href="/configuracoes#plano"
                aria-label={`${planoRotulo}. Abrir plano e assinatura`}
                className="inline-flex h-11 items-center"
              >
                <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[13px] font-medium text-white">
                  {planoRotulo}
                </span>
              </Link>
            ) : null}
            <BotaoTema className="text-white hover:bg-white/10" />
            <MenuConta
              inicial={inicial}
              empresa={nomeEmpresa}
              logoUrl={logoUrl}
              onAjuda={() => setAjudaAberta(true)}
              onGuia={abrirGuia}
              onSair={() => void sair()}
            />
          </div>
        </div>
      </header>

      <div id="conteudo">{children}</div>

      <AjudaPainel aberto={ajudaAberta} onFechar={() => setAjudaAberta(false)} onGuia={abrirGuia} />
    </div>
  );
}

function MenuConta({
  inicial,
  empresa,
  logoUrl,
  onAjuda,
  onGuia,
  onSair,
}: {
  inicial: string;
  empresa: string;
  logoUrl?: string | null;
  onAjuda: () => void;
  onGuia: () => void;
  onSair: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    function fora(e: PointerEvent) {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false);
    }
    function tecla(e: KeyboardEvent) {
      if (e.key === 'Escape') setAberto(false);
    }
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('keydown', tecla);
    };
  }, [aberto]);

  const itemCls = 'flex min-h-12 w-full items-center gap-3 px-4 text-left text-base hover:bg-paper';
  const fechar = () => setAberto(false);

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-label="Menu da conta"
        aria-haspopup="menu"
        aria-expanded={aberto}
        className="inline-flex h-11 w-11 items-center justify-center"
      >
        <span className="inline-flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-[#178246] text-base font-semibold text-white ring-1 ring-white/30">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            inicial
          )}
        </span>
      </button>
      {aberto ? (
        <div
          role="menu"
          className="fz-toast-in absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-line bg-card py-1 text-foreground shadow-xl"
        >
          <div className="border-b border-line px-4 py-3">
            <p className="text-sm text-muted">Empresa</p>
            <p className="truncate text-base font-semibold">{empresa || 'Bem Fechado'}</p>
          </div>
          <Link href="/configuracoes" role="menuitem" onClick={fechar} className={itemCls}>
            <Settings className="h-5 w-5 text-muted" />
            Configurações
          </Link>
          <Link href="/configuracoes#plano" role="menuitem" onClick={fechar} className={itemCls}>
            <CreditCard className="h-5 w-5 text-muted" />
            Plano e assinatura
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              fechar();
              onAjuda();
            }}
            className={itemCls}
          >
            <HelpCircle className="h-5 w-5 text-muted" />
            Ajuda e suporte
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              fechar();
              onGuia();
            }}
            className={itemCls}
          >
            <ListChecks className="h-5 w-5 text-muted" />
            Ver guia novamente
          </button>
          <div className="border-y border-line px-4 py-3">
            <p className="mb-2 text-sm font-medium text-foreground">Aparência</p>
            <SeletorTema />
          </div>
          {supabaseConfigurado ? (
            <button type="button" role="menuitem" onClick={onSair} className={itemCls}>
              <LogOut className="h-5 w-5 text-muted" />
              Sair da conta
            </button>
          ) : (
            <p className="px-4 py-3 text-sm text-muted">Modo demonstração: os dados ficam somente neste aparelho.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
