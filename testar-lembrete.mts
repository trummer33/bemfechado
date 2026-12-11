/**
 * Testes do lembrete automático (WhatsApp oficial / Meta Cloud API). Sem rede, sem banco e sem segredo real.
 *   node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/testar-lembrete.mts
 */
import { createHmac, randomBytes } from 'node:crypto';

let ok = 0;
let falhas = 0;
function igual(nome: string, obtido: unknown, esperado: unknown) {
  if (JSON.stringify(obtido) === JSON.stringify(esperado)) ok++;
  else {
    falhas++;
    console.error(`FALHOU ${nome}: obtido ${JSON.stringify(obtido)} esperado ${JSON.stringify(esperado)}`);
  }
}
function lanca(nome: string, f: () => unknown) {
  try {
    f();
    falhas++;
    console.error(`FALHOU ${nome}: não lançou erro`);
  } catch {
    ok++;
  }
}

const CHAVE = randomBytes(32).toString('base64');
process.env.WHATSAPP_TOKEN_KEY = CHAVE;
process.env.META_WEBHOOK_VERIFY_TOKEN = 'verify-base-de-teste-nao-real';
process.env.META_APP_SECRET = 'segredo-global-de-teste';
process.env.CRON_SECRET = 'cron-secret-de-teste-123456';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://teste.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-falso';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-falso';

const EMP = '11111111-2222-4333-8444-555555555555';
const EMP2 = '99999999-2222-4333-8444-555555555555';
const PHONE = '1098765432101';
const WABA = '2098765432102';
const TOKEN_META = 'EAAGtokenfalsodeteste1234567890abcd';
const SEGREDO_APP = '0123456789abcdef0123456789abcdef';

const cripto = await import('../lib/lembrete/cripto.ts');
const R = await import('../lib/lembrete/regras.ts');
const motor = await import('../lib/lembrete/motor.ts');

/* ---------------------------------------------------------------- 1) cripto */
const cif = cripto.cifrar(TOKEN_META, EMP);
igual('cripto formato v1', cif.startsWith('v1:') && cif.split(':').length === 4, true);
igual('cripto não contém o token', cif.includes(TOKEN_META) || cif.includes('EAAG'), false);
igual('cripto ida e volta', cripto.decifrar(cif, EMP), TOKEN_META);
igual('cripto iv aleatório', cripto.cifrar(TOKEN_META, EMP) === cif, false);
lanca('cripto outra empresa não abre', () => cripto.decifrar(cif, EMP2));
lanca('cripto alterado não abre', () => cripto.decifrar(cif.slice(0, -2) + (cif.endsWith('A') ? 'BB' : 'AA'), EMP));
lanca('cripto chave errada não abre', () => cripto.decifrar(cif, EMP, randomBytes(32).toString('base64')));
lanca('cripto chave curta', () => cripto.cifrar('x', EMP, Buffer.from('curta').toString('base64')));
igual('final4', cripto.final4(TOKEN_META), 'abcd');

/* ---------------------------------------------------------------- 2) assinatura da Meta */
const corpo = JSON.stringify({ object: 'whatsapp_business_account', entry: [] });
const sig = (b: string, s: string) => 'sha256=' + createHmac('sha256', s).update(b).digest('hex');
igual('hmac válido', R.assinaturaMetaValida(corpo, sig(corpo, SEGREDO_APP), SEGREDO_APP), true);
igual('hmac maiúsculo', R.assinaturaMetaValida(corpo, sig(corpo, SEGREDO_APP).toUpperCase().replace('SHA256=', 'sha256='), SEGREDO_APP), true);
igual('hmac segredo errado', R.assinaturaMetaValida(corpo, sig(corpo, 'outro'), SEGREDO_APP), false);
igual('hmac corpo alterado', R.assinaturaMetaValida(corpo + ' ', sig(corpo, SEGREDO_APP), SEGREDO_APP), false);
igual('hmac sem cabeçalho', R.assinaturaMetaValida(corpo, null, SEGREDO_APP), false);
igual('hmac sem segredo', R.assinaturaMetaValida(corpo, sig(corpo, ''), ''), false);
igual('hmac prefixo sha1', R.assinaturaMetaValida(corpo, sig(corpo, SEGREDO_APP).replace('sha256=', 'sha1='), SEGREDO_APP), false);
igual('hmac curto', R.assinaturaMetaValida(corpo, 'sha256=abcd', SEGREDO_APP), false);

