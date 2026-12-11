'use client';

/** Configurações > Recebimento e avaliações: chave Pix, link do Google e ramo do negócio. */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Copy, Loader2 } from 'lucide-react';
import { copiarTexto } from '@/lib/followup';
import { montarPixCopiaECola, ROTULO_TIPO_PIX, TIPOS_PIX, type TipoPix } from '@/lib/pix';
import { RAMOS, type IdRamo } from '@/lib/ramos';
import { carregarRecebimento, RECEBIMENTO_VAZIO, salvarRecebimento, validarRecebimento, type ConfigRecebimento } from '@/lib/recebimento';

const inputCls =
  'h-12 w-full rounded-xl border border-line bg-card px-3.5 text-base text-foreground outline-none transition placeholder:text-slate-400 focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:bg-paper disabled:text-muted';

const DICA_CHAVE: Record<TipoPix, string> = {
  cpf: 'Só os números do CPF.',
  cnpj: 'Só os números do CNPJ.',
  email: 'O e-mail cadastrado como chave no seu banco.',
  telefone: 'Celular com DDD, como está cadastrado no banco.',
  aleatoria: 'Copie a chave aleatória no app do banco (tem hífens).',
};

function Campo({ rotulo, ajuda, children }: { rotulo: string; ajuda?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[15px] font-medium text-foreground">{rotulo}</span>
      {children}
      {ajuda ? <span className="mt-1 block text-sm text-muted">{ajuda}</span> : null}
    </label>
  );
}

