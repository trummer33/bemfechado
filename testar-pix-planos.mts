/**
 * Testes do pagamento de plano com Pix (sem rede, sem banco, sem segredo real).
 *   node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/testar-pix-planos.mts
 * 1) Regras puras (referência, conferência do pagamento, datas, plano vigente).
 * 2) Webhook real (app/api/webhook/mercadopago/route.ts) com o Mercado Pago e o Supabase simulados por fetch.
 */
import { createHmac } from 'node:crypto';

let ok = 0;
let falhas = 0;
function igual(nome: string, obtido: unknown, esperado: unknown) {
  if (JSON.stringify(obtido) === JSON.stringify(esperado)) ok++;
  else {
    falhas++;
    console.error(`FALHOU ${nome}: obtido ${JSON.stringify(obtido)} esperado ${JSON.stringify(esperado)}`);
  }
}

const EMP = '11111111-2222-4333-8444-555555555555';
const OUTRA = '99999999-2222-4333-8444-555555555555';
const PAG = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

// ---------------------------------------------------------------- regras puras
const pix = await import('../lib/pagamento-pix.ts');
const promo = await import('../lib/promo.ts');

const ref = pix.montarReferenciaPix(EMP, 'pro', 'mensal', PAG);
igual('ref formato', ref, `pix:${EMP}:pro:mensal:${PAG}`);
igual('ref leitura', pix.lerReferenciaPix(ref), { empresaId: EMP, plano: 'pro', periodo: 'mensal', pagamentoId: PAG });
igual('ref assinatura cartão não é pix', pix.lerReferenciaPix(`${EMP}:pro`), null);
igual('ref plano gratis', pix.lerReferenciaPix(`pix:${EMP}:gratis:mensal:${PAG}`), null);
igual('ref lixo', pix.lerReferenciaPix(`pix:${EMP}:pro:mensal:${PAG};drop`), null);

function mpPagamento(extra: Record<string, unknown> = {}) {
  return {
    id: 123456789,
    status: 'approved',
    status_detail: 'accredited',
    transaction_amount: 97,
    currency_id: 'BRL',
    payment_method_id: 'pix',
    payment_type_id: 'bank_transfer',
    external_reference: ref,
    date_approved: '2026-12-05T13:00:00.000-04:00',
    point_of_interaction: { transaction_data: { qr_code: '000201...6304ABCD', ticket_url: 'https://www.mercadopago.com.br/x' } },
    ...extra,
  };
}
const registro = { id: PAG, empresa_id: EMP, plano: 'pro', periodo: 'mensal', valor: 97, mp_payment_id: '123456789', status: 'pending' };

const lido = pix.lerPagamentoMp(mpPagamento());
igual('ler id', lido?.id, '123456789');
igual('ler qr', lido?.qrCode, '000201...6304ABCD');
igual('ler sem id', pix.lerPagamentoMp({ status: 'approved' }), null);
igual('ler id não numérico', pix.lerPagamentoMp({ id: 'abc' }), null);

