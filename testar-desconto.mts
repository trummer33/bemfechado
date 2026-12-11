// Testes da lógica do desconto por CNPJ. Uso: node scripts/testar-desconto.mts  (Node 22.18+ ou 24)
import { cnpjValido, formatarCnpj, somenteDigitos } from '../lib/cnpj.ts';
import {
  avaliarElegibilidade, decidirDesconto, type DadosReceita,
} from '../lib/desconto.ts';
import {
  equivalenteMensal, precoAnual, precoComDesconto, precoDoPeriodo, precoFinal,
  valorDeAssinaturaAceito, PRECO_MENSAL, PRECOS_ANTIGOS,
} from '../lib/precos.ts';
import { consultarCnpj, ErroConsultaCnpj } from '../lib/cnpj-receita.ts';

let ok = 0, falhas = 0;
function t(nome: string, cond: boolean, extra = '') {
  if (cond) { ok += 1; console.log('  OK    ' + nome); } else { falhas += 1; console.log('  FALHA ' + nome + ' ' + extra); }
}

console.log('1) CNPJ: dígitos verificadores');
t('33.000.167/0001-01 (Petrobras) valido', cnpjValido('33.000.167/0001-01'));
t('00.000.000/0001-91 (Banco do Brasil) valido', cnpjValido('00000000000191'));
t('11.222.333/0001-81 valido', cnpjValido('11222333000181'));
t('dígito verificador errado invalido', !cnpjValido('33.000.167/0001-02'));
t('sequência repetida invalida', !cnpjValido('11111111111111') && !cnpjValido('00000000000000'));
t('13 dígitos invalido', !cnpjValido('3300016700010'));
t('15 dígitos invalido', !cnpjValido('330001670001011'));
t('texto invalido', !cnpjValido('abc') && !cnpjValido(''));
t('máscara progressiva', formatarCnpj('33000167000101') === '33.000.167/0001-01' && formatarCnpj('3300') === '33.00');
t('somenteDigitos', somenteDigitos('33.000.167/0001-01') === '33000167000101');

console.log('2) Preço com 20% (centavos) — preços novos (47/97/197) e anual');
t('47 -> 37,60', precoComDesconto(47) === 37.6, String(precoComDesconto(47)));
t('97 -> 77,60', precoComDesconto(97) === 77.6, String(precoComDesconto(97)));
t('197 -> 157,60', precoComDesconto(197) === 157.6, String(precoComDesconto(197)));
t('anual 470/970/1970 -> 376/776/1576', precoComDesconto(470) === 376 && precoComDesconto(970) === 776 && precoComDesconto(1970) === 1576);
t('conta antiga 147 -> 117,60 (ainda válida na fórmula)', precoComDesconto(147) === 117.6);
t('aprovado usa o desconto', precoFinal(47, 'aprovado') === 37.6 && precoFinal(97, 'aprovado') === 77.6 && precoFinal(197, 'aprovado') === 157.6);
t('pendente/negado/nulo/lixo pagam o preço cheio', [precoFinal(47,'pendente'), precoFinal(47,'negado'), precoFinal(47,null), precoFinal(47,undefined), precoFinal(47,'APROVADO'), precoFinal(47,'aprovado ')].every((v) => v === 47));
t('anual = 10 meses (470/970/1970)', precoAnual(47) === 470 && precoAnual(97) === 970 && precoAnual(197) === 1970);
t('anual com desconto (376/776/1576)', precoFinal(precoAnual(47), 'aprovado') === 376 && precoFinal(precoAnual(97), 'aprovado') === 776 && precoFinal(precoAnual(197), 'aprovado') === 1576);
t('precoDoPeriodo mensal/anual', precoDoPeriodo(47, 'mensal') === 47 && precoDoPeriodo(47, 'anual') === 470);
t('equivale ao mês (470/12 = 39,17; 970/12 = 80,83)', equivalenteMensal(470) === 39.17 && equivalenteMensal(970) === 80.83, String(equivalenteMensal(470)));
t('equivale ao mês com desconto (376/12 = 31,33)', equivalenteMensal(376) === 31.33, String(equivalenteMensal(376)));
t('catálogo novo: Essencial 47, Profissional 97, Equipe 197', PRECO_MENSAL.starter === 47 && PRECO_MENSAL.pro === 97 && PRECO_MENSAL.multi_loja === 197);
// Simula o que o checkout calcula (servidor): mensal/anual x desconto, para os 3 planos.
const esperado: Record<string, [number, number, number, number]> = {
  starter: [47, 37.6, 470, 376], pro: [97, 77.6, 970, 776], multi_loja: [197, 157.6, 1970, 1576],
};
for (const [id, [m, md, a, ad]] of Object.entries(esperado)) {
  const p = PRECO_MENSAL[id as keyof typeof PRECO_MENSAL];
  t(`checkout ${id}: ${m} / ${md} / ${a} / ${ad}`,
    precoFinal(precoDoPeriodo(p, 'mensal'), null) === m && precoFinal(precoDoPeriodo(p, 'mensal'), 'aprovado') === md &&
    precoFinal(precoDoPeriodo(p, 'anual'), null) === a && precoFinal(precoDoPeriodo(p, 'anual'), 'aprovado') === ad);
}

