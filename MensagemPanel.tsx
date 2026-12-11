'use client';

/**
 * Painel "Gerar mensagem": a IA escreve uma mensagem curta de WhatsApp para o
 * cliente; dá para trocar a versão, editar, copiar ou abrir direto no wa.me.
 */

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, MessageCircle, RefreshCw, X } from 'lucide-react';
import EsqueletoIa from '@/components/EsqueletoIa';
import type { Orcamento } from '@/lib/types';
import { copiarTexto } from '@/lib/followup';
import {
  ESTILOS_MENSAGEM,
  estiloSugerido,
  assinarMensagem,
  gerarMensagens,
  linkWhatsApp,
  primeiroNome,
  type EstiloMensagem,
  type TextosMensagem,
} from '@/lib/mensagem';

interface MensagemPanelProps {
  orcamento: Orcamento;
  nomeEmpresa: string;
  /** Quem assina a mensagem (Configurações). Vazio = sem assinatura. */
  assinatura?: string;
  /** Orçamento de exemplo: não abre o WhatsApp de verdade. */
  simular?: boolean;
  horasParado: number;
  /** Ramo do negócio (lib/ramos.ts), para mensagens com as palavras do trabalho. */
  ramo?: string | null;
  onCopiado: (ok: boolean) => void;
  onWhatsAppAberto: (mensagem: string) => void;
  onFechar: () => void;
}

export default function MensagemPanel({
  orcamento,
  nomeEmpresa,
  assinatura = '',
  simular = false,
  horasParado,
  ramo = null,
  onCopiado,
  onWhatsAppAberto,
  onFechar,
}: MensagemPanelProps) {
  // Dados de entrada fixados na abertura: mudar a etapa não regera a mensagem.
  const entrada = useRef({ orcamento, nomeEmpresa, horasParado, assinatura, ramo });
  const [tentativa, setTentativa] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [textos, setTextos] = useState<TextosMensagem | null>(null);
  const [origem, setOrigem] = useState<'ia' | 'pronta'>('ia');
  const [estilo, setEstilo] = useState<EstiloMensagem>(() => estiloSugerido(orcamento, horasParado));
  const [editado, setEditado] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    let ativo = true;
    const { orcamento: o, nomeEmpresa: empresa, horasParado: horas, assinatura: quem, ramo: r0 } = entrada.current;
    setCarregando(true);
    void gerarMensagens(o, horas, empresa, r0).then((r) => {
      if (!ativo) return;
      setTextos({
        curta_direta: assinarMensagem(r.textos.curta_direta, quem, empresa),
        quebra_objecao: assinarMensagem(r.textos.quebra_objecao, quem, empresa),
        ultima_chamada: assinarMensagem(r.textos.ultima_chamada, quem, empresa),
      });
      setOrigem(r.origem);
      setEditado(null);
      setCarregando(false);
    });
    return () => {
      ativo = false;
    };
  }, [tentativa]);

  const texto = editado ?? (textos ? textos[estilo] : '');
  const nome = primeiroNome(orcamento.cliente_nome);

  async function copiar() {
    const ok = await copiarTexto(texto);
    onCopiado(ok);
    if (ok) {
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1800);
    }
  }

  function abrirWhatsApp() {
    if (!simular) window.open(linkWhatsApp(orcamento.cliente_whatsapp, texto), '_blank', 'noopener,noreferrer');
    onWhatsAppAberto(texto);
  }

  return (
    <div className="fz-toast-in mt-4 rounded-xl border border-[#16805F]/30 bg-mint p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-base font-semibold text-heading">Mensagem para {nome}</p>
        <button
          type="button"
          onClick={onFechar}
          aria-label="Fechar mensagem"
          className="-mr-1 inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted transition hover:bg-card"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {carregando ? (
        <EsqueletoIa texto="A IA está escrevendo…" />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Tipo de mensagem">
            {ESTILOS_MENSAGEM.map((e) => (
              <button
                key={e.chave}
                type="button"
                aria-pressed={estilo === e.chave}
                onClick={() => {
                  setEstilo(e.chave);
                  setEditado(null);
                }}
                className={`min-h-11 rounded-full border px-4 text-sm font-medium transition ${
                  estilo === e.chave
                    ? 'border-btn bg-btn text-white'
                    : 'border-line bg-card text-foreground hover:border-accent'
                }`}
              >
                {e.label}
              </button>
            ))}
          </div>

          <textarea
            value={texto}
            onChange={(e) => setEditado(e.target.value)}
            rows={5}
            aria-label="Texto da mensagem"
            className="w-full resize-y rounded-xl border border-line bg-card px-3.5 py-3 text-base leading-6 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25"
          />
          <p className="mt-1.5 text-sm text-muted">
            {origem === 'ia'
              ? 'Mensagem sugerida pela inteligência artificial. Você pode editar antes de enviar.'
              : 'Mensagem pronta (a inteligência artificial não respondeu agora). Você pode editar antes de enviar.'}
          </p>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.5fr)_1fr_1fr]">
            <button
              type="button"
              onClick={abrirWhatsApp}
              disabled={!texto.trim()}
              className="inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-btn px-4 text-base font-semibold text-white transition hover:bg-btn-hover disabled:opacity-50"
            >
              <MessageCircle className="h-5 w-5" />
              Abrir no WhatsApp
            </button>
            <button
              type="button"
              onClick={() => void copiar()}
              disabled={!texto.trim()}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-card px-4 text-base font-medium text-foreground transition hover:border-accent disabled:opacity-50"
            >
              {copiado ? <Check className="h-5 w-5 text-[#16805F]" /> : <Copy className="h-5 w-5" />}
              {copiado ? 'Copiado' : 'Copiar'}
            </button>
            <button
              type="button"
              onClick={() => setTentativa((t) => t + 1)}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-card px-4 text-base font-medium text-muted transition hover:border-accent hover:text-foreground"
            >
              <RefreshCw className="h-5 w-5" />
              Gerar outra
            </button>
          </div>
        </>
      )}
    </div>
  );
}