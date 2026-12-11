/**
 * Testes das mensagens de erro do cadastro/login.
 *   node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/testar-erros-auth.mts
 */
import { readFileSync } from 'node:fs';
import { AVISO_CONFIRMACAO, mensagemErroAuth } from '@/lib/erros-auth';

let ok = 0;
let falhas = 0;
function igual(nome: string, obtido: unknown, esperado: unknown) {
  if (JSON.stringify(obtido) === JSON.stringify(esperado)) ok++;
  else {
    falhas++;
    console.error(`FALHOU ${nome}: obtido ${JSON.stringify(obtido)} esperado ${JSON.stringify(esperado)}`);
  }
}
const tem = (t: string, parte: string) => t.includes(parte);

igual('credenciais', mensagemErroAuth('Invalid login credentials'), 'E-mail ou senha incorretos.');
igual('rate limit', tem(mensagemErroAuth('email rate limit exceeded'), 'Muitas tentativas'), true);
igual('rate limit segurança', tem(mensagemErroAuth('For security purposes, you can only request this after 52 seconds.'), 'Muitas tentativas'), true);
igual('já cadastrado', tem(mensagemErroAuth('User already registered'), 'já tem conta'), true);
igual('senha fraca', mensagemErroAuth('Password should be at least 6 characters.'), 'A senha precisa ter pelo menos 6 caracteres.');
igual('email inválido', mensagemErroAuth('Unable to validate email address: invalid format'), 'Confira o e-mail digitado.');
igual('não confirmado', tem(mensagemErroAuth('Email not confirmed'), 'Falta confirmar'), true);
igual('smtp', tem(mensagemErroAuth('Error sending confirmation email'), 'enviar o e-mail'), true);
igual('rede', tem(mensagemErroAuth('Failed to fetch'), 'internet'), true);
igual('vazio', mensagemErroAuth(''), 'Não foi possível continuar. Tente de novo.');
igual('desconhecido não vaza inglês', mensagemErroAuth('Some unexpected thing'), 'Não foi possível continuar. Tente de novo.');

const form = readFileSync(new URL('../app/login/LoginForm.tsx', import.meta.url), 'utf8');
igual('form usa mensagemErroAuth', form.includes('mensagemErroAuth('), true);
igual('form mostra aviso de confirmação', form.includes('AVISO_CONFIRMACAO') && form.includes("'confirmacao'"), true);
igual('form não mostra err.message cru', /setErro\(msg\b/.test(form), false);
igual('aviso confirmação em pt-BR', tem(AVISO_CONFIRMACAO, 'entre com seu e-mail e senha'), true);

console.log(`erros-auth: ${ok} ok, ${falhas} falhas`);
if (falhas) process.exit(1);