const av = (extra: Record<string, unknown>, r: typeof registro | null = registro) => pix.avaliarPagamentoPix(pix.lerPagamentoMp(mpPagamento(extra))!, r);
igual('aprovado confere', av({}), { ok: true, status: 'approved' });
igual('valor string 97.00', av({ transaction_amount: '97.00' }), { ok: true, status: 'approved' });
igual('valor 96.99', av({ transaction_amount: 96.99 }), { ok: false, motivo: 'valor_diferente' });
igual('valor 970 (anual) em registro mensal', av({ transaction_amount: 970 }), { ok: false, motivo: 'valor_diferente' });
igual('moeda USD', av({ currency_id: 'USD' }), { ok: false, motivo: 'moeda_diferente' });
igual('cartão', av({ payment_method_id: 'visa', payment_type_id: 'credit_card' }), { ok: false, motivo: 'metodo_diferente' });
igual('sem registro', av({}, null), { ok: false, motivo: 'registro_nao_encontrado' });
igual('ref de outra empresa', av({ external_reference: pix.montarReferenciaPix(OUTRA, 'pro', 'mensal', PAG) }), { ok: false, motivo: 'empresa_diferente' });
igual('ref de outro plano', av({ external_reference: pix.montarReferenciaPix(EMP, 'multi_loja', 'mensal', PAG) }), { ok: false, motivo: 'plano_diferente' });
igual('ref de outro período', av({ external_reference: pix.montarReferenciaPix(EMP, 'pro', 'anual', PAG) }), { ok: false, motivo: 'plano_diferente' });
igual('id do MP diferente', av({ id: 555 }), { ok: false, motivo: 'id_diferente' });
igual('registro sem id do MP aceita', av({}, { ...registro, mp_payment_id: null }), { ok: true, status: 'approved' });
igual('pendente não confere valor', av({ status: 'pending', transaction_amount: 1 }), { ok: true, status: 'pending' });
igual('estorno', av({ status: 'refunded' }), { ok: true, status: 'refunded' });
igual('chargeback', av({ status: 'charged_back' }), { ok: true, status: 'charged_back' });
igual('mediação vira em análise', av({ status: 'in_mediation' }), { ok: true, status: 'in_process' });
igual('status estranho', av({ status: 'hacked' }), { ok: false, motivo: 'status_desconhecido' });
igual('sem referência', av({ external_reference: null }), { ok: false, motivo: 'referencia_invalida' });

igual('expiração formato', pix.dataExpiracaoMp(new Date('2026-12-05T17:00:00.000Z'), 60), '2026-12-05T15:00:00.000-03:00');
igual('dias restantes', pix.diasRestantes('2026-12-12T12:00:00.000Z', new Date('2026-12-05T12:00:00.000Z')), 7);
igual('dias restantes passado', pix.diasRestantes('2026-12-01T12:00:00.000Z', new Date('2026-12-05T12:00:00.000Z')), 0);
igual('dias periodo', pix.DIAS_PERIODO_PIX, { mensal: 30, anual: 365 });

const agora = new Date('2026-12-05T12:00:00.000Z');
const base = { plano: 'gratis' as const, assinatura_status: null, mp_preapproval_id: null, promo_ate: null, promo_plano: null };
igual('vigente sem nada', promo.planoVigente(base, agora).origem, 'gratis');
igual('vigente pix', promo.planoVigente({ ...base, plano_avulso: 'pro', plano_avulso_ate: '2027-01-04T12:00:00.000Z' }, agora), {
  plano: 'pro', origem: 'pix', promoAte: null, pagaAtiva: false, pixAte: '2027-01-04T12:00:00.000Z',
});
igual('pix vencido', promo.planoVigente({ ...base, plano_avulso: 'pro', plano_avulso_ate: '2026-12-01T12:00:00.000Z' }, agora).plano, 'gratis');
igual('cartão vence pix', promo.planoVigente({ ...base, plano: 'multi_loja', assinatura_status: 'authorized', mp_preapproval_id: 'x', plano_avulso: 'pro', plano_avulso_ate: '2027-01-04T12:00:00.000Z' }, agora).plano, 'multi_loja');
igual('pix vence cortesia', promo.planoVigente({ ...base, promo_ate: '2027-02-01T00:00:00.000Z', promo_plano: 'pro', plano_avulso: 'starter', plano_avulso_ate: '2027-01-04T12:00:00.000Z' }, agora).plano, 'starter');
igual('pix gratis ignorado', promo.planoVigente({ ...base, plano_avulso: 'gratis', plano_avulso_ate: '2027-01-04T12:00:00.000Z' }, agora).origem, 'gratis');
igual('texto pix longe', promo.textoPixAte('pro', '2027-01-04T15:00:00.000Z', agora), 'Profissional até 04/01/2027');
igual('texto pix perto', promo.textoPixAte('pro', '2026-12-08T12:00:00.000Z', agora), 'Renove: Profissional vence em 3 dias');
igual('texto pix hoje', promo.textoPixAte('starter', '2026-12-05T20:00:00.000Z', agora), 'Renove: Essencial vence hoje');

// ---------------------------------------------------------------- webhook com fetch simulado
const SEGREDO = 'segredo-de-teste-nao-real';
const SUPA = 'https://teste.supabase.co';
process.env.MP_WEBHOOK_SECRET = SEGREDO;
process.env.MP_ACCESS_TOKEN = 'TEST-token-falso';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-falso';
process.env.NEXT_PUBLIC_SUPABASE_URL = SUPA;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-falso';

