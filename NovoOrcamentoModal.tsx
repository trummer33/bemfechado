'use client';

/**
 * Novo orçamento rápido: obrigatórios só Nome, WhatsApp e O que orçou. O valor é opcional.
 * Entra como "Esperando resposta" e sem motivo anotado.
 * No celular abre como uma folha na parte de baixo da tela.
 * Atalhos: "Colar conversa" (texto do WhatsApp) e "Foto do orçamento" (câmera ou galeria).
 * A IA lê e preenche o formulário; a pessoa confere antes de salvar. A foto não é guardada.
 */

import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Camera, ClipboardPaste, ImageIcon, Keyboard, Loader2, Sparkles, X } from 'lucide-react';
import EsqueletoIa from '@/components/EsqueletoIa';
import { ErroImagem, reduzirImagem } from '@/lib/imagem';
import type { NovoOrcamentoInput } from '@/lib/types';
import {
  centavosParaValor,
  isWhatsAppValido,
  maskBRLFromDigits,
  maskWhatsApp,
  onlyDigits,
} from '@/lib/format';

interface NovoOrcamentoModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (data: NovoOrcamentoInput) => void;
}

interface FormState {
  cliente: string;
  whatsapp: string;
  item: string;
  valorDigits: string;
}

const FORM_VAZIO: FormState = { cliente: '', whatsapp: '', item: '', valorDigits: '' };

type Modo = 'digitar' | 'colar' | 'foto';

const MODOS: { id: Modo; label: string; icone: typeof Keyboard }[] = [
  { id: 'digitar', label: 'Digitar', icone: Keyboard },
  { id: 'colar', label: 'Colar conversa', icone: ClipboardPaste },
  { id: 'foto', label: 'Foto', icone: Camera },
];

interface DadosLidos {
  cliente_nome: string | null;
  cliente_whatsapp: string | null;
  item_orcado: string | null;
  valor: number | null;
  data: string | null;
}

interface Revisao {
  faltando: string[];
  data: string | null;
  fonte: 'ia' | 'local';
}

const NAO_LI = 'Não consegui ler, preencha manualmente.';