const q = (o: Record<string, string>) => new URLSearchParams(o);
igual('GET verify ok', motor.verificarAssinaturaGet(q({ 'hub.mode': 'subscribe', 'hub.verify_token': 'tk', 'hub.challenge': '12345' }), 'tk'), '12345');
igual('GET verify token errado', motor.verificarAssinaturaGet(q({ 'hub.mode': 'subscribe', 'hub.verify_token': 'tx', 'hub.challenge': '1' }), 'tk'), null);
igual('GET verify sem token esperado', motor.verificarAssinaturaGet(q({ 'hub.mode': 'subscribe', 'hub.verify_token': '', 'hub.challenge': '1' }), null), null);
igual('GET verify challenge com script', motor.verificarAssinaturaGet(q({ 'hub.mode': 'subscribe', 'hub.verify_token': 'tk', 'hub.challenge': '<script>' }), 'tk'), null);

igual('cron ok', R.autorizadoCron('Bearer cron-secret-de-teste-123456', 'cron-secret-de-teste-123456'), true);
igual('cron errado', R.autorizadoCron('Bearer cron-secret-de-teste-123457', 'cron-secret-de-teste-123456'), false);
igual('cron sem segredo', R.autorizadoCron('Bearer ', undefined), false);
igual('cron segredo curto', R.autorizadoCron('Bearer abc', 'abc'), false);

/* ---------------------------------------------------------------- 3) horário */
// Campo Grande = UTC-4. 07/12/2026 é segunda; 12/12 sábado; 13/12 domingo.
const L = (iso: string) => new Date(iso);
igual('seg 08:59 fora', R.dentroDoHorario(L('2026-12-07T12:59:00Z')), false);
igual('seg 09:00 dentro', R.dentroDoHorario(L('2026-12-07T13:00:00Z')), true);
igual('seg 18:59 dentro', R.dentroDoHorario(L('2026-12-07T22:59:00Z')), true);
igual('seg 19:00 fora', R.dentroDoHorario(L('2026-12-07T23:00:00Z')), false);
igual('sáb 10:00 dentro', R.dentroDoHorario(L('2026-12-12T14:00:00Z')), true);
igual('dom 10:00 fora', R.dentroDoHorario(L('2026-12-13T14:00:00Z')), false);
igual('dom 23:30 local (seg UTC) fora', R.dentroDoHorario(L('2026-12-14T03:30:00Z')), false);
igual('dias corridos 3', R.diasCorridos('2026-12-05T00:30:00Z', L('2026-12-07T13:00:00Z')), 3); // 04/12 20:30 local -> 07/12