type Chamada = { metodo: string; url: string; corpo: unknown };
let chamadas: Chamada[] = [];
let respostaMp: { status: number; corpo: unknown } = { status: 200, corpo: mpPagamento() };
let registroDb: Record<string, unknown> | null = { ...registro };
let resultadoRpc = 'aprovado';

globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
  const metodo = (init?.method ?? (entrada instanceof Request ? entrada.method : 'GET')).toUpperCase();
  let corpo: unknown = null;
  try {
    corpo = init?.body ? JSON.parse(String(init.body)) : null;
  } catch {
    corpo = init?.body ?? null;
  }
  chamadas.push({ metodo, url, corpo });
  const json = (status: number, d: unknown) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } });
  if (url.startsWith('https://api.mercadopago.com/v1/payments/')) return json(respostaMp.status, respostaMp.corpo);
  if (url.startsWith('https://api.mercadopago.com/preapproval/')) {
    return json(200, { id: 'pre123', status: 'authorized', external_reference: 'x', auto_recurring: { transaction_amount: 97, currency_id: 'BRL' } });
  }
  if (url.startsWith(`${SUPA}/rest/v1/pagamentos_plano`)) {
    const h = new Headers(init?.headers);
    const objeto = (h.get('accept') ?? '').includes('vnd.pgrst.object');
    if (objeto) return registroDb ? json(200, registroDb) : json(406, { code: 'PGRST116', message: 'no rows' });
    return json(200, registroDb ? [registroDb] : []);
  }
  if (url.startsWith(`${SUPA}/rest/v1/rpc/processar_pagamento_plano`)) return json(200, resultadoRpc);
  return json(404, { message: `sem simulação para ${metodo} ${url}` });
}) as typeof fetch;

const { POST } = await import('../app/api/webhook/mercadopago/route.ts');

function assinar(dataId: string, requestId: string, ts = '1733400000') {
  const v1 = createHmac('sha256', SEGREDO).update(`id:${dataId};request-id:${requestId};ts:${ts};`).digest('hex');
  return `ts=${ts},v1=${v1}`;
}

async function webhook(opcoes: { id?: string; idAssinado?: string; assinatura?: string | null; corpo?: unknown } = {}) {
  const id = opcoes.id ?? '123456789';
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'x-request-id': 'req-1' };
  const sig = opcoes.assinatura === undefined ? assinar(opcoes.idAssinado ?? id, 'req-1') : opcoes.assinatura;
  if (sig) headers['x-signature'] = sig;
  const req = new Request(`https://app.teste/api/webhook/mercadopago?data.id=${id}&type=payment`, {
    method: 'POST',
    headers,
    body: JSON.stringify(opcoes.corpo ?? { type: 'payment', action: 'payment.updated', data: { id } }),
  });
  chamadas = [];
  const res = await POST(req);
  return { status: res.status, corpo: (await res.json()) as Record<string, unknown> };
}
const rpc = () => chamadas.filter((c) => c.url.includes('/rpc/processar_pagamento_plano'));
const foiAoMp = () => chamadas.some((c) => c.url.startsWith('https://api.mercadopago.com/'));

function reset() {
  respostaMp = { status: 200, corpo: mpPagamento() };
  registroDb = { ...registro };
  resultadoRpc = 'aprovado';
}

reset();
let r = await webhook({ assinatura: null });
igual('W1 sem assinatura: reconsulta a API e aplica o que ela diz', [r.status, r.corpo.assinada, r.corpo.resultado], [200, false, 'pix: aprovado']);
igual('W1 buscou na API', foiAoMp(), true);

reset();
respostaMp = { status: 200, corpo: mpPagamento({ status: 'pending' }) };
r = await webhook({ assinatura: null, corpo: { type: 'payment', data: { id: '123456789', status: 'refunded' } } });
igual('W1b sem assinatura: corpo é ignorado, vale a API', (rpc()[0]?.corpo as Record<string, unknown>)?.p_status, 'pending');

