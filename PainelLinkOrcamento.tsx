'use client';

/**
 * Painel "Link do orçamento" no cartão do dashboard:
 * itens, validade, observações, link para o cliente, Pix pago e pedido de avaliação.
 */
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, ExternalLink, Loader2, MessageCircle, Plus, Star, Trash2, X } from 'lucide-react';
import type { Orcamento } from '@/lib/types';
import type { DadosLinkOrcamento, EmpresaAtual } from '@/lib/orcamentos';
import { centavosParaValor, formatBRL, maskBRLFromDigits } from '@/lib/format';
import { copiarTexto } from '@/lib/followup';
import { linkWhatsApp, primeiroNome } from '@/lib/mensagem';
import { caminhoOrcamento, dataMaisDias, formatarDataCurta, lerItens, MAX_ITENS, totalItens } from '@/lib/link-orcamento';
import { modelosDoRamo, preencherModelo } from '@/lib/ramos';
import LembreteOrcamento, { type CamposLembrete } from '@/components/LembreteOrcamento';

type Linha = { descricao: string; quantidade: string; centavos: string };

function paraLinhas(o: Orcamento): Linha[] {
  return lerItens(o.itens).map((i) => ({
    descricao: i.descricao,
    quantidade: String(i.quantidade).replace('.', ','),
    centavos: String(Math.round(i.valor_unitario * 100)),
  }));
}