/* ---------------------------------------------------------------- 4) regras do lembrete */
type O = import('../lib/lembrete/regras.ts').OrcamentoLembrete;
const baseO = (extra: Partial<O> = {}): O => ({
  id: 'aaaaaaaa-0000-4000-8000-000000000001',
  empresa_id: EMP,
  cliente_nome: 'ana paula souza',
  cliente_whatsapp: '5567999990001',
  item_orcado: 'Usina solar 5 kWp\ncom instalação',
  status: 'aguardando',
  created_at: '2026-12-01T14:00:00Z', // 01/12 10h local
  valido_ate: null,
  aceito_em: null,
  pago_em: null,
  lembrete_ativo: true,
  lembrete_optin_em: '2026-12-01T14:05:00Z',
  lembrete_optout_em: null,
  cliente_respondeu_em: null,
  lembretes_enviados: 0,
  ...extra,
});
const qui03 = L('2026-12-03T14:00:00Z'); // dia 2
const sex04 = L('2026-12-04T14:00:00Z'); // dia 3
const sex11 = L('2026-12-11T14:00:00Z'); // dia 10
const av = (o: O, ult: string | null, t: Date) => R.avaliarLembrete(o, ult, t);
igual('dia 2 cedo', av(baseO(), null, qui03), { enviar: false, motivo: 'cedo' });
igual('dia 3 etapa 1', av(baseO(), null, sex04), { enviar: true, etapa: 1 });
igual('dia 3 às 8h fora do horário', av(baseO(), null, L('2026-12-04T12:00:00Z')), { enviar: false, motivo: 'fora_do_horario' });
igual('dia 9 etapa 2 cedo', av(baseO({ lembretes_enviados: 1 }), '2026-12-04T14:00:00Z', L('2026-12-10T14:00:00Z')), { enviar: false, motivo: 'cedo' });
igual('dia 10 etapa 2', av(baseO({ lembretes_enviados: 1 }), '2026-12-04T14:00:00Z', sex11), { enviar: true, etapa: 2 });
igual('etapa 2 só 3 dias depois da 1', av(baseO({ lembretes_enviados: 1 }), '2026-12-09T14:00:00Z', sex11), { enviar: false, motivo: 'intervalo' });
igual('máximo 2', av(baseO({ lembretes_enviados: 2 }), '2026-12-11T14:00:00Z', L('2026-12-19T14:00:00Z')), { enviar: false, motivo: 'limite' });
igual('desligado', av(baseO({ lembrete_ativo: false }), null, sex04), { enviar: false, motivo: 'desligado' });
igual('sem opt-in', av(baseO({ lembrete_optin_em: null }), null, sex04), { enviar: false, motivo: 'sem_optin' });
igual('opt-out', av(baseO({ lembrete_optout_em: '2026-12-02T10:00:00Z' }), null, sex04), { enviar: false, motivo: 'optout' });
igual('cliente respondeu', av(baseO({ cliente_respondeu_em: '2026-12-02T10:00:00Z' }), null, sex04), { enviar: false, motivo: 'respondeu' });
igual('perdido', av(baseO({ status: 'perdido' }), null, sex04), { enviar: false, motivo: 'fechado' });
igual('recuperado', av(baseO({ status: 'recuperado' }), null, sex04), { enviar: false, motivo: 'fechado' });
igual('aceito', av(baseO({ aceito_em: '2026-12-02T10:00:00Z' }), null, sex04), { enviar: false, motivo: 'fechado' });
igual('em negociação', av(baseO({ status: 'em_negociacao' }), null, sex04), { enviar: false, motivo: 'em_negociacao' });
igual('follow-up enviado ainda vale', av(baseO({ status: 'followup_enviado' }), null, sex04), { enviar: true, etapa: 1 });
igual('mais de 30 dias', av(baseO(), null, L('2027-01-02T14:00:00Z')), { enviar: false, motivo: 'antigo' });
igual('validade vencida', av(baseO({ valido_ate: '2026-12-03' }), null, sex04), { enviar: false, motivo: 'validade_vencida' });
igual('validade hoje ainda vale', av(baseO({ valido_ate: '2026-12-04' }), null, sex04), { enviar: true, etapa: 1 });
igual('telefone inválido', av(baseO({ cliente_whatsapp: '5500000000000' }), null, sex04), { enviar: false, motivo: 'telefone_invalido' });
igual('domingo', av(baseO(), null, L('2026-12-06T14:00:00Z')), { enviar: false, motivo: 'fora_do_horario' });

const c = { nomeRemetente: 'João', nomeEmpresa: 'Sol Forte Energia' };
igual('parâmetros proposta', R.parametrosTemplate('proposta', baseO(), c), ['Ana', 'João', 'Sol Forte Energia', '01/12/2026']);
igual('parâmetros validade', R.parametrosTemplate('validade', baseO({ valido_ate: '2026-12-20' }), c), ['Ana', 'Usina solar 5 kWp com instalação', '01/12/2026', '20/12/2026']);
igual('validade sem data', R.parametrosTemplate('validade', baseO(), c), null);
igual('parâmetro sem quebra de linha', R.limparParametro('a\n\nb\t   c'), 'a b c');
igual('parâmetro vazio', R.limparParametro('  '), '-');

for (const t of ['PARAR', 'parar', ' Parar. ', 'SAIR', 'sair!', 'STOP', 'stop', 'Não quero mais receber', 'nao quero mais receber']) igual(`opt-out "${t}"`, R.ehPedidoParar(t), true);
for (const t of ['quero parar de pensar nisso', 'Tenho dúvidas', 'Oi', '', 'parar?? amanhã']) igual(`não é opt-out "${t}"`, R.ehPedidoParar(t), false);

igual('variantes com 9', R.variantesBR('556799990001'), ['556799990001', '5567999990001']);
igual('variantes sem 9', R.variantesBR('5567999990001'), ['5567999990001', '556799990001']);
igual('status avança', R.proximoStatus('enviado', 'entregue'), 'entregue');
igual('status não volta', R.proximoStatus('lido', 'entregue'), null);
igual('falhou depois de entregue ignorado', R.proximoStatus('entregue', 'falhou'), null);
igual('falhou antes de entregue', R.proximoStatus('enviado', 'falhou'), 'falhou');