console.log('3) Conferência do valor no webhook/sincronização (preços novos + todos os antigos)');
const S = PRECO_MENSAL.starter, P = PRECO_MENSAL.pro, M = PRECO_MENSAL.multi_loja;
t('novo mensal aceito sem desconto (47/97/197)', valorDeAssinaturaAceito(47, S, null, 'starter') && valorDeAssinaturaAceito(97, P, null, 'pro') && valorDeAssinaturaAceito(197, M, null, 'multi_loja'));
t('novo anual aceito sem desconto (470/970/1970)', valorDeAssinaturaAceito(470, S, null, 'starter') && valorDeAssinaturaAceito(970, P, null, 'pro') && valorDeAssinaturaAceito(1970, M, null, 'multi_loja'));
t('novo com desconto aceito se aprovado (37,60/77,60/157,60)', valorDeAssinaturaAceito(37.6, S, 'aprovado', 'starter') && valorDeAssinaturaAceito(77.6, P, 'aprovado', 'pro') && valorDeAssinaturaAceito(157.6, M, 'aprovado', 'multi_loja'));
t('novo anual com desconto aceito (376/776/1576)', valorDeAssinaturaAceito(376, S, 'aprovado', 'starter') && valorDeAssinaturaAceito(776, P, 'aprovado', 'pro') && valorDeAssinaturaAceito(1576, M, 'aprovado', 'multi_loja'));
t('37,60 recusado se pendente/negado/sem status', !valorDeAssinaturaAceito(37.6, S, 'pendente', 'starter') && !valorDeAssinaturaAceito(37.6, S, 'negado', 'starter') && !valorDeAssinaturaAceito(37.6, S, null, 'starter'));
t('77,60 no Profissional recusado sem desconto aprovado', !valorDeAssinaturaAceito(77.6, P, null, 'pro') && !valorDeAssinaturaAceito(77.6, P, 'pendente', 'pro'));
t('157,60 na Equipe recusado sem desconto aprovado', !valorDeAssinaturaAceito(157.6, M, null, 'multi_loja'));
t('valor menor que o desconto recusado mesmo aprovado', !valorDeAssinaturaAceito(30, S, 'aprovado', 'starter') && !valorDeAssinaturaAceito(70, P, 'aprovado', 'pro') && !valorDeAssinaturaAceito(150, M, 'aprovado', 'multi_loja'));
t('valor nulo/NaN/infinito recusado', !valorDeAssinaturaAceito(null, S, 'aprovado', 'starter') && !valorDeAssinaturaAceito(NaN, S, 'aprovado', 'starter') && !valorDeAssinaturaAceito(Infinity - Infinity, S, null, 'starter'));
t('desconto de um plano não vale para outro (37,60 no Profissional)', !valorDeAssinaturaAceito(37.6, P, 'aprovado', 'pro'));
t('Essencial 47 não libera o Profissional (47 < 97)', !valorDeAssinaturaAceito(47, P, null, 'pro'));
t('Profissional 97 não libera a Equipe (97 < 197)', !valorDeAssinaturaAceito(97, M, 'aprovado', 'multi_loja'));
// Assinantes antigos: TODOS os valores já cobrados continuam aceitos no mesmo plano.
const antigos: Record<'starter' | 'pro' | 'multi_loja', number[]> = {
  starter: [147, 117.6, 97, 77.6, 970, 776],
  pro: [297, 237.6, 197, 157.6, 1970, 1576],
  multi_loja: [497, 397.6, 297, 237.6, 2970, 2376],
};
for (const [id, valores] of Object.entries(antigos) as [keyof typeof antigos, number[]][]) {
  const preco = PRECO_MENSAL[id];
  for (const v of valores) {
    for (const st of [null, 'pendente', 'negado', 'aprovado'] as const) {
      t(`antigo ${id} ${v} aceito (desconto ${st ?? 'nulo'})`, valorDeAssinaturaAceito(v, preco, st, id));
    }
    t(`antigo ${id} ${v} está na lista PRECOS_ANTIGOS`, PRECOS_ANTIGOS[id].includes(v));
  }
}
t('antigo do Essencial 77,60 não vale para a Equipe', !valorDeAssinaturaAceito(77.6, M, 'aprovado', 'multi_loja'));
t('sem planoId, deduz o plano pelo preço (47 -> starter)', valorDeAssinaturaAceito(117.6, S, null, null));
const REF_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):(starter|pro|multi_loja)(?::(mensal|anual))?$/i;
function lerRef(ref: string) {
  const m = REF_RE.exec(ref);
  return m ? { plano: m[2], periodo: m[3] === 'anual' ? 'anual' : 'mensal' } : null;
}
t('referência mensal (formato antigo) é mensal', lerRef('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee:pro')?.periodo === 'mensal');
t('referência anual', lerRef('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee:pro:anual')?.periodo === 'anual');
t('referência inválida', lerRef('lixo') === null);

