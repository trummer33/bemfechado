/**
 * Testes do portão e do resumo da página /admin (sem rede, sem banco).
 *   node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/testar-admin.mts
 */
import { readFileSync } from 'node:fs';
import {
  dataHoraAdmin,
  dataAdmin,
  filtrarLinhas,
  horaAdmin,
  selosDoPlano,
  tempoRelativo,
  emailEhAdmin,
  lerTudo,
  listaAdmins,
  montarResumo,
  usuarioEhAdmin,
  type EmpresaAdmin,
} from '@/lib/admin/regras';
import {
  detectarTravados,
  funilAtivacao,
  idCurto,
  idEmpresaValido,
  montarOrcamentos,
  textoChamar,
  type LinhaOrcamento,
} from '@/lib/admin/detalhe';
import type { LinhaAdmin } from '@/lib/admin/regras';

let ok = 0;
let falhas = 0;
function igual(nome: string, obtido: unknown, esperado: unknown) {
  if (JSON.stringify(obtido) === JSON.stringify(esperado)) ok++;
  else {
    falhas++;
    console.error(`FALHOU ${nome}: obtido ${JSON.stringify(obtido)} esperado ${JSON.stringify(esperado)}`);
  }
}

// ---- lista de admins
igual('lista vazia', listaAdmins(undefined), []);
igual('lista string vazia', listaAdmins(''), []);
igual('lista normaliza', listaAdmins(' Dono@Exemplo.com , outro@x.com;dono@exemplo.com  '), ['dono@exemplo.com', 'outro@x.com']);
igual('lista ignora lixo', listaAdmins(', , abc, @'), []);

// ---- portão por e-mail
const ADM = 'dono@exemplo.com,socio@exemplo.com';
igual('admin entra', emailEhAdmin('dono@exemplo.com', ADM), true);
igual('maiúsculas/espaços', emailEhAdmin('  DONO@Exemplo.COM ', ADM), true);
igual('outro e-mail não', emailEhAdmin('intruso@exemplo.com', ADM), false);
igual('sufixo não', emailEhAdmin('xdono@exemplo.com', ADM), false);
igual('prefixo não', emailEhAdmin('dono@exemplo.com.br', ADM), false);
igual('sem e-mail não', emailEhAdmin(null, ADM), false);
igual('env ausente não', emailEhAdmin('dono@exemplo.com', undefined), false);
igual('env vazia não', emailEhAdmin('dono@exemplo.com', '  '), false);
igual('não confirmado não', emailEhAdmin('dono@exemplo.com', ADM, false), false);
igual('lista com e-mail vazio não libera vazio', emailEhAdmin('', ',,'), false);

// ---- portão por usuário (o que a página usa)
igual('deslogado (null) não', usuarioEhAdmin(null, ADM), false);
igual('deslogado (undefined) não', usuarioEhAdmin(undefined, ADM), false);
igual('usuário sem e-mail não', usuarioEhAdmin({ email: null, email_confirmed_at: '2026-01-01' }, ADM), false);
igual('usuário admin confirmado', usuarioEhAdmin({ email: 'socio@exemplo.com', email_confirmed_at: '2026-01-01T00:00:00Z' }, ADM), true);
igual('usuário admin via confirmed_at', usuarioEhAdmin({ email: 'socio@exemplo.com', confirmed_at: '2026-01-01T00:00:00Z' }, ADM), true);
igual('usuário admin sem confirmação não', usuarioEhAdmin({ email: 'socio@exemplo.com' }, ADM), false);
igual('usuário comum não', usuarioEhAdmin({ email: 'cliente@loja.com', email_confirmed_at: '2026-01-01' }, ADM), false);