const plano = { assinatura_status: null, mp_preapproval_id: null, promo_ate: null, promo_plano: null };
igual('grátis bloqueado', R.lembreteLiberado({ ...plano, plano: 'gratis' }), false);
igual('Essencial pago bloqueado', R.lembreteLiberado({ ...plano, plano: 'starter', assinatura_status: 'authorized', mp_preapproval_id: 'x' }), false);
igual('Profissional pago liberado', R.lembreteLiberado({ ...plano, plano: 'pro', assinatura_status: 'authorized', mp_preapproval_id: 'x' }), true);
igual('Equipe pago liberado', R.lembreteLiberado({ ...plano, plano: 'multi_loja', assinatura_status: 'authorized', mp_preapproval_id: 'x' }), true);
igual('Profissional no Pix liberado', R.lembreteLiberado({ ...plano, plano: 'gratis', plano_avulso: 'pro', plano_avulso_ate: '2099-01-01T00:00:00Z' }), true);
igual('piloto liberado no grátis', R.lembreteLiberado({ ...plano, plano: 'gratis', lembrete_piloto: true }), true);

/* ---------------------------------------------------------------- 5) agendador com Graph API simulada */
type Envio = { id: string; orcamento_id: string; empresa_id: string; etapa: number; template: string; status: string; wamid: string | null; erro: string | null; quando: string };
const estado = {
  orcamentos: [] as O[],
  envios: [] as Envio[],
  optouts: new Set<string>(),
  webhookOk: new Set<string>([EMP]),
  liberado: true,
};
function reset() {
  estado.orcamentos = [baseO()];
  estado.envios = [];
  estado.optouts = new Set();
  estado.webhookOk = new Set([EMP]);
  estado.liberado = true;
}
let agoraTeste = sex04;
let seq = 0;
const repo: import('../lib/lembrete/motor.ts').RepoAgendador & import('../lib/lembrete/motor.ts').RepoWebhook = {
  async conexoesProntas() {
    if (!estado.liberado || !estado.webhookOk.has(EMP)) return [];
    return [{ empresaId: EMP, nomeEmpresa: 'Sol Forte Energia', phoneNumberId: PHONE, token: TOKEN_META, nomeRemetente: 'João', template1: 'lembrete_proposta', tipo1: 'proposta', template2: 'lembrete_validade', tipo2: 'proposta', idioma: 'pt_BR' }];
  },
  async orcamentosComLembrete(empresaId) {
    return estado.orcamentos
      .filter((o) => o.empresa_id === empresaId && o.lembrete_ativo)
      .map((o) => {
        const ult = estado.envios.filter((e) => e.orcamento_id === o.id).map((e) => e.quando).sort().pop() ?? null;
        return { ...o, ultimo_envio_em: ult };
      });
  },
  async reservar(orcamentoId, etapa, template) {
    // Mesmas regras do reservar_lembrete() da 0012.
    const o = estado.orcamentos.find((x) => x.id === orcamentoId);
    if (!o || !o.lembrete_ativo || !o.lembrete_optin_em || o.lembrete_optout_em || o.cliente_respondeu_em || o.aceito_em || o.pago_em) return null;
    if (!['aguardando', 'followup_enviado'].includes(o.status) || o.lembretes_enviados !== etapa - 1) return null;
    if (estado.optouts.has(o.cliente_whatsapp)) return null;
    if (estado.envios.some((e) => e.orcamento_id === o.id && e.etapa === etapa)) return null;
    const id = `env-${++seq}`;
    estado.envios.push({ id, orcamento_id: o.id, empresa_id: o.empresa_id, etapa, template, status: 'reservado', wamid: null, erro: null, quando: agoraTeste.toISOString() });
    o.lembretes_enviados = etapa;
    return id;
  },
  async concluirEnvio(id, r) {
    const e = estado.envios.find((x) => x.id === id)!;
    e.status = r.status;
    e.wamid = r.wamid ?? null;
    e.erro = r.erro ?? null;
  },
  async aposEnvio(o) {
    const x = estado.orcamentos.find((y) => y.id === o.id)!;
    if (x.status === 'aguardando') x.status = 'followup_enviado';
  },
  async conexaoPorPhoneId(id) {
    return id === PHONE ? { empresaId: EMP, wabaId: WABA, appSecret: SEGREDO_APP } : id === '3333333333' ? { empresaId: EMP2, wabaId: '4444444444', appSecret: null } : null;
  },
  async envioPorWamid(empresaId, wamid) {
    const e = estado.envios.find((x) => x.empresa_id === empresaId && x.wamid === wamid);
    return e ? { id: e.id, status: e.status as import('../lib/lembrete/regras.ts').StatusEnvio } : null;
  },
  async atualizarEnvio(id, status, erro) {
    const e = estado.envios.find((x) => x.id === id)!;
    e.status = status;
    e.erro = erro;
  },
  async marcarWebhookOk(empresaId) {
    estado.webhookOk.add(empresaId);
  },
  async clienteRespondeu(empresaId, telefones) {
    let n = 0;
    for (const o of estado.orcamentos) {
      if (o.empresa_id === empresaId && telefones.includes(o.cliente_whatsapp) && !o.cliente_respondeu_em) {
        o.cliente_respondeu_em = agoraTeste.toISOString();
        o.lembrete_ativo = false;
        o.status = 'em_negociacao';
        n++;
      }
    }
    return n;
  },
  async clienteSaiu(empresaId, telefones) {
    telefones.forEach((t) => estado.optouts.add(t));
    let n = 0;
    for (const o of estado.orcamentos) {
      if (o.empresa_id === empresaId && telefones.includes(o.cliente_whatsapp)) {
        o.lembrete_optout_em = agoraTeste.toISOString();
        o.lembrete_ativo = false;
        n++;
      }
    }
    return Math.max(1, n);
  },
};