console.log('4) Elegibilidade (Receita)');
const base: DadosReceita = { razaoSocial: 'EMPRESA GRANDE SA', situacao: 'ATIVA', porte: 'DEMAIS', email: 'fiscal@empresagrande.com.br' };
t('ATIVA + DEMAIS elegivel', avaliarElegibilidade(base).ok);
t('"Ativa"/"Demais" (cnpj.ws) elegivel', avaliarElegibilidade({ ...base, situacao: 'Ativa', porte: 'Demais' }).ok);
t('MICRO EMPRESA nao elegivel (porte)', JSON.stringify(avaliarElegibilidade({ ...base, porte: 'MICRO EMPRESA' })) === '{"ok":false,"motivo":"porte"}');
t('EMPRESA DE PEQUENO PORTE (EPP) nao elegivel', !avaliarElegibilidade({ ...base, porte: 'EMPRESA DE PEQUENO PORTE' }).ok);
t('NAO INFORMADO nao elegivel', !avaliarElegibilidade({ ...base, porte: 'NÃO INFORMADO' }).ok);
t('BAIXADA nao elegivel (inativa)', JSON.stringify(avaliarElegibilidade({ ...base, situacao: 'BAIXADA' })) === '{"ok":false,"motivo":"inativa"}');
t('SUSPENSA / INAPTA nao elegiveis', !avaliarElegibilidade({ ...base, situacao: 'SUSPENSA' }).ok && !avaliarElegibilidade({ ...base, situacao: 'INAPTA' }).ok);

console.log('5) Aprovação automática x pendente (e-mail)');
const d = (e: string, conf = true, r: DadosReceita = base) => decidirDesconto(r, e, conf);
t('e-mail da conta igual ao da Receita -> aprovado', d('fiscal@empresagrande.com.br').status === 'aprovado');
t('igual com maiúsculas e espaços -> aprovado', d('  FISCAL@EmpresaGrande.com.br ').status === 'aprovado');
t('mesmo domínio corporativo -> aprovado', d('maria@empresagrande.com.br').motivo === 'dominio_igual');
t('domínio diferente -> pendente', d('maria@outraempresa.com.br').status === 'pendente');
t('domínio parecido (empresagrande.com) -> pendente', d('maria@empresagrande.com').status === 'pendente');
t('subdomínio (x.empresagrande.com.br) -> pendente (regra conservadora)', d('maria@mail.empresagrande.com.br').status === 'pendente');
t('conta gmail, Receita corporativa -> pendente', d('maria@gmail.com').status === 'pendente');
const gm: DadosReceita = { ...base, email: 'contato@gmail.com' };
t('Receita com gmail: outro gmail NAO aprova pelo domínio', d('outra@gmail.com', true, gm).status === 'pendente');
t('Receita com gmail: e-mail exatamente igual aprova', d('contato@gmail.com', true, gm).status === 'aprovado');
t('Receita sem e-mail -> pendente', d('maria@empresagrande.com.br', true, { ...base, email: null }).motivo === 'sem_email_receita');
t('e-mail da conta NAO confirmado -> pendente mesmo igual', d('fiscal@empresagrande.com.br', false).motivo === 'email_nao_confirmado');
t('e-mail da Receita inválido -> pendente', d('maria@empresagrande.com.br', true, { ...base, email: 'sem-arroba' }).status === 'pendente');

console.log('6) Consulta (fetch simulado): mapeamento, e-mail extra, reserva e erros');
const realFetch = globalThis.fetch;
const J = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const CN = '33000167000101';
const brasil = (over: object = {}) => ({ cnpj: CN, razao_social: 'PETROLEO BRASILEIRO S A PETROBRAS', descricao_situacao_cadastral: 'ATIVA', porte: 'DEMAIS', email: null, ...over });
const ws = (over: object = {}, est: object = {}) => ({ razao_social: 'PETROLEO BRASILEIRO S A PETROBRAS', porte: { id: '05', descricao: 'Demais' }, estabelecimento: { cnpj: CN, situacao_cadastral: 'Ativa', email: 'cc-rfisc@petrobras.com.br', ...est }, ...over });
function mock(fn: (url: string) => Response | Promise<Response>) { globalThis.fetch = (async (u: unknown) => fn(String(u))) as typeof fetch; }
const eBrasil = (u: string) => u.includes('brasilapi.com.br');