// ---- página: portão no servidor, notFound, noindex, nada de client
const pagina = readFileSync(new URL('../app/admin/page.tsx', import.meta.url), 'utf8');
igual('página sem "use client"', /['"]use client['"]/.test(pagina), false);
igual('página chama notFound antes dos dados', pagina.indexOf('notFound()') > 0 && pagina.indexOf('notFound()') < pagina.indexOf('carregarResumoAdmin()'), true);
igual('página noindex', /index:\s*false/.test(pagina), true);
igual('página dinâmica', pagina.includes("dynamic = 'force-dynamic'"), true);
const servidor = readFileSync(new URL('../lib/admin/servidor.ts', import.meta.url), 'utf8');
igual('servidor sem escrita', /\.(insert|update|upsert|delete|rpc)\(/.test(servidor), false);
igual('servidor usa getUser (valida no Auth)', servidor.includes('auth.getUser()'), true);
const robots = readFileSync(new URL('../app/robots.ts', import.meta.url), 'utf8');
igual('robots bloqueia /admin', robots.includes("'/admin'"), true);

// ---- resumo
const agora = new Date('2026-12-05T18:00:00Z');
const base = {
  whatsapp_comercial: null, cidade: null, segmento: null, ramo: null, assinatura_status: null, mp_preapproval_id: null,
  promo_ate: null, promo_plano: null, plano_avulso: null, plano_avulso_ate: null,
} as const;
const empresas: EmpresaAdmin[] = [
  { ...base, id: 'a', nome: 'Cartão', plano: 'pro', assinatura_status: 'authorized', mp_preapproval_id: 'pre1', created_at: '2026-12-04T12:00:00Z', cidade: 'Campo Grande', segmento: 'Pintura' },
  { ...base, id: 'b', nome: 'Pix', plano: 'gratis', plano_avulso: 'starter', plano_avulso_ate: '2027-01-04T00:00:00Z', created_at: '2026-11-01T12:00:00Z' },
  { ...base, id: 'c', nome: 'Promo', plano: 'gratis', promo_plano: 'pro', promo_ate: '2027-01-01T00:00:00Z', created_at: '2026-12-01T12:00:00Z' },
  { ...base, id: 'd', nome: 'Grátis', plano: 'gratis', plano_avulso: 'pro', plano_avulso_ate: '2026-12-01T00:00:00Z', created_at: '2026-10-01T12:00:00Z' },
];
const orcamentos = [
  { id: 'o1', empresa_id: 'a', created_at: '2026-12-05T10:00:00Z' },
  { id: 'o2', empresa_id: 'a', created_at: '2026-11-20T10:00:00Z' },
  { id: 'o3', empresa_id: 'b', created_at: '2026-12-02T10:00:00Z' },
];
const followups = [{ orcamento_id: 'o1' }, { orcamento_id: 'o1' }, { orcamento_id: 'o3' }, { orcamento_id: 'orfao' }];
const membros = [
  { empresa_id: 'a', user_id: 'u1', papel: 'dono' },
  { empresa_id: 'a', user_id: 'u9', papel: 'vendedor' },
  { empresa_id: 'b', user_id: 'u2', papel: 'dono' },
];
const emails = new Map([['u1', 'a@x.com'], ['u2', 'b@x.com'], ['u9', 'v@x.com']]);
const r = montarResumo(empresas, orcamentos, followups, membros, emails, agora);
igual('total empresas', r.empresas, 4);
igual('cadastros 7d', r.cadastros7d, 2);
igual('pagantes por plano (promo e Pix vencido não contam)', r.pagantesPorPlano, { starter: 1, pro: 1, multi_loja: 0 });
igual('pagantes total', r.pagantesTotal, 2);
igual('orçamentos 7d', r.orcamentos7d, 2);
igual('orçamentos total', r.orcamentosTotal, 3);
const la = r.linhas.find((l) => l.id === 'a')!;
igual('linha cartão', [la.planoTexto, la.origem, la.emailDono, la.orcamentos, la.ultimoOrcamento, la.followups, la.cidade, la.segmento], ['Profissional', 'pago', 'a@x.com', 2, '2026-12-05T10:00:00Z', 2, 'Campo Grande', 'Pintura']);
const lb = r.linhas.find((l) => l.id === 'b')!;
igual('linha Pix', [lb.planoTexto, lb.origem, lb.pixAte, lb.followups], ['Essencial', 'pix', '2027-01-04T00:00:00Z', 1]);
const lc = r.linhas.find((l) => l.id === 'c')!;
igual('linha promo', [lc.planoTexto, lc.origem, lc.emailDono, lc.orcamentos], ['Profissional', 'promo', null, 0]);
const ld = r.linhas.find((l) => l.id === 'd')!;
igual('linha Pix vencido = grátis', [ld.planoTexto, ld.origem], ['Grátis', 'gratis']);
igual('ordem: mais nova primeiro', r.linhas.map((l) => l.id), ['a', 'c', 'b', 'd']);
igual('data em Campo Grande', dataHoraAdmin('2026-12-05T18:03:00Z'), '05/12/2026, 14:03');
igual('data nula', dataHoraAdmin(null), '—');

// ---- regressão digest 3722646763: uma tabela sem permissão NÃO derruba a página
const negado = await lerTudo<{ x: number }>('usuarios_empresa', async () => ({ data: null, error: { code: '42501', message: 'permission denied' } }));
igual('lerTudo com 42501 não lança e avisa', [negado.dados.length, negado.erro], [0, 'Não foi possível ler usuarios_empresa (42501).']);
const lancou = await lerTudo<{ x: number }>('orcamentos', async () => { throw new Error('rede'); });
igual('lerTudo com exceção não lança', [lancou.dados.length, lancou.erro], [0, 'Não foi possível ler orcamentos.']);
let chamadas = 0;
const paginado = await lerTudo<number>('t', async (de) => { chamadas++; return { data: de === 0 ? Array.from({ length: 1000 }, (_, i) => i) : [1, 2], error: null }; });
igual('lerTudo pagina', [paginado.dados.length, paginado.erro, chamadas], [1002, null, 2]);
const semDonos = montarResumo(empresas, orcamentos, followups, [], new Map(), agora);
igual('sem membros: resumo sai, dono vazio', [semDonos.empresas, semDonos.linhas.every((l) => l.emailDono === null)], [4, true]);
igual('página trata falha geral sem quebrar', /try\s*\{\s*r = await carregarResumoAdmin\(\)/.test(pagina), true);
const servidor2 = readFileSync(new URL('../lib/admin/servidor.ts', import.meta.url), 'utf8');
igual('servidor lê via lerTudo (sem throw por tabela)', servidor2.includes("lerTudo<MembroAdmin>('usuarios_empresa'") && !servidor2.includes("throw new Error('Falha ao ler dados do admin.')"), true);
const mig = readFileSync(new URL('../supabase/migrations/0013_admin_service_role_usuarios.sql', import.meta.url), 'utf8');
igual('migração dá SELECT em usuarios_empresa à service_role', /GRANT SELECT ON TABLE public\.usuarios_empresa TO service_role;/.test(mig), true);

// ---- apresentação
const ag = new Date('2026-12-05T18:00:00Z'); // 14:00 em MS
igual('relativo hoje', tempoRelativo('2026-12-05T04:30:00Z', ag), 'hoje');
igual('relativo ontem (00:30 MS do dia 5 é dia 5; 23:30 MS do dia 4 é ontem)', tempoRelativo('2026-12-05T03:30:00Z', ag), 'ontem');
igual('relativo 3 dias', tempoRelativo('2026-12-02T15:00:00Z', ag), 'há 3 dias');
igual('relativo meses', tempoRelativo('2026-09-01T15:00:00Z', ag), 'há 3 meses');
igual('relativo 1 mês', tempoRelativo('2026-11-01T15:00:00Z', ag), 'há 1 mês');
igual('relativo ano', tempoRelativo('2025-11-01T15:00:00Z', ag), 'há 1 ano');
igual('relativo nulo', tempoRelativo(null, ag), '—');
igual('relativo futuro = hoje', tempoRelativo('2026-12-06T15:00:00Z', ag), 'hoje');
igual('hora MS', horaAdmin('2026-12-05T18:07:00Z'), '14:07');
igual('data MS (virada do dia)', dataAdmin('2026-12-05T03:30:00Z'), '04/12/2026');
igual('selos cartão', selosDoPlano(la).map((s) => s.texto), ['Profissional', 'Cartão ativo']);
igual('selos Pix', selosDoPlano(lb).map((s) => s.texto), ['Essencial', 'Pix até 03/01/2027']);
igual('selos cortesia', selosDoPlano(lc).map((s) => s.texto), ['Profissional', 'Cortesia até 31/12/2026']);
igual('selos grátis', selosDoPlano(ld).map((s) => [s.texto, s.tom]), [['Grátis', 'neutro']]);
igual('selo cartão pendente', selosDoPlano({ ...ld, assinaturaStatus: 'pending' }).map((s) => s.texto), ['Grátis', 'Cartão pendente']);
const L = r.linhas;
igual('filtro todos', filtrarLinhas(L, '', 'todos').length, 4);
igual('filtro pagantes', filtrarLinhas(L, '', 'pagantes').map((l) => l.id).sort(), ['a', 'b']);
igual('filtro plano pro (inclui cortesia Profissional)', filtrarLinhas(L, '', 'pro').map((l) => l.id).sort(), ['a', 'c']);
igual('filtro cortesia', filtrarLinhas(L, '', 'promo').map((l) => l.id), ['c']);
igual('filtro grátis', filtrarLinhas(L, '', 'gratis').map((l) => l.id), ['d']);
igual('busca nome sem acento/maiúscula', filtrarLinhas(L, 'gratis', 'todos').map((l) => l.id), ['d']);
igual('busca cidade', filtrarLinhas(L, 'campo gr', 'todos').map((l) => l.id), ['a']);
igual('busca e-mail', filtrarLinhas(L, 'b@x', 'todos').map((l) => l.id), ['b']);
igual('busca + filtro', filtrarLinhas(L, 'cartão', 'gratis').length, 0);
igual('busca WhatsApp por dígitos', filtrarLinhas([{ ...la, whatsapp: '(67) 99999-1234' }], '999991', 'todos').length, 1);

// ---- página e cliente: dados só do servidor, atualização por router.refresh
const cliente = readFileSync(new URL('../components/admin/PainelAdmin.tsx', import.meta.url), 'utf8');
igual('cliente é "use client"', /^'use client'/.test(cliente), true);
igual('cliente não importa supabase nem servidor', /supabase|lib\/admin\/servidor|SERVICE_ROLE|process\.env/.test(cliente), false);
igual('cliente atualiza com router.refresh', cliente.includes('router.refresh()'), true);
igual('cliente intervalo 60s', cliente.includes('INTERVALO_ATUALIZAR_MS'), true);
igual('cliente mostra "Atualizado às"', cliente.includes('Atualizado às'), true);
igual('cliente sem fetch/escrita', /fetch\(|method:\s*'(POST|PUT|PATCH|DELETE)'/.test(cliente), false);
const pagina3 = readFileSync(new URL('../app/admin/page.tsx', import.meta.url), 'utf8');
igual('página gate antes do componente', pagina3.indexOf('notFound()') < pagina3.indexOf('<PainelAdmin'), true);


// ---- travou
const AGORA = new Date('2026-12-05T20:00:00Z');
const h = (horas: number) => new Date(AGORA.getTime() - horas * 3600_000).toISOString();
const baseL = (o: Partial<LinhaAdmin>): LinhaAdmin => ({
  id: 'x', nome: 'Loja X', emailDono: 'x@x.com', whatsapp: '67999991234', cidade: null, segmento: null, plano: 'gratis', planoTexto: 'Grátis',
  origem: 'gratis', pixAte: null, promoAte: null, assinaturaStatus: null, criadoEm: h(48), orcamentos: 0, ultimoOrcamento: null, followups: 0,
  donoUserId: 'u', ultimoLogin: h(47), ultimaAtividade: h(47), ...o,
});
const ADMS = ['dono@exemplo.com'];
igual('travou: criada há 23h sem orçamento NÃO', detectarTravados([baseL({ criadoEm: h(23) })], AGORA, ADMS).length, 0);
igual('travou: criada há 25h sem orçamento', detectarTravados([baseL({ criadoEm: h(25) })], AGORA, ADMS).map((t) => t.motivo), ['sem_orcamento']);
igual('travou: nunca entrou', detectarTravados([baseL({ ultimoLogin: null, ultimaAtividade: null })], AGORA, ADMS).map((t) => t.motivo), ['nunca_entrou']);
igual('travou: nunca entrou só após 24h', detectarTravados([baseL({ criadoEm: h(5), ultimoLogin: null })], AGORA, ADMS).length, 0);
igual('travou: com orçamento e atividade recente NÃO', detectarTravados([baseL({ orcamentos: 2, ultimaAtividade: h(24 * 6) })], AGORA, ADMS).length, 0);
igual('travou: com orçamento parado há 7 dias', detectarTravados([baseL({ orcamentos: 2, ultimaAtividade: h(24 * 7 + 1) })], AGORA, ADMS).map((t) => t.motivo), ['parado']);
igual('travou: parado cai no ultimoOrcamento se faltar atividade', detectarTravados([baseL({ orcamentos: 1, ultimaAtividade: null, ultimoOrcamento: h(24 * 9) })], AGORA, ADMS).length, 1);
igual('travou: exclui empresa do admin (maiúsculas)', detectarTravados([baseL({ emailDono: 'Dono@Exemplo.com' })], AGORA, ADMS).length, 0);
igual('travou: sem ADMIN_EMAILS não exclui ninguém', detectarTravados([baseL({})], AGORA, []).length, 1);
const mix = detectarTravados(
  [baseL({ id: 'p', orcamentos: 1, ultimaAtividade: h(24 * 10) }), baseL({ id: 's' }), baseL({ id: 'n', ultimoLogin: null }), baseL({ id: 'ok', criadoEm: h(2) })],
  AGORA,
  ADMS,
);
igual('travou: ordem nunca_entrou > sem_orcamento > parado', mix.map((t) => t.id), ['n', 's', 'p']);
const t1 = detectarTravados([baseL({ nome: 'Padaria Sol', whatsapp: '(67) 99999-1234' })], AGORA, ADMS)[0];
igual('travou: link wa.me com número 55', t1.linkWhatsApp?.startsWith('https://wa.me/5567999991234?text='), true);
const textoLink = decodeURIComponent(t1.linkWhatsApp!.split('?text=')[1]);
igual('travou: texto do João cita a loja e o 1º orçamento', /João/.test(textoLink) && /Padaria Sol/.test(textoLink) && /primeiro orçamento/.test(textoLink), true);
igual('travou: texto curto (≤ 260)', textoLink.length <= 260, true);
igual('travou: sem WhatsApp = sem link', detectarTravados([baseL({ whatsapp: null })], AGORA, ADMS)[0].linkWhatsApp, null);
igual('travou: WhatsApp curto demais = sem link', detectarTravados([baseL({ whatsapp: '123' })], AGORA, ADMS)[0].linkWhatsApp, null);
igual('travou: 3 textos diferentes', new Set((['nunca_entrou', 'sem_orcamento', 'parado'] as const).map((m) => textoChamar(m, 'Loja'))).size, 3);
igual('travou: nada de "undefined"', /undefined|null/.test(textoChamar('parado', '')), false);

// ---- id da URL
igual('id válido', idEmpresaValido('9c60c871-5d7a-480f-9142-2069936acbba'), true);
igual('id inválido: lixo', idEmpresaValido("1' or 1=1 --"), false);
igual('id inválido: vazio', idEmpresaValido(''), false);
igual('id inválido: array', idEmpresaValido(['a']), false);
igual('idCurto', idCurto('e9caa921fba54b08ac194b314f661db6'), '…661db6');
igual('idCurto vazio', idCurto(null), '—');

// ---- funil e orçamentos do detalhe
const emp = { nome: 'Loja', whatsapp_comercial: '67999991234', ramo: 'oficina', created_at: h(100), plano: 'gratis' as const };
const orc = (o: Partial<LinhaOrcamento>): LinhaOrcamento => ({
  id: 'o', cliente_nome: 'C', valor: 10, status: 'aguardando', created_at: h(50), visualizado_em: null, visualizacoes: 0, aceito_em: null, pago_em: null,
  ultimo_contato: null, toques: 0, ultimoToque: null, ...o,
});
let f = funilAtivacao({ ...emp, ramo: null }, [], AGORA);
igual('funil: perfil incompleto sem ramo', f.parouEm?.chave, 'perfil');
f = funilAtivacao({ ...emp, whatsapp_comercial: null }, [], AGORA);
igual('funil: perfil incompleto sem WhatsApp', f.parouEm?.chave, 'perfil');
f = funilAtivacao(emp, [], AGORA);
igual('funil: parou no 1º orçamento', f.parouEm?.chave, 'orcamento');
f = funilAtivacao(emp, [orc({})], AGORA);
igual('funil: parou no link/toque', f.parouEm?.chave, 'link');
f = funilAtivacao(emp, [orc({ ultimoToque: h(10), toques: 1 })], AGORA);
igual('funil: toque conta', f.parouEm?.chave, 'aceito');
f = funilAtivacao(emp, [orc({ visualizado_em: h(20) })], AGORA);
igual('funil: cliente abriu o link conta', f.etapas.find((e) => e.chave === 'link')?.feito, true);
f = funilAtivacao(emp, [orc({ visualizado_em: h(20), aceito_em: h(19) })], AGORA);
igual('funil: aceito → parou em pagante', f.parouEm?.chave, 'pagante');
f = funilAtivacao({ ...emp, plano: 'starter', assinatura_status: 'authorized', mp_preapproval_id: 'abc' }, [orc({ visualizado_em: h(20), aceito_em: h(19) })], AGORA);
igual('funil: pagante cartão completa', f.parouEm, null);
f = funilAtivacao({ ...emp, plano: 'gratis', plano_avulso: 'starter', plano_avulso_ate: new Date(AGORA.getTime() + 864e5).toISOString() }, [], AGORA);
igual('funil: Pix avulso vigente = pagante', f.etapas.find((e) => e.chave === 'pagante')?.feito, true);
f = funilAtivacao({ ...emp, plano: 'gratis', plano_avulso: 'starter', plano_avulso_ate: h(5) }, [], AGORA);
igual('funil: Pix avulso vencido não é pagante', f.etapas.find((e) => e.chave === 'pagante')?.feito, false);
f = funilAtivacao({ ...emp, plano: 'starter', assinatura_status: 'pending', mp_preapproval_id: 'abc' }, [], AGORA);
igual('funil: cartão pendente não é pagante', f.etapas.find((e) => e.chave === 'pagante')?.feito, false);
const lo = montarOrcamentos(
  [
    { id: 'a', cliente_nome: 'A', valor: 1, status: 'aguardando', created_at: h(10), visualizado_em: null, visualizacoes: 0, aceito_em: null, pago_em: null, ultimo_contato: null },
    { id: 'b', cliente_nome: 'B', valor: 2, status: 'aguardando', created_at: h(5), visualizado_em: null, visualizacoes: 0, aceito_em: null, pago_em: null, ultimo_contato: null },
  ],
  [
    { orcamento_id: 'a', created_at: h(8), enviado: true },
    { orcamento_id: 'a', created_at: h(3), enviado: true },
    { orcamento_id: 'zzz', created_at: h(1), enviado: true },
  ],
);
igual('orçamentos: mais novo primeiro', lo.map((o) => o.id), ['b', 'a']);
igual('orçamentos: toques e último toque', [lo[1].toques, lo[1].ultimoToque, lo[0].toques], [2, h(3), 0]);

// ---- atividade e login no resumo
const resL = montarResumo(
  [{ id: 'e1', nome: 'E1', whatsapp_comercial: null, cidade: null, segmento: null, plano: 'gratis', assinatura_status: null, mp_preapproval_id: null, promo_ate: null, promo_plano: null, plano_avulso: null, plano_avulso_ate: null, created_at: h(100) } as EmpresaAdmin],
  [{ id: 'o1', empresa_id: 'e1', created_at: h(90), updated_at: h(30) }],
  [{ orcamento_id: 'o1', created_at: h(12) }],
  [{ empresa_id: 'e1', user_id: 'u1', papel: 'dono' }],
  new Map([['u1', 'e@x.com']]),
  AGORA,
  new Map([['u1', h(20)]]),
);
igual('resumo: último login do dono', resL.linhas[0].ultimoLogin, h(20));
igual('resumo: atividade = mais recente (toque)', resL.linhas[0].ultimaAtividade, h(12));

// ---- detalhe: página só de leitura e com portão
const det = readFileSync(new URL('../app/admin/empresa/[id]/page.tsx', import.meta.url), 'utf8');
igual('detalhe: server component', /use client/.test(det), false);
igual('detalhe: gate antes de ler dados', det.indexOf('adminLogado()') < det.indexOf('carregarDetalheEmpresa(id)') && det.indexOf('notFound()') < det.indexOf('carregarDetalheEmpresa(id)'), true);
igual('detalhe: valida o id antes do banco', det.indexOf('idEmpresaValido(id)') < det.indexOf('carregarDetalheEmpresa(id)'), true);
igual('detalhe: noindex', /index:\s*false/.test(det) && det.includes('nocache'), true);
igual('detalhe: dinâmico', det.includes("dynamic = 'force-dynamic'"), true);
igual('detalhe: sem escrita', /\.(insert|update|upsert|delete)\(|method:\s*'(POST|PUT|PATCH|DELETE)'|<form|<button/.test(det), false);
const serv = readFileSync(new URL('../lib/admin/servidor.ts', import.meta.url), 'utf8');
igual('servidor: sem escrita', /\.(insert|update|upsert|delete)\(/.test(serv), false);
igual('servidor: detalhe valida o id', serv.includes('if (!idEmpresaValido(id)) return null'), true);
igual('cliente: link para o detalhe', cliente.includes('/admin/empresa/${l.id}') && cliente.includes('/admin/empresa/${t.id}'), true);
igual('cliente: botão Chamar no WhatsApp (link, noopener)', cliente.includes('Chamar no WhatsApp') && cliente.includes('noopener noreferrer'), true);
igual('cliente: travou no topo, antes dos totais', cliente.indexOf('aria-label="Travaram"') < cliente.indexOf('aria-label="Totais"'), true);
igual('robots bloqueia /admin', readFileSync(new URL('../app/robots.ts', import.meta.url), 'utf8').includes('/admin'), true);

console.log(`admin: ${ok} ok, ${falhas} falhas`);
if (falhas) process.exit(1);