type Chamada = { url: string; metodo: string; auth: string | null; corpo: Record<string, unknown> | null };
let chamadas: Chamada[] = [];
let respostaGraph: { status: number; corpo: unknown } = { status: 200, corpo: { messages: [{ id: 'wamid.TESTE1' }] } };
let respostaSupabase: (url: string, metodo: string, accept: string) => Response = () => new Response('[]', { status: 200 });
globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
  const h = new Headers(init?.headers);
  const metodo = (init?.method ?? 'GET').toUpperCase();
  let corpo: Record<string, unknown> | null = null;
  try {
    corpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
  } catch {
    corpo = null;
  }
  chamadas.push({ url, metodo, auth: h.get('authorization'), corpo });
  if (url.startsWith('https://graph.facebook.com/')) {
    return new Response(JSON.stringify(respostaGraph.corpo), { status: respostaGraph.status, headers: { 'Content-Type': 'application/json' } });
  }
  if (url.startsWith('https://teste.supabase.co/')) return respostaSupabase(url, metodo, h.get('accept') ?? '');
  return new Response('{}', { status: 404 });
}) as typeof fetch;

const executar = (t: Date) => {
  agoraTeste = t;
  chamadas = [];
  return motor.executarLembretes(repo, t);
};

reset();
let r = await executar(L('2026-12-06T14:00:00Z')); // domingo
igual('A1 domingo não roda', [r.foraDoHorario, chamadas.length], [true, 0]);

r = await executar(qui03);
igual('A2 dia 2 não envia', [r.enviados, r.pulados.cedo, chamadas.length], [0, 1, 0]);

r = await executar(sex04);
igual('A3 dia 3 envia 1', [r.enviados, chamadas.length], [1, 1]);
const env = chamadas[0]!;
igual('A3 endpoint', env.url, `https://graph.facebook.com/v23.0/${PHONE}/messages`);
igual('A3 token no header', env.auth, `Bearer ${TOKEN_META}`);
igual('A3 token fora da URL e do corpo', env.url.includes('EAAG') || JSON.stringify(env.corpo).includes('EAAG'), false);
igual('A3 corpo do template', env.corpo, {
  messaging_product: 'whatsapp',
  recipient_type: 'individual',
  to: '5567999990001',
  type: 'template',
  template: {
    name: 'lembrete_proposta',
    language: { code: 'pt_BR' },
    components: [{ type: 'body', parameters: [{ type: 'text', text: 'Ana' }, { type: 'text', text: 'João' }, { type: 'text', text: 'Sol Forte Energia' }, { type: 'text', text: '01/12/2026' }] }],
  },
});
igual('A3 registro do envio', estado.envios.map((e) => [e.etapa, e.status, e.wamid]), [[1, 'enviado', 'wamid.TESTE1']]);
igual('A3 status virou follow-up enviado', estado.orcamentos[0]!.status, 'followup_enviado');

r = await executar(L('2026-12-04T15:00:00Z'));
igual('A4 rodar de novo no mesmo dia não repete', [r.enviados, chamadas.length, estado.envios.length], [0, 0, 1]);
r = await executar(L('2026-12-05T14:00:00Z'));
igual('A5 dia seguinte não repete', [r.enviados, chamadas.length], [0, 0]);