reset();
r = await webhook({ assinatura: 'ts=1,v1=' + '0'.repeat(64) });
igual('W2 assinatura falsa vira aviso não assinado', [r.status, r.corpo.assinada], [200, false]);

r = await webhook({ idAssinado: '999' });
igual('W3 id da URL diferente do assinado = não assinado', [r.status, r.corpo.assinada], [200, false]);

reset();
r = await webhook();
igual('W3b assinatura válida', [r.status, r.corpo.assinada], [200, true]);

reset();
r = await webhook();
igual('W4 aprovado 200', r.status, 200);
igual('W4 resultado', r.corpo.resultado, 'pix: aprovado');
igual('W4 rpc chamado 1x', rpc().length, 1);
igual('W4 rpc args', rpc()[0]?.corpo, {
  p_pagamento: PAG, p_mp_payment_id: '123456789', p_status: 'approved', p_valor: 97, p_moeda: 'BRL', p_metodo: 'pix',
});
igual('W4 buscou o pagamento na API com GET', chamadas.find((c) => c.url.includes('/v1/payments/123456789'))?.metodo, 'GET');

reset();
respostaMp = { status: 200, corpo: mpPagamento({ transaction_amount: 1 }) };
r = await webhook();
igual('W5 valor errado não libera', [r.status, r.corpo.resultado, rpc().length], [200, 'ignorado: valor_diferente', 0]);

reset();
respostaMp = { status: 200, corpo: mpPagamento({ status: 'pending' }) };
r = await webhook({ corpo: { type: 'payment', data: { id: '123456789', status: 'approved', transaction_amount: 97 } } });
igual('W6 corpo diz aprovado mas MP diz pendente', rpc()[0] && (rpc()[0].corpo as Record<string, unknown>).p_status, 'pending');

reset();
registroDb = { ...registro, empresa_id: OUTRA };
r = await webhook();
igual('W7 registro de outra empresa', [r.corpo.resultado, rpc().length], ['ignorado: empresa_diferente', 0]);

reset();
registroDb = null;
r = await webhook();
igual('W8 registro inexistente', [r.status, r.corpo.resultado, rpc().length], [200, 'ignorado: registro_nao_encontrado', 0]);

reset();
respostaMp = { status: 200, corpo: mpPagamento({ payment_method_id: 'master', payment_type_id: 'credit_card' }) };
r = await webhook();
igual('W9 cartão com ref Pix não libera', [r.corpo.resultado, rpc().length], ['ignorado: metodo_diferente', 0]);

reset();
respostaMp = { status: 500, corpo: { message: 'erro' } };
r = await webhook();
igual('W10 MP fora do ar devolve 500 (MP tenta de novo)', r.status, 500);

reset();
respostaMp = { status: 200, corpo: mpPagamento({ external_reference: 'pedido-qualquer' }) };
r = await webhook();
igual('W11 pagamento que não é nosso', [r.status, r.corpo.resultado, chamadas.some((c) => c.url.startsWith(SUPA))], [200, 'ignorado: não é de assinatura', false]);

reset();
respostaMp = { status: 200, corpo: mpPagamento({ external_reference: `${EMP}:pro`, metadata: { preapproval_id: 'pre123' } }) };
r = await webhook();
igual('W12 pagamento de assinatura segue o fluxo do cartão', chamadas.some((c) => c.url.startsWith('https://api.mercadopago.com/preapproval/pre123')), true);
igual('W12 sem rpc do Pix', rpc().length, 0);

reset();
resultadoRpc = 'ja_aprovado';
r = await webhook();
igual('W13 repetido é idempotente', [r.status, r.corpo.resultado], [200, 'pix: ja_aprovado']);

reset();
respostaMp = { status: 200, corpo: mpPagamento({ status: 'refunded' }) };
r = await webhook();
igual('W14 estorno chega ao banco', (rpc()[0]?.corpo as Record<string, unknown>)?.p_status, 'refunded');

r = await webhook({ id: 'abc-def' });
igual('W15 id não numérico ignorado sem chamar o MP de pagamentos', [r.status, chamadas.some((c) => c.url.includes('/v1/payments/'))], [200, false]);