export default function CartaoRecebimento({
  empresaId,
  modo,
  podeEditar,
  nomeEmpresa,
  cidade,
  mostrar,
}: {
  empresaId: string;
  modo: 'supabase' | 'demo';
  podeEditar: boolean;
  nomeEmpresa: string;
  cidade: string;
  mostrar: (texto: string, tipo?: 'sucesso' | 'info' | 'erro') => void;
}) {
  const [c, setC] = useState<ConfigRecebimento | null>(modo === 'demo' ? RECEBIMENTO_VAZIO : null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (modo !== 'supabase') return;
    let vivo = true;
    carregarRecebimento(empresaId)
      .then((d) => vivo && setC(d))
      .catch((e: unknown) => vivo && setErro(e instanceof Error ? e.message : 'Não foi possível carregar.'));
    return () => {
      vivo = false;
    };
  }, [empresaId, modo]);

  const validacao = useMemo(() => (c ? validarRecebimento(c, nomeEmpresa, cidade) : null), [c, nomeEmpresa, cidade]);
  const codigoTeste = useMemo(() => {
    if (!validacao?.ok || !validacao.linha.pix_chave) return null;
    try {
      return montarPixCopiaECola({
        chave: validacao.linha.pix_chave,
        nome: validacao.linha.pix_nome ?? '',
        cidade: validacao.linha.pix_cidade ?? '',
        valor: 1,
      });
    } catch {
      return null;
    }
  }, [validacao]);

  function alterar<K extends keyof ConfigRecebimento>(campo: K, valor: ConfigRecebimento[K]) {
    setC((atual) => (atual ? { ...atual, [campo]: valor } : atual));
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!c || modo !== 'supabase') return;
    const v = validarRecebimento(c, nomeEmpresa, cidade);
    if (!v.ok) {
      setErro(v.erro);
      mostrar(v.erro, 'erro');
      return;
    }
    setErro(null);
    setSalvando(true);
    try {
      await salvarRecebimento(empresaId, v.linha);
      setC(v.config);
      mostrar('Pronto, dados de recebimento salvos. Os links de orçamento já mostram o Pix.');
    } catch (err) {
      const m = err instanceof Error ? err.message : 'Não foi possível salvar.';
      setErro(m);
      mostrar(m, 'erro');
    } finally {
      setSalvando(false);
    }
  }

  async function copiarTeste() {
    if (!codigoTeste) return;
    const ok = await copiarTexto(codigoTeste);
    if (ok) {
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1800);
    }
  }

  if (modo === 'demo') {
    return <p className="rounded-xl bg-paper p-3 text-[15px] text-muted">Entre com sua conta para cadastrar a chave Pix e o link de avaliação.</p>;
  }
  if (!c) {
    return erro ? (
      <p className="text-[15px] text-loss">{erro}</p>
    ) : (
      <p className="flex items-center gap-2 text-[15px] text-muted">
        <Loader2 className="h-4 w-4 animate-spin" />
        Carregando…
      </p>
    );
  }

  const desabilitado = !podeEditar || salvando;

  return (
    <form onSubmit={(e) => void salvar(e)} className="space-y-4">
      {!podeEditar ? <p className="rounded-xl bg-paper p-3 text-[15px] text-muted">Somente o dono da loja pode alterar estes dados.</p> : null}

      <Campo rotulo="Ramo do seu negócio" ajuda="Usado para sugerir mensagens com as palavras do seu trabalho.">
        <select className={inputCls} value={c.ramo} disabled={desabilitado} onChange={(e) => alterar('ramo', e.target.value as IdRamo | '')}>
          <option value="">Escolha o ramo</option>
          {RAMOS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nome}
            </option>
          ))}
        </select>
      </Campo>

      <fieldset className="space-y-3 rounded-xl border border-line p-3 sm:p-4">
        <legend className="px-1 text-[15px] font-semibold text-foreground">Pix para receber</legend>
        <p className="text-sm text-muted">O cliente paga direto na sua conta. O Bem Fechado não recebe nem guarda o dinheiro.</p>
        <div className="grid gap-3 sm:grid-cols-[11rem_1fr]">
          <Campo rotulo="Tipo de chave">
            <select className={inputCls} value={c.pixTipo} disabled={desabilitado} onChange={(e) => alterar('pixTipo', e.target.value as TipoPix | '')}>
              <option value="">Escolha</option>
              {TIPOS_PIX.map((t) => (
                <option key={t} value={t}>
                  {ROTULO_TIPO_PIX[t]}
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Chave Pix" ajuda={c.pixTipo ? DICA_CHAVE[c.pixTipo] : 'Deixe em branco para não mostrar Pix nos orçamentos.'}>
            <input
              className={inputCls}
              value={c.pixChave}
              maxLength={80}
              disabled={desabilitado}
              autoComplete="off"
              inputMode={c.pixTipo === 'email' || c.pixTipo === 'aleatoria' ? 'email' : c.pixTipo ? 'numeric' : 'text'}
              onChange={(e) => alterar('pixChave', e.target.value)}
            />
          </Campo>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Nome de quem recebe" ajuda="Até 25 letras, sem acento. Em branco, usamos o nome da empresa.">
            <input className={inputCls} value={c.pixNome} maxLength={40} disabled={desabilitado} onChange={(e) => alterar('pixNome', e.target.value)} placeholder={nomeEmpresa} />
          </Campo>
          <Campo rotulo="Cidade" ajuda="Até 15 letras. Em branco, usamos a cidade da empresa.">
            <input className={inputCls} value={c.pixCidade} maxLength={40} disabled={desabilitado} onChange={(e) => alterar('pixCidade', e.target.value)} placeholder={cidade || 'Campo Grande'} />
          </Campo>
        </div>
        {codigoTeste ? (
          <div className="rounded-xl bg-mint p-3 text-sm text-heading">
            <p>
              <strong>Teste antes de usar:</strong> copie este Pix de R$ 1,00 e cole no app do seu banco. Confira se aparece o seu nome como recebedor. Não precisa pagar.
            </p>
            <button
              type="button"
              onClick={() => void copiarTeste()}
              className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-card px-3 font-medium text-foreground hover:border-accent"
            >
              {copiado ? <Check className="h-4 w-4 text-[#16805F]" /> : <Copy className="h-4 w-4" />}
              {copiado ? 'Copiado' : 'Copiar Pix de teste'}
            </button>
          </div>
        ) : null}
      </fieldset>

      <Campo
        rotulo="Link para avaliação no Google"
        ajuda='No Perfil da Empresa no Google, toque em "Pedir avaliações" e copie o link. Ele é enviado ao cliente depois da venda fechada.'
      >
        <input
          className={inputCls}
          type="url"
          value={c.google}
          maxLength={300}
          disabled={desabilitado}
          onChange={(e) => alterar('google', e.target.value)}
          placeholder="https://g.page/r/..."
        />
      </Campo>

      {erro ? <p className="text-[15px] font-medium text-loss">{erro}</p> : null}

      {podeEditar ? (
        <button
          type="submit"
          disabled={salvando}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-btn px-5 text-base font-semibold text-white transition hover:bg-btn-hover disabled:opacity-60 sm:w-auto"
        >
          {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {salvando ? 'Salvando…' : 'Salvar recebimento'}
        </button>
      ) : null}
    </form>
  );
}