respostaGraph = { status: 200, corpo: { messages: [{ id: 'wamid.TESTE2' }] } };
r = await executar(sex11);
igual('A6 dia 10 envia etapa 2 com o modelo 2', [r.enviados, (chamadas[0]?.corpo?.template as { name: string } | undefined)?.name], [1, 'lembrete_validade']);
r = await executar(L('2026-12-18T14:00:00Z'));
igual('A7 nunca mais de 2', [r.enviados, chamadas.length, estado.envios.length, r.pulados.limite], [0, 0, 2, 1]);

// Concorrência: duas execuções ao mesmo tempo mandam só um.
reset();
respostaGraph = { status: 200, corpo: { messages: [{ id: 'wamid.C1' }] } };
agoraTeste = sex04;
chamadas = [];
const [x1, x2] = await Promise.all([motor.executarLembretes(repo, sex04), motor.executarLembretes(repo, sex04)]);
igual('A8 duas execuções simultâneas = 1 envio', [x1.enviados + x2.enviados, chamadas.length, estado.envios.length], [1, 1, 1]);

// Erro da Meta: registra falhou e não tenta de novo sozinho.
reset();
respostaGraph = { status: 400, corpo: { error: { code: 132001, message: 'Template name does not exist in the translation' } } };
r = await executar(sex04);
igual('A9 erro registra falhou', [r.falhas, estado.envios[0]?.status, (estado.envios[0]?.erro ?? '').includes('132001')], [1, 'falhou', true]);
respostaGraph = { status: 200, corpo: { messages: [{ id: 'wamid.X' }] } };
r = await executar(L('2026-12-04T16:00:00Z'));
igual('A10 não reenvia depois da falha', [r.enviados, chamadas.length], [0, 0]);

// Sem webhook confirmado ou sem plano: não envia.
reset();
estado.webhookOk = new Set();
r = await executar(sex04);
igual('A11 sem webhook confirmado não envia', [r.empresas, chamadas.length], [0, 0]);
reset();
estado.liberado = false;
r = await executar(sex04);
igual('A12 sem plano não envia', [r.empresas, chamadas.length], [0, 0]);

// Opt-out por número cadastrado no banco (outra cotação do mesmo cliente).
reset();
estado.optouts.add('5567999990001');
r = await executar(sex04);
igual('A13 número com opt-out não recebe', [r.enviados, chamadas.length], [0, 0]);

/* ---------------------------------------------------------------- 6) webhook da Meta */
function evento(value: Record<string, unknown>, phone = PHONE, waba = WABA) {
  return JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [{ id: waba, changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { display_phone_number: '556733334444', phone_number_id: phone }, ...value } }] }],
  });
}
const status = (id: string, s: string, extra: Record<string, unknown> = {}) => evento({ statuses: [{ id, status: s, timestamp: '1765000000', recipient_id: '5567999990001', ...extra }] });
const mensagem = (de: string, m: Record<string, unknown>) => evento({ contacts: [{ wa_id: de }], messages: [{ from: de, id: 'wamid.IN1', timestamp: '1765000000', ...m }] });
const wh = (b: string, s: string | null) => motor.processarWebhookMeta(b, s, repo, process.env.META_APP_SECRET);

reset();
respostaGraph = { status: 200, corpo: { messages: [{ id: 'wamid.TESTE1' }] } };
await executar(sex04);
let w = await wh(status('wamid.TESTE1', 'delivered'), sig(status('wamid.TESTE1', 'delivered'), 'segredo-errado'));
igual('W1 assinatura errada 401', w.status, 401);
igual('W1 nada mudou', estado.envios[0]?.status, 'enviado');
w = await wh(status('wamid.TESTE1', 'delivered'), null);
igual('W2 sem assinatura 401', w.status, 401);

let b = status('wamid.TESTE1', 'delivered');
w = await wh(b, sig(b, SEGREDO_APP));
igual('W3 entregue', [w.status, estado.envios[0]?.status], [200, 'entregue']);
b = status('wamid.TESTE1', 'read');
w = await wh(b, sig(b, SEGREDO_APP));
igual('W4 lido', estado.envios[0]?.status, 'lido');
b = status('wamid.TESTE1', 'failed', { errors: [{ code: 131026, title: 'Message undeliverable' }] });
w = await wh(b, sig(b, SEGREDO_APP));
igual('W5 falhou depois de lido ignorado', estado.envios[0]?.status, 'lido');
b = status('wamid.OUTRO', 'delivered');
w = await wh(b, sig(b, SEGREDO_APP));
igual('W6 wamid desconhecido não quebra', [w.status, w.statusAtualizados], [200, 0]);