// ---------------------------------------------------------------- estorno pelo Feed/IPN (sem assinatura) e reconciliação
async function ipn(id: string, topic = 'payment', ip = '10.0.0.1') {
  const req = new Request(`https://app.teste/api/webhook/mercadopago?id=${id}&topic=${topic}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify({ resource: id, topic }),
  });
  chamadas = [];
  const res = await POST(req);
  return { status: res.status, corpo: (await res.json()) as Record<string, unknown> };
}
reset();
respostaMp = { status: 200, corpo: mpPagamento({ status: 'refunded' }) };
resultadoRpc = 'estornado';
r = await ipn('123456789');
igual('R1 IPN sem assinatura de estorno aplica o estorno da API', [r.status, (rpc()[0]?.corpo as Record<string, unknown>)?.p_status, r.corpo.resultado], [200, 'refunded', 'pix: estornado']);

reset();
r = await ipn('987', 'merchant_order');
igual('R2 merchant_order ignorado sem chamar o MP', [r.status, foiAoMp()], [200, false]);

reset();
r = await ipn('12abc');
igual('R3 id de pagamento não numérico não vai ao MP', [r.status, foiAoMp()], [200, false]);

reset();
let ultimo = 0;
for (let i = 0; i < 125; i++) ultimo = (await ipn('123456789', 'payment', '10.9.9.9')).status;
igual('R4 avisos sem assinatura têm limite por IP', ultimo, 429);
reset();
igual('R4b assinados não entram no limite', (await webhook()).status, 200);

const regras = await import('../lib/webhook-mp-regras.ts');
const u = (q: string) => new URL(`https://x/api?${q}`);
igual('N1 webhook v1', regras.lerNotificacaoMp(u('data.id=ABC&type=payment'), {}), { dataId: 'abc', tipo: 'payment', idAssinado: 'abc' });
igual('N2 IPN feed', regras.lerNotificacaoMp(u('id=55&topic=payment'), { resource: '55', topic: 'payment' }), { dataId: '55', tipo: 'payment', idAssinado: null });
igual('N3 resource URL', regras.lerNotificacaoMp(u(''), { resource: 'https://api.mercadolibre.com/collections/notifications/77', topic: 'payment' }), { dataId: '77', tipo: 'payment', idAssinado: null });
igual('N4 corpo data.id', regras.lerNotificacaoMp(u('type=payment'), { data: { id: 88 } }), { dataId: '88', tipo: 'payment', idAssinado: '88' });
igual('N5 idValido', [regras.idValido('payment', '123'), regras.idValido('payment', '12a'), regras.idValido('subscription_preapproval', 'abc123')], [true, false, true]);

const { reconciliarPixAprovados } = await import('../lib/pagamento-pix-sync.ts');
reset();
registroDb = { ...registro, status: 'approved' };
chamadas = [];
let rec = await reconciliarPixAprovados(async () => ({ ...(await import('../lib/pagamento-pix.ts')).lerPagamentoMp(mpPagamento({ status: 'refunded' }))! }));
igual('C1 reconciliação aplica estorno', [rec.conferidos, rec.alterados, (rpc()[0]?.corpo as Record<string, unknown>)?.p_status], [1, 1, 'refunded']);
igual('C1 lista só aprovados', chamadas.some((c) => c.url.includes('status=eq.approved')), true);
reset();
registroDb = { ...registro, status: 'approved' };
chamadas = [];
rec = await reconciliarPixAprovados(async () => ({ ...(await import('../lib/pagamento-pix.ts')).lerPagamentoMp(mpPagamento())! }));
igual('C2 ainda aprovado: não mexe', [rec.conferidos, rec.alterados, rpc().length], [1, 0, 0]);
reset();
registroDb = { ...registro, status: 'approved' };
rec = await reconciliarPixAprovados(async () => {
  throw new Error('MP fora');
});
igual('C3 falha do MP é contada, não derruba', [rec.falhas, rec.alterados], [1, 0]);

// Nenhuma chamada ao MP pode levar o token em lugar diferente do header Authorization.
igual('W16 token não vai na URL', chamadas.every((c) => !c.url.includes('TEST-token-falso')), true);

console.log(`${ok} ok, ${falhas} falha(s)`);
if (falhas) process.exit(1);