function dataBR(iso: string): string {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

type Erros = Partial<Record<keyof FormState, string>>;

function validar(f: FormState): Erros {
  const e: Erros = {};
  if (f.cliente.trim().length < 2) e.cliente = 'Informe o nome do cliente.';
  if (!isWhatsAppValido(f.whatsapp)) e.whatsapp = 'Informe o DDD e o número. Exemplo: (67) 99999-9999';
  if (f.item.trim().length < 2) e.item = 'Informe o que foi orçado.';
  return e;
}

export default function NovoOrcamentoModal({ open, onClose, onCreate }: NovoOrcamentoModalProps) {
  const titleId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState<FormState>(FORM_VAZIO);
  const [erros, setErros] = useState<Erros>({});
  const [tentou, setTentou] = useState(false);
  const [modo, setModo] = useState<Modo>('digitar');
  const [conversa, setConversa] = useState('');
  const [foto, setFoto] = useState<string | null>(null);
  const [lendo, setLendo] = useState(false);
  const [erroLeitura, setErroLeitura] = useState<string | null>(null);
  const [revisao, setRevisao] = useState<Revisao | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galeriaRef = useRef<HTMLInputElement>(null);
  const pedidoRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    setForm(FORM_VAZIO);
    setErros({});
    setTentou(false);
    setModo('digitar');
    setConversa('');
    setFoto(null);
    setLendo(false);
    setErroLeitura(null);
    setRevisao(null);
    const t = window.setTimeout(() => nameRef.current?.focus(), 30);
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(t);
      document.body.style.overflow = overflowAnterior;
      pedidoRef.current?.abort();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  function atualizar<K extends keyof FormState>(campo: K, valor: FormState[K]) {
    setForm((atual) => {
      const novo = { ...atual, [campo]: valor };
      if (tentou) setErros(validar(novo));
      return novo;
    });
  }

  function trocarModo(m: Modo) {
    setModo(m);
    setErroLeitura(null);
    if (m === 'digitar') window.setTimeout(() => nameRef.current?.focus(), 30);
  }

  async function escolherFoto(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    setErroLeitura(null);
    try {
      setFoto(await reduzirImagem(arquivo));
    } catch (err) {
      setFoto(null);
      setErroLeitura(err instanceof ErroImagem ? err.message : 'Não consegui abrir essa imagem. Tente outra.');
    }
  }

  async function ler() {
    const corpo = modo === 'foto' ? (foto ? { imagem: foto } : null) : conversa.trim() ? { texto: conversa } : null;
    if (!corpo) {
      setErroLeitura(modo === 'foto' ? 'Tire ou escolha uma foto do orçamento.' : 'Cole a conversa do WhatsApp no campo acima.');
      return;
    }
    pedidoRef.current?.abort();
    const controller = new AbortController();
    pedidoRef.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 60_000);
    setLendo(true);
    setErroLeitura(null);
    try {
      const res = await fetch('/api/ia/extrair-orcamento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => null)) as { dados?: DadosLidos; fonte?: 'ia' | 'local'; erro?: string } | null;
      if (!res.ok || !json?.dados) {
        setErroLeitura(res.status === 401 ? 'Sua sessão terminou. Entre novamente.' : json?.erro || NAO_LI);
        return;
      }
      const d = json.dados;
      const novo: FormState = {
        cliente: d.cliente_nome ?? form.cliente,
        whatsapp: d.cliente_whatsapp ?? form.whatsapp,
        item: d.item_orcado ?? form.item,
        valorDigits: d.valor !== null && d.valor > 0 ? String(Math.round(d.valor * 100)) : form.valorDigits,
      };
      const faltando = [
        !novo.cliente.trim() ? 'nome do cliente' : null,
        !novo.whatsapp ? 'WhatsApp' : null,
        !novo.item.trim() ? 'o que foi orçado' : null,
        !novo.valorDigits ? 'valor' : null,
      ].filter((v): v is string => v !== null);
      setForm(novo);
      setErros(tentou ? validar(novo) : {});
      setRevisao({ faltando, data: d.data, fonte: json.fonte === 'local' ? 'local' : 'ia' });
      setFoto(null);
      setModo('digitar');
      window.setTimeout(() => panelRef.current?.scrollTo({ top: 0, behavior: 'smooth' }), 30);
    } catch {
      if (pedidoRef.current === controller) setErroLeitura(NAO_LI);
    } finally {
      window.clearTimeout(timer);
      if (pedidoRef.current === controller) {
        pedidoRef.current = null;
        setLendo(false);
      }
    }
  }

  function salvar(e: FormEvent) {
    e.preventDefault();
    setTentou(true);
    const proximos = validar(form);
    setErros(proximos);
    if (Object.keys(proximos).length > 0) {
      panelRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    onCreate({
      cliente_nome: form.cliente.trim(),
      cliente_whatsapp: onlyDigits(form.whatsapp),
      item_orcado: form.item.trim(),
      valor: centavosParaValor(form.valorDigits),
      objecao: null,
    });
    onClose();
  }

  // 16px no campo evita o zoom automático do iPhone ao tocar.
  const inputCls = (erro?: string) =>
    `h-12 w-full rounded-xl border bg-card px-3.5 text-base text-foreground outline-none transition placeholder:text-slate-400 focus:ring-2 ${
      erro ? 'border-rose-500 focus:ring-rose-500/25' : 'border-line focus:border-accent focus:ring-accent/25'
    }`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <button
        type="button"
        className="absolute inset-0 bg-forest-deep/60 backdrop-blur-[2px]"
        aria-label="Fechar"
        onClick={onClose}
      />
      <form
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        noValidate
        onSubmit={salvar}
        className="fz-toast-in relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-line bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-2xl sm:p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="font-display text-xl font-semibold text-heading">
              Novo orçamento
            </h2>
            <p className="mt-1 text-[15px] text-muted">
              Digite, cole a conversa do WhatsApp ou tire uma foto do orçamento. Você confere antes de salvar.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="-mr-2 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-paper"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div role="group" aria-label="Como preencher" className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-track p-1">
          {MODOS.map((m) => {
            const ativo = modo === m.id;
            const Icone = m.icone;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={ativo}
                onClick={() => trocarModo(m.id)}
                disabled={lendo}
                className={`inline-flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[13px] font-semibold leading-tight transition min-[400px]:flex-row min-[400px]:gap-1.5 min-[400px]:text-sm ${
                  ativo ? 'bg-card text-heading shadow-sm' : 'text-muted hover:text-foreground'
                }`}
              >
                <Icone className="h-4 w-4 shrink-0" aria-hidden="true" />
                {m.label}
              </button>
            );
          })}
        </div>

        {modo === 'colar' ? (
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-[15px] font-medium text-foreground">Conversa do WhatsApp</span>
              <textarea
                value={conversa}
                onChange={(e) => setConversa(e.target.value.slice(0, 8000))}
                rows={7}
                placeholder={'Exemplo:\n[02/12 14:31] Maria Souza: Quanto fica o jogo de pneus aro 15?\n[02/12 14:40] Loja: Fica R$ 1.480 com instalação.'}
                className="w-full resize-y rounded-xl border border-line bg-card px-3.5 py-3 text-base leading-6 text-foreground outline-none transition placeholder:text-slate-400 focus:border-accent focus:ring-2 focus:ring-accent/25"
              />
            </label>
            <p className="text-sm leading-snug text-muted">
              No WhatsApp, toque e segure as mensagens do orçamento, copie e cole aqui. A conversa é usada só para preencher e não fica salva.
            </p>
          </div>
        ) : null}

        {modo === 'foto' ? (
          <div className="space-y-3">
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={(e) => void escolherFoto(e)} />
            <input ref={galeriaRef} type="file" accept="image/jpeg,image/png,image/webp,image/*" className="sr-only" tabIndex={-1} onChange={(e) => void escolherFoto(e)} />
            {foto ? (
              <div className="relative overflow-hidden rounded-xl border border-line bg-paper">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={foto} alt="Foto do orçamento escolhida" className="max-h-64 w-full object-contain" />
                <button
                  type="button"
                  onClick={() => setFoto(null)}
                  aria-label="Remover foto"
                  className="absolute right-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-full bg-card/95 text-foreground shadow"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => cameraRef.current?.click()}
                  className="inline-flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-accent bg-mint px-3 text-[15px] font-semibold text-accent"
                >
                  <Camera className="h-6 w-6" />
                  Tirar foto
                </button>
                <button
                  type="button"
                  onClick={() => galeriaRef.current?.click()}
                  className="inline-flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line bg-card px-3 text-[15px] font-semibold text-foreground hover:border-accent"
                >
                  <ImageIcon className="h-6 w-6" />
                  Escolher imagem
                </button>
              </div>
            )}
            <p className="text-sm leading-snug text-muted">
              Vale foto do orçamento em papel ou print da conversa. A foto é usada só para ler os dados e não fica salva.
            </p>
          </div>
        ) : null}

        {modo !== 'digitar' && lendo ? (
          <div className="mt-3 rounded-xl border border-line bg-paper p-3">
            <EsqueletoIa texto="A IA está escrevendo…" />
          </div>
        ) : null}

        {modo !== 'digitar' ? (
          <>
            {erroLeitura ? (
              <div role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[15px] text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-100">
                <p>{erroLeitura}</p>
                <button
                  type="button"
                  onClick={() => trocarModo('digitar')}
                  className="mt-2 inline-flex min-h-11 items-center rounded-lg border border-rose-300 bg-card px-4 text-[15px] font-medium text-foreground dark:border-rose-700"
                >
                  Preencher manualmente
                </button>
              </div>
            ) : null}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-h-12 rounded-xl border border-line px-5 text-base font-medium text-muted transition hover:border-accent hover:text-foreground"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void ler()}
                disabled={lendo || (modo === 'foto' ? !foto : !conversa.trim())}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-btn px-6 text-base font-semibold text-white transition hover:bg-btn-hover disabled:opacity-50"
              >
                {lendo ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
                {lendo ? 'A IA está escrevendo…' : modo === 'foto' ? 'Ler foto e preencher' : 'Ler conversa e preencher'}
              </button>
            </div>
          </>
        ) : null}

        {modo === 'digitar' && revisao ? (
          <div role="status" className="mb-4 rounded-xl border border-[#16805F]/30 bg-mint p-3 text-[15px] text-foreground">
            <p className="flex items-center gap-2 font-semibold text-heading">
              <Sparkles className="h-4 w-4 shrink-0 text-accent" />
              Confira os dados antes de salvar
            </p>
            <p className="mt-1 text-sm leading-snug text-muted">
              {revisao.fonte === 'ia' ? 'Preenchemos com o que a inteligência artificial encontrou.' : 'Preenchemos com o que encontramos na conversa.'}
              {revisao.faltando.length > 0 ? ` Não encontramos: ${revisao.faltando.join(', ')}.` : ''}
              {revisao.data ? ` Data do orçamento: ${dataBR(revisao.data)}.` : ''}
            </p>
          </div>
        ) : null}

        <div className={modo === 'digitar' ? 'space-y-4' : 'hidden'}>
          <Campo label="Nome do cliente" erro={tentou ? erros.cliente : undefined}>
            <input
              ref={nameRef}
              value={form.cliente}
              onChange={(e) => atualizar('cliente', e.target.value)}
              placeholder="Exemplo: Maria Souza"
              autoComplete="off"
              aria-invalid={Boolean(tentou && erros.cliente)}
              className={inputCls(tentou ? erros.cliente : undefined)}
            />
          </Campo>
          <Campo label="WhatsApp" erro={tentou ? erros.whatsapp : undefined}>
            <input
              value={maskWhatsApp(form.whatsapp)}
              onChange={(e) => atualizar('whatsapp', onlyDigits(e.target.value).slice(0, 11))}
              placeholder="(67) 99999-9999"
              inputMode="tel"
              autoComplete="off"
              aria-invalid={Boolean(tentou && erros.whatsapp)}
              className={inputCls(tentou ? erros.whatsapp : undefined)}
            />
          </Campo>
          <Campo label="O que foi orçado" erro={tentou ? erros.item : undefined}>
            <input
              value={form.item}
              onChange={(e) => atualizar('item', e.target.value)}
              placeholder="Exemplo: Jogo de pneus aro 15"
              autoComplete="off"
              aria-invalid={Boolean(tentou && erros.item)}
              className={inputCls(tentou ? erros.item : undefined)}
            />
          </Campo>
          <Campo label="Valor (opcional)" erro={tentou ? erros.valorDigits : undefined}>
            <input
              value={maskBRLFromDigits(form.valorDigits)}
              onChange={(e) => atualizar('valorDigits', onlyDigits(e.target.value).slice(0, 11))}
              placeholder="R$ 0,00"
              inputMode="numeric"
              autoComplete="off"
              aria-invalid={Boolean(tentou && erros.valorDigits)}
              className={inputCls(tentou ? erros.valorDigits : undefined)}
            />
          </Campo>
        </div>

        <div className={modo === 'digitar' ? 'mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end' : 'hidden'}>
          <button
            type="button"
            onClick={onClose}
            className="min-h-12 rounded-xl border border-line px-5 text-base font-medium text-muted transition hover:border-accent hover:text-foreground"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="min-h-12 rounded-xl bg-btn px-6 text-base font-semibold text-white transition hover:bg-btn-hover"
          >
            Salvar orçamento
          </button>
        </div>
      </form>
    </div>
  );
}

function Campo({ label, erro, children }: { label: string; erro?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[15px] font-medium text-foreground">{label}</span>
      {children}
      {erro ? <span className="mt-1.5 block text-sm text-rose-700 dark:text-rose-300">{erro}</span> : null}
    </label>
  );
}