// Resposta do cliente (Meta manda o número sem o 9): para os lembretes e marca "respondeu".
b = mensagem('556799990001', { type: 'text', text: { body: 'Oi! Vi sim, tenho interesse' } });
w = await wh(b, sig(b, SEGREDO_APP));
igual('W7 resposta marcada', [w.status, w.respostas, Boolean(estado.orcamentos[0]?.cliente_respondeu_em), estado.orcamentos[0]?.lembrete_ativo, estado.orcamentos[0]?.status], [200, 1, true, false, 'em_negociacao']);
r = await executar(sex11);
igual('W8 depois da resposta não envia mais', [r.enviados, chamadas.length], [0, 0]);

// Opt-out
reset();
b = mensagem('5567999990001', { type: 'text', text: { body: 'PARAR' } });
w = await wh(b, sig(b, SEGREDO_APP));
igual('W9 PARAR faz opt-out', [w.optouts, Boolean(estado.orcamentos[0]?.lembrete_optout_em), estado.orcamentos[0]?.lembrete_ativo, estado.optouts.has('556799990001')], [1, true, false, true]);
r = await executar(sex04);
igual('W10 depois do opt-out não envia', [r.enviados, chamadas.length], [0, 0]);

reset();
b = mensagem('5567999990001', { type: 'button', button: { text: 'Não quero mais receber', payload: 'Não quero mais receber' } });
w = await wh(b, sig(b, SEGREDO_APP));
igual('W11 botão "Não quero mais receber" = opt-out', [w.optouts, w.respostas], [1, 0]);
reset();
b = mensagem('5567999990001', { type: 'button', button: { text: 'Tenho dúvidas', payload: 'Tenho dúvidas' } });
w = await wh(b, sig(b, SEGREDO_APP));
igual('W12 botão "Tenho dúvidas" = respondeu', [w.respostas, w.optouts, Boolean(estado.orcamentos[0]?.cliente_respondeu_em)], [1, 0, true]);
reset();
b = mensagem('5567999990001', { type: 'text', text: { body: 'stop' } });
w = await wh(b, sig(b, SEGREDO_APP));
igual('W13 STOP = opt-out', w.optouts, 1);
reset();
b = mensagem('5567999990001', { type: 'text', text: { body: 'Sair' } });
w = await wh(b, sig(b, SEGREDO_APP));
igual('W14 SAIR = opt-out', w.optouts, 1);

// Número desconhecido, WABA trocada, mistura de apps, modo chave global.
reset();
b = mensagem('5567999990001', { type: 'text', text: { body: 'oi' } });
const bDesconhecido = evento({ messages: [{ from: '5567999990001', id: 'x', type: 'text', text: { body: 'oi' } }] }, '5555555555');
w = await wh(bDesconhecido, null);
igual('W15 número desconhecido sem assinatura 401', w.status, 401);
w = await wh(bDesconhecido, sig(bDesconhecido, 'segredo-global-de-teste'));
igual('W15b número desconhecido assinado ignorado', [w.status, w.resultado], [200, 'ignorado: número desconhecido']);
const bWaba = evento({ messages: [{ from: '5567999990001', id: 'x', type: 'text', text: { body: 'oi' } }] }, PHONE, '7777777777');
w = await wh(bWaba, sig(bWaba, SEGREDO_APP));
igual('W16 WABA diferente não aplica', [w.status, w.respostas, estado.orcamentos[0]?.cliente_respondeu_em], [200, 0, null]);
const bMisto = JSON.stringify({
  object: 'whatsapp_business_account',
  entry: [
    { id: WABA, changes: [{ field: 'messages', value: { metadata: { phone_number_id: PHONE }, messages: [{ from: '5567999990001', id: 'a', type: 'text', text: { body: 'oi' } }] } }] },
    { id: '4444444444', changes: [{ field: 'messages', value: { metadata: { phone_number_id: '3333333333' }, messages: [{ from: '5567999990009', id: 'b', type: 'text', text: { body: 'oi' } }] } }] },
  ],
});
w = await wh(bMisto, sig(bMisto, SEGREDO_APP));
igual('W17 eventos de apps diferentes juntos = 401', w.status, 401);
const bGlobal = evento({ statuses: [{ id: 'wamid.Z', status: 'delivered' }] }, '3333333333', '4444444444');
w = await wh(bGlobal, sig(bGlobal, 'segredo-global-de-teste'));
igual('W18 empresa no app do Bem Fechado usa META_APP_SECRET', [w.status, estado.webhookOk.has(EMP2)], [200, true]);
w = await wh('{não é json', null);
igual('W19 json inválido sem assinatura 401', w.status, 401);
w = await wh('{não é json', sig('{não é json', 'qualquer'));
igual('W19b json inválido assinado 400', w.status, 400);
w = await motor.processarWebhookMeta(JSON.stringify(bDesconhecido), null, { conexaoPorPhoneId: async () => { throw new Error('não deveria consultar o banco'); } } as never, undefined);
igual('W20 sem assinatura e sem segredo global: 401 sem tocar no banco', w.status, 401);
w = await motor.processarWebhookMeta(JSON.stringify(bDesconhecido), 'sha256=abc', { conexaoPorPhoneId: async () => null } as never, undefined);
igual('W21 assinatura mal formada 401', w.status, 401);