mock((u) => (eBrasil(u) ? J(200, brasil({ email: 'a@b.com.br' })) : J(500, {})));
let r = await consultarCnpj(CN);
t('BrasilAPI ok com e-mail', r.email === 'a@b.com.br' && r.porte === 'DEMAIS' && r.situacao === 'ATIVA');
mock((u) => (eBrasil(u) ? J(200, brasil()) : J(200, ws())));
r = await consultarCnpj(CN);
t('BrasilAPI sem e-mail: pega o e-mail na cnpj.ws', r.email === 'cc-rfisc@petrobras.com.br' && r.razaoSocial.startsWith('PETROLEO'));
mock((u) => (eBrasil(u) ? J(200, brasil()) : J(429, {})));
r = await consultarCnpj(CN);
t('BrasilAPI sem e-mail e cnpj.ws limitada: segue sem e-mail (vai a pendente)', r.email === null && r.porte === 'DEMAIS');
mock((u) => (eBrasil(u) ? J(503, {}) : J(200, ws())));
r = await consultarCnpj(CN);
t('BrasilAPI fora do ar (503): usa a cnpj.ws', r.porte === 'Demais' && r.situacao === 'Ativa' && avaliarElegibilidade(r).ok);
mock((u) => { if (eBrasil(u)) throw new Error('timeout'); return J(200, ws()); });
r = await consultarCnpj(CN);
t('BrasilAPI com timeout/rede: usa a cnpj.ws', r.razaoSocial.length > 0);
mock((u) => (eBrasil(u) ? J(200, brasil({ cnpj: '11222333000181' })) : J(200, ws())));
r = await consultarCnpj(CN);
t('BrasilAPI devolve outro CNPJ: ignora e usa a reserva', r.email === 'cc-rfisc@petrobras.com.br');
mock((u) => (eBrasil(u) ? J(200, brasil({ porte: 'MICRO EMPRESA' })) : J(200, ws({ porte: { descricao: 'Micro Empresa' } }))));
r = await consultarCnpj(CN);
t('porte pequeno (ME) volta e NAO é elegível', r.porte === 'MICRO EMPRESA' && !avaliarElegibilidade(r).ok);
mock(() => J(503, {}));
let err: unknown = null; try { await consultarCnpj(CN); } catch (e) { err = e; }
t('as duas fora do ar -> indisponivel', err instanceof ErroConsultaCnpj && err.tipo === 'indisponivel');
mock(() => J(404, { message: 'nao existe' }));
err = null; try { await consultarCnpj(CN); } catch (e) { err = e; }
t('404 nas duas -> nao_encontrado', err instanceof ErroConsultaCnpj && err.tipo === 'nao_encontrado');
mock((u) => (eBrasil(u) ? J(200, { lixo: true }) : J(200, { lixo: true })));
err = null; try { await consultarCnpj(CN); } catch (e) { err = e; }
t('resposta fora do formato -> erro (nunca aprova no escuro)', err instanceof ErroConsultaCnpj);
err = null; try { await consultarCnpj('123'); } catch (e) { err = e; }
t('CNPJ nao numérico de 14 dígitos é recusado antes de chamar a rede', err instanceof ErroConsultaCnpj);

console.log('7) Consulta REAL (BrasilAPI + cnpj.ws)');
globalThis.fetch = realFetch;
try {
  const real = await consultarCnpj('33000167000101');
  t('Petrobras: ATIVA + DEMAIS + elegivel', avaliarElegibilidade(real).ok, JSON.stringify({ s: real.situacao, p: real.porte }));
  t('Petrobras: e-mail da Receita presente (via cnpj.ws)', typeof real.email === 'string' && real.email.includes('@'), String(real.email));
  const dec = decidirDesconto(real, 'alguem@gmail.com', true);
  t('Petrobras + conta gmail -> pendente', dec.status === 'pendente');
  const dom = real.email ? real.email.slice(real.email.indexOf('@') + 1) : '';
  t('Petrobras + conta do mesmo dominio da Receita -> aprovado', decidirDesconto(real, 'fulano@' + dom, true).status === 'aprovado');
} catch (e) { t('consulta real da Petrobras', false, String(e)); }
try {
  await consultarCnpj('99999999000949');
  t('CNPJ com dígitos válidos mas inexistente -> erro', false, 'nao deu erro');
} catch (e) { t('CNPJ valido porem inexistente -> nao_encontrado', e instanceof ErroConsultaCnpj && e.tipo === 'nao_encontrado', String(e)); }

console.log(`\nResultado: ${ok} ok, ${falhas} falhas`);
process.exit(falhas === 0 ? 0 : 1);