function quantidadeDe(l: Linha): number {
  const n = Number(l.quantidade.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

const inputCls =
  'w-full rounded-xl border border-line bg-card px-3 py-2.5 text-base text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25';
const botaoCls =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-card px-4 text-[15px] font-medium text-foreground transition hover:border-accent disabled:opacity-50';

export default function PainelLinkOrcamento({
  orcamento: o,
  empresa,
  disponivel,
  onSalvar,
  onPago,
  onCopiado,
  onFechar,
  onLembrete,
}: {
  orcamento: Orcamento;
  empresa: EmpresaAtual;
  /** false no modo demonstração (sem link real). */
  disponivel: boolean;
  onSalvar: (dados: DadosLinkOrcamento) => Promise<boolean>;
  onPago: (pago: boolean) => Promise<boolean>;
  onCopiado: (ok: boolean) => void;
  onFechar: () => void;
  onLembrete?: (c: CamposLembrete) => void;
}) {
  const [linhas, setLinhas] = useState<Linha[]>(() => paraLinhas(o));
  const [validade, setValidade] = useState(o.valido_ate ?? '');
  const [obs, setObs] = useState(o.observacoes ?? '');
  const [salvando, setSalvando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const nome = primeiroNome(o.cliente_nome);
  const url = disponivel && o.token && typeof window !== 'undefined' ? `${window.location.origin}${caminhoOrcamento(o.token)}` : '';
  const modelos = modelosDoRamo(empresa.ramo);
  const itensValidos = useMemo(
    () =>
      linhas
        .filter((l) => l.descricao.trim())
        .map((l) => ({ descricao: l.descricao.trim().slice(0, 200), quantidade: quantidadeDe(l), valor_unitario: centavosParaValor(l.centavos) })),
    [linhas],
  );
  const total = totalItens(itensValidos);
  const alterado =
    JSON.stringify(itensValidos) !== JSON.stringify(lerItens(o.itens)) ||
    (validade || null) !== (o.valido_ate ?? null) ||
    (obs.trim() || null) !== (o.observacoes ?? null);

  const vars = { nome, item: o.item_orcado, valor: formatBRL(o.valor), empresa: empresa.nome, link: url };
  const msgEnvio = preencherModelo(modelos.envio, vars);
  const msgCobranca = preencherModelo(modelos.cobranca, vars);
  const msgAvaliacao = empresa.googleAvaliacao ? preencherModelo(modelos.avaliacao, { ...vars, link: empresa.googleAvaliacao }) : '';
  const fechado = o.status === 'recuperado' || Boolean(o.pago_em);

  function mudarLinha(i: number, campo: keyof Linha, valor: string) {
    setLinhas((ls) => ls.map((l, n) => (n === i ? { ...l, [campo]: valor } : l)));
  }

  async function salvar(): Promise<boolean> {
    setErro(null);
    if (itensValidos.length > 0 && total <= 0) {
      setErro('Informe o valor de pelo menos um item.');
      return false;
    }
    setSalvando(true);
    const ok = await onSalvar({
      itens: itensValidos,
      valido_ate: validade || null,
      observacoes: obs.trim() || null,
      valor: itensValidos.length > 0 ? total : undefined,
    });
    setSalvando(false);
    if (!ok) setErro('Não foi possível salvar. Tente de novo.');
    return ok;
  }

  // Enviar e copiar ficam bloqueados com alterações não salvas: abrir o WhatsApp depois de esperar a rede é barrado em alguns celulares.
  async function copiarLink() {
    if (alterado) return;
    const ok = await copiarTexto(url);
    onCopiado(ok);
    if (ok) {
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1800);
    }
  }

  function enviar(texto: string) {
    window.open(linkWhatsApp(o.cliente_whatsapp, texto), '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="fz-toast-in mt-4 rounded-xl border border-[#16805F]/30 bg-mint p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-base font-semibold text-heading">Link do orçamento para {nome}</p>
        <button
          type="button"
          onClick={onFechar}
          aria-label="Fechar link do orçamento"
          className="-mr-1 inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted transition hover:bg-card"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {!disponivel ? (
        <p className="text-[15px] text-muted">O link para o cliente fica disponível quando você entra com sua conta.</p>
      ) : (
        <>
          <ul className="mb-3 flex flex-wrap gap-2 text-sm">
            <li className="rounded-full bg-card px-3 py-1 text-muted">
              {o.visualizado_em ? `Cliente abriu em ${formatarDataCurta(o.visualizado_em)}` : 'Cliente ainda não abriu'}
            </li>
            {o.aceito_em ? <li className="rounded-full bg-card px-3 py-1 font-medium text-[#16805F]">Aceito em {formatarDataCurta(o.aceito_em)}</li> : null}
            {o.pago_em ? <li className="rounded-full bg-card px-3 py-1 font-medium text-[#16805F]">Pago em {formatarDataCurta(o.pago_em)}</li> : null}
          </ul>

          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-semibold text-heading">Itens (opcional)</legend>
            {linhas.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_4.5rem_7.5rem_auto] items-center gap-1.5">
                <input
                  value={l.descricao}
                  onChange={(e) => mudarLinha(i, 'descricao', e.target.value)}
                  maxLength={200}
                  placeholder="Descrição"
                  aria-label={`Descrição do item ${i + 1}`}
                  className={inputCls}
                />
                <input
                  value={l.quantidade}
                  onChange={(e) => mudarLinha(i, 'quantidade', e.target.value.replace(/[^\d,]/g, '').slice(0, 7))}
                  inputMode="decimal"
                  aria-label={`Quantidade do item ${i + 1}`}
                  className={`${inputCls} text-center`}
                />
                <input
                  value={maskBRLFromDigits(l.centavos)}
                  onChange={(e) => mudarLinha(i, 'centavos', e.target.value.replace(/\D/g, '').slice(0, 11))}
                  inputMode="numeric"
                  placeholder="R$ 0,00"
                  aria-label={`Valor unitário do item ${i + 1}`}
                  className={`${inputCls} text-right tabular-nums`}
                />
                <button
                  type="button"
                  onClick={() => setLinhas((ls) => ls.filter((_, n) => n !== i))}
                  aria-label={`Remover item ${i + 1}`}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-card hover:text-foreground"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={linhas.length >= MAX_ITENS}
                onClick={() => setLinhas((ls) => [...ls, { descricao: '', quantidade: '1', centavos: '' }])}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[15px] font-medium text-accent hover:underline disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Adicionar item
              </button>
              {itensValidos.length > 0 ? (
                <p className="text-sm text-muted">
                  Total dos itens: <strong className="tabular-nums text-heading">{formatBRL(total)}</strong>
                </p>
              ) : null}
            </div>
            {itensValidos.length > 0 && Math.abs(total - o.valor) >= 0.01 ? (
              <p className="text-sm text-muted">Ao salvar, o valor do orçamento passa a ser o total dos itens.</p>
            ) : null}
          </fieldset>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-heading">
              Válido até
              <input type="date" value={validade} onChange={(e) => setValidade(e.target.value)} className={`${inputCls} mt-1 font-normal`} />
              <span className="mt-1 flex gap-1.5 font-normal">
                {[7, 15, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setValidade(dataMaisDias(d))}
                    className="min-h-9 rounded-full border border-line bg-card px-3 text-sm text-foreground hover:border-accent"
                  >
                    {d} dias
                  </button>
                ))}
              </span>
            </label>
            <label className="block text-sm font-semibold text-heading">
              Observações para o cliente
              <textarea
                value={obs}
                onChange={(e) => setObs(e.target.value.slice(0, 1000))}
                rows={3}
                placeholder="Ex.: material incluso, prazo de execução, forma de pagamento."
                className={`${inputCls} mt-1 resize-y font-normal`}
              />
            </label>
          </div>

          {alterado ? <p className="mt-2 text-sm font-medium text-heading">Salve as alterações para enviar o link atualizado.</p> : null}
          {erro ? <p className="mt-2 text-[15px] font-medium text-loss">{erro}</p> : null}

          {!empresa.pixConfigurado ? (
            <p className="mt-3 rounded-lg bg-card px-3 py-2 text-sm text-muted">
              Para o cliente pagar com Pix pelo link,{' '}
              <Link href="/configuracoes#recebimento" className="font-medium text-accent underline">
                cadastre sua chave Pix em Configurações
              </Link>
              .
            </p>
          ) : null}

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => enviar(msgEnvio)}
              disabled={salvando || alterado}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-btn px-4 text-base font-semibold text-white transition hover:bg-btn-hover disabled:opacity-50"
            >
              <MessageCircle className="h-5 w-5" />
              Enviar link
            </button>
            <button type="button" onClick={() => void copiarLink()} disabled={salvando || alterado} className={botaoCls}>
              {copiado ? <Check className="h-5 w-5 text-[#16805F]" /> : <Copy className="h-5 w-5" />}
              {copiado ? 'Link copiado' : 'Copiar link'}
            </button>
            {alterado ? (
              <button type="button" onClick={() => void salvar()} disabled={salvando} className={botaoCls}>
                {salvando ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}
                Salvar
              </button>
            ) : (
              <a href={url} target="_blank" rel="noopener noreferrer" className={botaoCls}>
                <ExternalLink className="h-5 w-5" />
                Ver como o cliente
              </a>
            )}
          </div>

          <div className="mt-3 border-t border-[#16805F]/20 pt-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={salvando}
                onClick={async () => {
                  setSalvando(true);
                  await onPago(!o.pago_em);
                  setSalvando(false);
                }}
                className={botaoCls}
              >
                <Check className="h-5 w-5" />
                {o.pago_em ? 'Desmarcar pagamento' : 'Marcar como pago'}
              </button>
              {o.aceito_em && !o.pago_em ? (
                <button type="button" onClick={() => enviar(msgCobranca)} className={botaoCls}>
                  <MessageCircle className="h-5 w-5" />
                  Lembrar do pagamento
                </button>
              ) : null}
              {fechado && msgAvaliacao ? (
                <button type="button" onClick={() => enviar(msgAvaliacao)} className={botaoCls}>
                  <Star className="h-5 w-5" />
                  Pedir avaliação no Google
                </button>
              ) : null}
            </div>
            {fechado && !empresa.googleAvaliacao ? (
              <p className="mt-2 text-sm text-muted">
                Quer pedir avaliações no Google?{' '}
                <Link href="/configuracoes#recebimento" className="font-medium text-accent underline">
                  Cadastre o link da sua empresa
                </Link>
                .
              </p>
            ) : null}
            <p className="mt-2 text-xs text-muted">O Pix cai direto na sua conta. Confira no app do banco e depois marque como pago aqui.</p>
          </div>
        </>
      )}
      {onLembrete ? <LembreteOrcamento orcamento={o} nomeEmpresa={empresa.nome} disponivel={disponivel} onAtualizado={onLembrete} /> : null}
    </div>
  );
}