/* ---------------------------------------------------------------- 7) rotas reais (cron e webhook) */
const cron = await import('../app/api/cron/lembretes/route.ts');
let res = await cron.GET(new Request('https://app.teste/api/cron/lembretes'));
igual('R1 cron sem segredo 401', res.status, 401);
res = await cron.GET(new Request('https://app.teste/api/cron/lembretes', { headers: { authorization: 'Bearer errado' } }));
igual('R2 cron segredo errado 401', res.status, 401);

const rota = await import('../app/api/webhook/whatsapp-meta/route.ts');
const servidor = await import('../lib/lembrete/servidor.ts');
const vt = servidor.verifyTokenDaEmpresa(EMP)!;
igual('R3 verify token por empresa não é o global', vt !== process.env.META_WEBHOOK_VERIFY_TOKEN && vt.length === 32, true);
res = await rota.GET(new Request(`https://app.teste/api/webhook/whatsapp-meta?e=${EMP}&hub.mode=subscribe&hub.verify_token=${vt}&hub.challenge=987654`));
igual('R4 GET verificação', [res.status, await res.text()], [200, '987654']);
res = await rota.GET(new Request(`https://app.teste/api/webhook/whatsapp-meta?e=${EMP2}&hub.mode=subscribe&hub.verify_token=${vt}&hub.challenge=987654`));
igual('R5 token de outra empresa 403', res.status, 403);

// POST pela rota real: o repositório Supabase busca a conexão (simulada) e abre a chave do app cifrada.
const appCifrado = cripto.cifrar(SEGREDO_APP, EMP);
respostaSupabase = (url, metodo, accept) => {
  if (url.includes('/rest/v1/whatsapp_conexoes') && metodo === 'GET') {
    const linha = { empresa_id: EMP, waba_id: WABA, app_secret_cifrado: appCifrado };
    return new Response(JSON.stringify(accept.includes('vnd.pgrst.object') ? linha : [linha]), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  if (url.includes('/rest/v1/lembretes_envios') && metodo === 'GET') {
    return accept.includes('vnd.pgrst.object') ? new Response('{"code":"PGRST116"}', { status: 406 }) : new Response('[]', { status: 200 });
  }
  return new Response(metodo === 'GET' ? '[]' : '', { status: metodo === 'GET' ? 200 : 204 });
};
const bRota = status('wamid.R', 'delivered');
chamadas = [];
res = await rota.POST(new Request('https://app.teste/api/webhook/whatsapp-meta', { method: 'POST', body: bRota, headers: { 'x-hub-signature-256': sig(bRota, 'errado') } }));
igual('R6 rota POST assinatura errada 401 sem gravar', [res.status, chamadas.some((x) => x.metodo === 'PATCH')], [401, false]);
chamadas = [];
res = await rota.POST(new Request('https://app.teste/api/webhook/whatsapp-meta', { method: 'POST', body: bRota, headers: { 'x-hub-signature-256': sig(bRota, SEGREDO_APP) } }));
igual('R7 rota POST assinatura certa 200 e marca webhook ok', [res.status, chamadas.some((x) => x.metodo === 'PATCH' && x.url.includes('whatsapp_conexoes') && 'webhook_ok_em' in (x.corpo ?? {}))], [200, true]);

console.log(`${ok} ok, ${falhas} falha(s)`);
if (falhas) process.exit(1);
