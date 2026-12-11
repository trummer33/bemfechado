'use client';

/**
 * Configurações > "Lembrete automático (WhatsApp oficial)".
 * A empresa conecta a PRÓPRIA conta do WhatsApp Business (Meta Cloud API). O token vai para o servidor,
 * é guardado cifrado e nunca volta para o navegador: aqui aparece só "Conectado" e os 4 últimos caracteres.
 */
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Check, CheckCircle2, Copy, Loader2, Send, Unplug } from 'lucide-react';
import { copiarTexto } from '@/lib/followup';
import { carregarStatusLembrete, chamar, dataHoraBR, guardarStatusLembrete, type StatusLembrete, type TipoTemplate } from '@/lib/lembrete/cliente';
import { validarPhoneNumberId } from '@/lib/lembrete/ids-meta';

const inputCls =
  'h-12 w-full rounded-xl border border-line bg-card px-3.5 text-base text-foreground outline-none transition placeholder:text-slate-400 focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:bg-paper disabled:text-muted';
const botaoCls =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-card px-4 text-[15px] font-medium text-foreground transition hover:border-accent disabled:opacity-50';

type Mostrar = (texto: string, tipo?: 'sucesso' | 'info' | 'erro') => void;

function Campo({ rotulo, ajuda, children }: { rotulo: string; ajuda?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[15px] font-medium text-foreground">{rotulo}</span>
      {children}
      {ajuda ? <span className="mt-1 block text-sm text-muted">{ajuda}</span> : null}
    </label>
  );
}

