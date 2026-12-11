/**
 * Testes das regras de código promocional.
 * Executar: node --experimental-transform-types scripts/testar-promo.mts
 */
import {
  ALFABETO_CODIGO,
  MENSAGEM_INVALIDO,
  MENSAGEM_JA_PAGO,
  MENSAGEM_JA_PROMO,
  LimitadorTentativas,
  codigoBemFormado,
  formatarDataBR,
  gerarCodigo,
  normalizarCodigo,
  pagaAtiva,
  planoAposFimDaAssinaturaPaga,
  planoVigente,
  promoAtiva,
  textoPromoAte,
  type DadosPlanoEmpresa,
} from '../lib/promo.ts';

let falhas = 0;
let ok = 0;

function checar(nome: string, condicao: boolean, detalhe = '') {
  if (condicao) {
    ok += 1;
    console.log(`ok  ${nome}`);
  } else {
    falhas += 1;
    console.error(`FALHOU  ${nome}${detalhe ? ' — ' + detalhe : ''}`);
  }
}

const agora = new Date('2026-12-04T23:00:00-04:00');
const ate90 = '2027-03-04T23:00:00-04:00';
const ontem = '2026-12-03T12:00:00-04:00';

function empresa(p: Partial<DadosPlanoEmpresa>): DadosPlanoEmpresa {
  return {
    plano: 'gratis',
    assinatura_status: null,
    mp_preapproval_id: null,
    promo_ate: null,
    promo_plano: null,
    ...p,
  };
}

// --- normalização ---
checar('trim e maiúsculas', normalizarCodigo('  pintor-ab3dk7  ') === 'PINTOR-AB3DK7');
checar('remove espaços internos', normalizarCodigo('PINTOR - AB3DK7') === 'PINTOR-AB3DK7');
checar('não-string vira vazio', normalizarCodigo(null) === '' && normalizarCodigo(12) === '');
checar('formato válido pintor', codigoBemFormado('PINTOR-AB3DK7'));
checar('curto demais rejeitado', !codigoBemFormado('AB3'));
checar('hífen duplo rejeitado', !codigoBemFormado('PINTOR--AB3D'));
checar('caractere estranho rejeitado', !codigoBemFormado('PINTOR-AB3DK!'));

// --- geração ---
const gerado = gerarCodigo('PINTOR', () => 0);
checar('formato gerado', /^PINTOR-[A-Z0-9]{6}$/.test(gerado));
checar('usa primeiro do alfabeto com rng 0', gerado === 'PINTOR-' + ALFABETO_CODIGO[0]!.repeat(6));
const set = new Set(ALFABETO_CODIGO.split(''));
checar('alfabeto sem 0 O 1 I L', !set.has('0') && !set.has('O') && !set.has('1') && !set.has('I') && !set.has('L'));
const muitos = new Set(Array.from({ length: 40 }, (_, i) => gerarCodigo('PINTOR', () => (i * 17 + 3) % 1000 / 1000)));
checar('gerações distintas com rng variado', muitos.size >= 8);

// --- vigencia ---
checar('grátis puro', planoVigente(empresa({}), agora).origem === 'gratis' && planoVigente(empresa({}), agora).plano === 'gratis');

const comPromo = empresa({ plano: 'pro', promo_ate: ate90, promo_plano: 'pro' });
const vPromo = planoVigente(comPromo, agora);
checar('promo vigente usa Pro', vPromo.origem === 'promo' && vPromo.plano === 'pro' && vPromo.promoAte === ate90);

const promoVencida = empresa({ plano: 'pro', promo_ate: ontem, promo_plano: 'pro' });
checar('promo vencida volta a grátis mesmo com coluna pro', planoVigente(promoVencida, agora).plano === 'gratis');
checar('promo vencida origem grátis', planoVigente(promoVencida, agora).origem === 'gratis');
checar('promoAtiva falsa quando vencida', !promoAtiva(ontem, agora));
checar('promoAtiva verdadeira no prazo', promoAtiva(ate90, agora));

const paga = empresa({
  plano: 'starter',
  assinatura_status: 'authorized',
  mp_preapproval_id: 'pre_abc',
  promo_ate: ate90,
  promo_plano: 'pro',
});
const vPaga = planoVigente(paga, agora);
checar('assinatura paga prevalece sobre promo', vPaga.origem === 'pago' && vPaga.plano === 'starter' && vPaga.pagaAtiva);
checar('pagaAtiva exige id e authorized', pagaAtiva(paga) && !pagaAtiva(empresa({ assinatura_status: 'authorized' })));
checar('authorized sem id do MP não conta como pago', planoVigente(empresa({
  plano: 'pro',
  assinatura_status: 'authorized',
  promo_ate: ate90,
  promo_plano: 'pro',
}), agora).origem === 'promo');

checar(
  'cancelar MP com promo vigente mantém Pro',
  planoAposFimDaAssinaturaPaga(paga, agora) === 'pro',
);
checar(
  'cancelar MP sem promo vigente volta a grátis',
  planoAposFimDaAssinaturaPaga(empresa({
    plano: 'pro',
    assinatura_status: 'authorized',
    mp_preapproval_id: 'pre_abc',
  }), agora) === 'gratis',
);
checar(
  'pause/cancel com promo vencida não deixa Pro',
  planoAposFimDaAssinaturaPaga(empresa({
    plano: 'pro',
    assinatura_status: 'authorized',
    mp_preapproval_id: 'pre_abc',
    promo_ate: ontem,
    promo_plano: 'pro',
  }), agora) === 'gratis',
);

// pending não é pago e, se há promo, a cortesia vale
checar(
  'pending com promo mantém cortesia',
  planoVigente(empresa({
    plano: 'pro',
    assinatura_status: 'pending',
    mp_preapproval_id: 'pre_novo',
    promo_ate: ate90,
    promo_plano: 'pro',
  }), agora).origem === 'promo',
);

// texto
checar('texto Profissional com ano', textoPromoAte('pro', ate90, agora) === 'Profissional grátis até 04/03/2027');
checar('formatarDataBR com dia e mês com zero', formatarDataBR('2026-01-05T08:00:00-04:00') === '05/01/2026');

// mensagens (não vazias, claras)
checar('mensagem já pago menciona Mercado Pago e que o código não foi usado', /Mercado Pago/.test(MENSAGEM_JA_PAGO) && /não foi usado/.test(MENSAGEM_JA_PAGO));
checar('mensagem já promo e inválido definidas', MENSAGEM_JA_PROMO.length > 10 && MENSAGEM_INVALIDO.length > 5);

// rate limit
const lim = new LimitadorTentativas(3, 15 * 60_000);
const t0 = agora.getTime();
checar('limite começa livre', !lim.atingiu('u1', t0));
lim.registrarFalha('u1', t0);
lim.registrarFalha('u1', t0 + 1000);
lim.registrarFalha('u1', t0 + 2000);
checar('limite atinge após 3 falhas', lim.atingiu('u1', t0 + 3000));
checar('outra chave não é afetada', !lim.atingiu('u2', t0 + 3000));
checar('depois da janela libera', !lim.atingiu('u1', t0 + 16 * 60_000));

console.log(`\n${ok} ok, ${falhas} falha(s)`);
if (falhas > 0) process.exit(1);
