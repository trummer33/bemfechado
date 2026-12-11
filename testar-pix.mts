/** node --experimental-transform-types scripts/testar-pix.mts */
import {
  cnpjValido, cpfValido, crc16, crcConfere, montarPixCopiaECola,
  normalizarChavePix, normalizarCidadePix, normalizarNomePix,
} from '../lib/pix.ts';
import { preencherModelo, modelosDoRamo, RAMOS, IDS_RAMO } from '../lib/ramos.ts';
import { lerItens, linkGoogleValido, tokenValido, totalItens, dataMaisDias } from '../lib/link-orcamento.ts';

let ok = 0;
let falhas = 0;
function igual(nome: string, obtido: unknown, esperado: unknown) {
  if (JSON.stringify(obtido) === JSON.stringify(esperado)) ok++;
  else { falhas++; console.error(`FALHOU ${nome}: obtido ${JSON.stringify(obtido)} esperado ${JSON.stringify(esperado)}`); }
}

// Vetor público de referência (manual do BR Code / exemplos do BCB).
const ref = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';
igual('crc vetor', crc16(ref.slice(0, -4)), '1D3D');
igual('crc confere vetor', crcConfere(ref), true);
igual('crc 123456789', crc16('123456789'), '29B1');

const montado = montarPixCopiaECola({ chave: '123e4567-e12b-12d1-a456-426655440000', nome: 'Fulano de Tal', cidade: 'Brasília' });
igual('montado igual ao vetor (nome em maiúsculas)', montado,
  '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913FULANO DE TAL6008BRASILIA62070503***6304' + crc16('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913FULANO DE TAL6008BRASILIA62070503***6304'));
igual('montado crc', crcConfere(montado), true);

const comValor = montarPixCopiaECola({ chave: '+5567999990000', nome: 'José da Silva Pinturas e Reformas', cidade: 'Campo Grande', valor: 1250.5 });
igual('valor campo 54', comValor.includes('54071250.50'), true);
igual('nome cortado 25', comValor.includes('5924JOSE DA SILVA PINTURAS E6012'), true);
igual('cidade', comValor.includes('6012CAMPO GRANDE'), true);
igual('crc com valor', crcConfere(comValor), true);
igual('sem valor sem 54', montarPixCopiaECola({ chave: 'a@b.com', nome: 'A', cidade: 'B', valor: 0 }).includes('5303986' + '5802'), true);

let lancou = false;
try { montarPixCopiaECola({ chave: '', nome: 'A', cidade: 'B' }); } catch { lancou = true; }
igual('chave vazia lança', lancou, true);

igual('cpf valido', cpfValido('529.982.247-25'), true);
igual('cpf invalido', cpfValido('529.982.247-24'), false);
igual('cpf repetido', cpfValido('111.111.111-11'), false);
igual('cnpj valido', cnpjValido('11.222.333/0001-81'), true);
igual('cnpj invalido', cnpjValido('11.222.333/0001-82'), false);

igual('norm cpf', normalizarChavePix('cpf', '529.982.247-25'), { ok: true, chave: '52998224725' });
igual('norm cnpj', normalizarChavePix('cnpj', '11.222.333/0001-81'), { ok: true, chave: '11222333000181' });
igual('norm email', normalizarChavePix('email', ' Joao@Email.COM '), { ok: true, chave: 'joao@email.com' });
igual('norm tel', normalizarChavePix('telefone', '(67) 99999-0000'), { ok: true, chave: '+5567999990000' });
igual('norm tel 55', normalizarChavePix('telefone', '+55 67 99999-0000'), { ok: true, chave: '+5567999990000' });
igual('tel invalido', normalizarChavePix('telefone', '1234').ok, false);
igual('tel ddd 0', normalizarChavePix('telefone', '(07) 99999-0000').ok, false);
igual('aleatoria', normalizarChavePix('aleatoria', '123E4567-E12B-12D1-A456-426655440000'), { ok: true, chave: '123e4567-e12b-12d1-a456-426655440000' });
igual('aleatoria invalida', normalizarChavePix('aleatoria', 'abc').ok, false);
igual('email invalido', normalizarChavePix('email', 'nao-e-email').ok, false);

// Formatos aceitos pela CHECK do banco (migration 0010).
igual('db tel', /^\+55[1-9][0-9][0-9]{8,9}$/.test('+5567999990000'), true);
igual('db nome', /^[A-Z0-9 ]{1,25}$/.test(normalizarNomePix('Pinturas São João Ltda. - ME')), true);
igual('db cidade', /^[A-Z ]{1,15}$/.test(normalizarCidadePix('São José dos Campos')), true);
igual('cidade cortada', normalizarCidadePix('São José dos Campos'), 'SAO JOSE DOS CA');

// Ramos
igual('ramos ids', RAMOS.map((r) => r.id), [...IDS_RAMO]);
igual('modelo preenchido', preencherModelo(modelosDoRamo('pintor').lembrete, { nome: 'Ana' }),
  'Oi, Ana, tudo bem? Conseguiu ver o orçamento da pintura? Se quiser, ajusto algum cômodo ou o tipo de tinta.');
igual('sem empresa', preencherModelo(modelosDoRamo('outro').envio, { nome: 'Ana', item: 'reparo', link: 'https://x/o/abc' }).startsWith('Oi, Ana! Segue o orçamento de reparo: https://x/o/abc'), true);
igual('sem placeholders', RAMOS.every((r) => Object.values(r.modelos).every((m) => !/\{/.test(preencherModelo(m, { nome: 'A', item: 'B', valor: 'R$ 1', empresa: 'C', link: 'L' })))), true);

// Link do orçamento
igual('token ok', tokenValido('AbCdEfGhIjKlMnOpQrStUvWx'), true);
igual('token curto', tokenValido('abc'), false);
igual('token com barra', tokenValido('AbCdEfGhIjKlMnOpQrSt/vWx'), false);
igual('itens lixo', lerItens('x'), []);
igual('itens', lerItens([{ descricao: ' Tinta ', quantidade: 2, valor_unitario: 150.5 }, { descricao: '' }, null, { descricao: 'Mão de obra', quantidade: -1, valor_unitario: 'x' }]),
  [{ descricao: 'Tinta', quantidade: 2, valor_unitario: 150.5 }, { descricao: 'Mão de obra', quantidade: 1, valor_unitario: 0 }]);
igual('itens max 30', lerItens(Array.from({ length: 40 }, () => ({ descricao: 'a', quantidade: 1, valor_unitario: 1 }))).length, 30);
igual('total', totalItens([{ descricao: 'a', quantidade: 3, valor_unitario: 0.1 }]), 0.3);
igual('google g.page', linkGoogleValido('https://g.page/r/abc/review'), true);
igual('google search', linkGoogleValido('https://www.google.com/search?q=x'), true);
igual('google http', linkGoogleValido('http://g.page/r/abc'), false);
igual('google falso', linkGoogleValido('https://google.com.evil.io/x'), false);
igual('google js', linkGoogleValido('javascript:alert(1)'), false);
igual('data', /^\d{4}-\d{2}-\d{2}$/.test(dataMaisDias(7)), true);

console.log(`${ok} ok, ${falhas} falha(s)`);
if (falhas) process.exit(1);