function Copiavel({ rotulo, valor }: { rotulo: string; valor: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-foreground">{rotulo}</span>
      <div className="flex gap-2">
        <input readOnly value={valor} className={`${inputCls} font-mono text-sm`} onFocus={(e) => e.currentTarget.select()} />
        <button
          type="button"
          aria-label={`Copiar ${rotulo}`}
          className={botaoCls}
          onClick={async () => {
            if (await copiarTexto(valor)) {
              setOk(true);
              window.setTimeout(() => setOk(false), 1500);
            }
          }}
        >
          {ok ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

export default function LembreteAutomaticoConfig({ podeEditar, mostrar }: { podeEditar: boolean; mostrar: Mostrar }) {
  const [s, setS] = useState<StatusLembrete | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [editando, setEditando] = useState(false);
  const [indo, setIndo] = useState<'salvar' | 'testar' | 'desconectar' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [f, setF] = useState({
    phoneNumberId: '',
    wabaId: '',
    token: '',
    appSecret: '',
    nomeRemetente: '',
    template1: 'lembrete_proposta',
    tipo1: 'proposta' as TipoTemplate,
    template2: '',
    tipo2: 'proposta' as TipoTemplate,
  });

  useEffect(() => {
    let vivo = true;
    void carregarStatusLembrete(true).then((st) => {
      if (!vivo) return;
      setS(st);
      setCarregando(false);
      if (st?.conectado) {
        setF((x) => ({
          ...x,
          phoneNumberId: st.phoneNumberId ?? '',
          wabaId: st.wabaId ?? '',
          nomeRemetente: st.nomeRemetente ?? '',
          template1: st.template1 ?? x.template1,
          tipo1: st.tipo1,
          template2: st.template2 ?? '',
          tipo2: st.tipo2,
        }));
      }
    });
    return () => {
      vivo = false;
    };
  }, []);

  function atualizar(st: StatusLembrete) {
    setS(st);
    guardarStatusLembrete(st);
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    const erroId = validarPhoneNumberId(f.phoneNumberId);
    if (erroId) {
      setErro(erroId);
      return;
    }
    setIndo('salvar');
    const r = await chamar<StatusLembrete>('/api/lembretes/conexao', 'POST', { ...f, idioma: 'pt_BR' });
    setIndo(null);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    atualizar(r.dados);
    setF((x) => ({ ...x, token: '', appSecret: '' }));
    setEditando(false);
    mostrar(
      r.dados.appInscrito === false
        ? 'Conectado. Atenção: a Meta não confirmou a inscrição do app nesta conta; veja o passo a passo.'
        : 'WhatsApp oficial conectado. Agora faça o teste de envio.',
      r.dados.appInscrito === false ? 'info' : 'sucesso',
    );
  }

  async function testar() {
    setErro(null);
    setIndo('testar');
    const r = await chamar<StatusLembrete>('/api/lembretes/teste', 'POST');
    setIndo(null);
    if (!r.ok) {
      setErro(r.erro);
      void carregarStatusLembrete(true).then((st) => st && setS(st));
      return;
    }
    atualizar(r.dados);
    mostrar('Teste enviado para o WhatsApp da empresa. Confira o celular.', 'sucesso');
  }

  async function desconectar() {
    if (!window.confirm('Desconectar o WhatsApp oficial? Todos os lembretes automáticos desta empresa serão desligados.')) return;
    setErro(null);
    setIndo('desconectar');
    const r = await chamar<StatusLembrete>('/api/lembretes/conexao', 'DELETE');
    setIndo(null);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    atualizar(r.dados);
    setF((x) => ({ ...x, phoneNumberId: '', wabaId: '', token: '', appSecret: '' }));
    mostrar('WhatsApp oficial desconectado. Os lembretes foram desligados.', 'info');
  }

  if (carregando) {
    return (
      <p className="flex items-center gap-2 text-[15px] text-muted">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
      </p>
    );
  }
  if (!s) return <p className="text-[15px] text-muted">Não foi possível carregar agora. Atualize a página.</p>;

  if (!s.liberado) {
    return (
      <div className="space-y-2 text-[15px] text-muted">
        <p>
          Envia 1 ou 2 lembretes pelo WhatsApp oficial (dia 3 e dia 10 depois do orçamento) para os clientes que você escolher e que
          autorizaram receber mensagens. Para quando o cliente responde.
        </p>
        <p>
          Disponível nos planos Profissional e Equipe.{' '}
          <Link href="/configuracoes#plano" className="font-medium text-accent underline-offset-2 hover:underline">
            Ver planos
          </Link>
        </p>
      </div>
    );
  }
  if (!s.servidorPronto) return <p className="text-[15px] text-muted">O lembrete automático está sendo ativado. Volte em breve.</p>;

  const formulario = (
    <form onSubmit={(e) => void salvar(e)} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Identificação do número (phone_number_id)" ajuda="Não é o WhatsApp da empresa. É o código longo (15 dígitos ou mais) em WhatsApp > Configuração da API, no app da Meta.">
          <input className={inputCls} inputMode="numeric" value={f.phoneNumberId} onChange={(e) => setF({ ...f, phoneNumberId: e.target.value.replace(/\D/g, '') })} required />
        </Campo>
        <Campo rotulo="Identificação da conta do WhatsApp Business (WABA)" ajuda="Na mesma tela, logo abaixo.">
          <input className={inputCls} inputMode="numeric" value={f.wabaId} onChange={(e) => setF({ ...f, wabaId: e.target.value.replace(/\D/g, '') })} required />
        </Campo>
      </div>
      <Campo
        rotulo="Token de acesso permanente"
        ajuda={s.conectado ? `Conectado com o token terminado em ${s.tokenFinal4}. Deixe em branco para manter.` : 'Do usuário do sistema (System User), sem data de validade. Fica guardado cifrado.'}
      >
        <input className={inputCls} type="password" autoComplete="off" value={f.token} onChange={(e) => setF({ ...f, token: e.target.value.trim() })} required={!s.conectado} />
      </Campo>
      <Campo
        rotulo="Chave secreta do app (App Secret)"
        ajuda={s.appProprio ? 'Já cadastrada. Deixe em branco para manter.' : 'Em Configurações do app > Básico. Serve para conferir os avisos que a Meta manda (respostas e entregas).'}
      >
        <input className={inputCls} type="password" autoComplete="off" value={f.appSecret} onChange={(e) => setF({ ...f, appSecret: e.target.value.trim() })} />
      </Campo>
      <Campo rotulo="Quem assina a mensagem" ajuda='Entra no "aqui é ___ da empresa". Ex.: João.'>
        <input className={inputCls} maxLength={40} value={f.nomeRemetente} onChange={(e) => setF({ ...f, nomeRemetente: e.target.value })} required />
      </Campo>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Modelo do lembrete 1 (dia 3)" ajuda="Nome exato do modelo aprovado, em pt_BR.">
          <input className={inputCls} value={f.template1} onChange={(e) => setF({ ...f, template1: e.target.value.toLowerCase().trim() })} required />
        </Campo>
        <Campo rotulo="Tipo do modelo 1">
          <select className={inputCls} value={f.tipo1} onChange={(e) => setF({ ...f, tipo1: e.target.value as TipoTemplate })}>
            <option value="proposta">Proposta (nome, quem envia, empresa, data)</option>
            <option value="validade">Validade (nome, orçamento, data, válido até)</option>
          </select>
        </Campo>
        <Campo rotulo="Modelo do lembrete 2 (dia 10, opcional)" ajuda="Em branco: usa o mesmo do lembrete 1.">
          <input className={inputCls} value={f.template2} onChange={(e) => setF({ ...f, template2: e.target.value.toLowerCase().trim() })} />
        </Campo>
        <Campo rotulo="Tipo do modelo 2">
          <select className={inputCls} value={f.tipo2} onChange={(e) => setF({ ...f, tipo2: e.target.value as TipoTemplate })}>
            <option value="proposta">Proposta</option>
            <option value="validade">Validade</option>
          </select>
        </Campo>
      </div>
      {erro ? <p className="text-[15px] font-medium text-loss">{erro}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={indo !== null} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-btn px-5 font-semibold text-white hover:bg-btn-hover disabled:opacity-60">
          {indo === 'salvar' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {indo === 'salvar' ? 'Conferindo na Meta…' : s.conectado ? 'Salvar alterações' : 'Conectar'}
        </button>
        {s.conectado ? (
          <button type="button" className={botaoCls} onClick={() => setEditando(false)}>
            Cancelar
          </button>
        ) : null}
      </div>
    </form>
  );

  return (
    <div className="space-y-4 text-[15px]">
      <p className="text-muted">
        Envia 1 ou 2 lembretes pelo WhatsApp oficial da sua empresa (dia 3 e dia 10 depois do orçamento), de segunda a sábado, das 9h às 19h,
        só para os clientes que você marcar e que autorizaram. Para sozinho quando o cliente responde ou pede para parar.
      </p>

      {s.conectado ? (
        <div className="rounded-xl border border-line bg-paper p-3">
          <p className="flex items-center gap-2 font-semibold text-foreground">
            <CheckCircle2 className="h-5 w-5 text-accent" /> Conectado ✓ <span className="font-mono text-sm text-muted">token …{s.tokenFinal4}</span>
          </p>
          <p className="mt-1 text-muted">
            {s.nomeVerificado ? `${s.nomeVerificado} · ` : ''}
            {s.telefone ?? ''}
          </p>
          <p className="mt-1 text-muted">
            Modelos: {s.template1}
            {s.template2 ? ` e ${s.template2}` : ''} ({s.idioma})
          </p>
          <p className={`mt-2 font-medium ${s.webhookOk ? 'text-accent' : 'text-amber-700 dark:text-amber-300'}`}>
            {s.webhookOk
              ? `Recebendo avisos da Meta ✓ (último em ${dataHoraBR(s.webhookOkEm)})`
              : 'Aguardando o primeiro aviso da Meta. Faça o teste de envio: os lembretes só começam depois que a Meta confirmar a entrega.'}
          </p>
          {s.testadoEm ? (
            <p className="mt-1 text-sm text-muted">
              Último teste: {dataHoraBR(s.testadoEm)} · {s.testeStatus}
            </p>
          ) : null}
        </div>
      ) : null}

      <p className="text-muted">
        Essa parte é opcional. O Bem Fechado funciona sem ela: você continua mandando orçamentos, links e lembretes pelo seu próprio WhatsApp. Ela só serve para o sistema enviar mensagens sozinho, pelo WhatsApp oficial da Meta.{' '}
        <Link href="/ajuda" className="font-medium text-accent underline-offset-2 hover:underline">
          Veja o passo a passo na Ajuda
        </Link>
        .
      </p>

      {s.conectado ? (
        <p className="inline-flex items-center gap-1.5 rounded-full bg-mint px-2.5 py-1 text-sm font-semibold text-accent">
          <CheckCircle2 className="h-4 w-4" />
          Ligado
        </p>
      ) : null}

      <details className="rounded-xl border border-line p-3" open={s.conectado ? true : undefined}>
        <summary className="cursor-pointer font-medium text-foreground">
          <span className="inline-flex flex-wrap items-center gap-2">
            Configuração avançada (opcional)
            {s.conectado ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-mint px-2 py-0.5 text-xs font-semibold text-accent">Ligado</span>
            ) : null}
          </span>
        </summary>
        <div className="mt-3 space-y-4">
          {podeEditar && (s.webhookUrl || s.verifyToken) ? (
            <div className="space-y-3 rounded-xl border border-line bg-paper p-3">
              <p className="font-medium text-foreground">Dados para o webhook do app na Meta</p>
              {s.webhookUrl ? <Copiavel rotulo="URL de retorno (Callback URL)" valor={s.webhookUrl} /> : null}
              {s.verifyToken ? <Copiavel rotulo="Token de verificação (Verify token)" valor={s.verifyToken} /> : null}
              <p className="text-sm text-muted">No app da Meta: WhatsApp &gt; Configuração &gt; Webhook. Depois assine o campo &quot;messages&quot;.</p>
            </div>
          ) : null}

          {!podeEditar ? (
            <p className="text-muted">Só o dono da empresa pode conectar ou mudar o WhatsApp oficial.</p>
          ) : !s.conectado || editando ? (
            formulario
          ) : (
            <div className="space-y-2">
              {erro ? <p className="font-medium text-loss">{erro}</p> : null}
              <div className="flex flex-wrap gap-2">
                <button type="button" className={botaoCls} disabled={indo !== null} onClick={() => void testar()}>
                  {indo === 'testar' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  Testar envio
                </button>
                <button type="button" className={botaoCls} disabled={indo !== null} onClick={() => setEditando(true)}>
                  Editar
                </button>
                <button type="button" className={`${botaoCls} text-loss`} disabled={indo !== null} onClick={() => void desconectar()}>
                  {indo === 'desconectar' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unplug className="h-4 w-4" />}
                  Desconectar
                </button>
              </div>
              <p className="text-sm text-muted">O teste vai para o WhatsApp da empresa{s.whatsappDono ? ` (${s.whatsappDono})` : ''}, cadastrado em Dados da empresa.</p>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
