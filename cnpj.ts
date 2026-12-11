/**
 * CNPJ: limpeza, máscara e validação dos dígitos verificadores.
 * Sem dependências: roda no navegador e no servidor (a validação é repetida no servidor).
 */

export function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

function digito(base: string, pesos: number[]): number {
  let soma = 0;
  for (let i = 0; i < pesos.length; i += 1) soma += Number(base[i]) * pesos[i];
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

/** true se tem 14 dígitos, não é uma sequência repetida e os dois dígitos verificadores conferem. */
export function cnpjValido(entrada: string): boolean {
  const d = somenteDigitos(entrada);
  if (d.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(d)) return false;
  const d1 = digito(d.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = digito(d.slice(0, 12) + String(d1), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d.endsWith(`${d1}${d2}`);
}

/** Máscara progressiva: 00.000.000/0000-00. */
export function formatarCnpj(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 14);
  let s = d.slice(0, 2);
  if (d.length > 2) s += `.${d.slice(2, 5)}`;
  if (d.length > 5) s += `.${d.slice(5, 8)}`;
  if (d.length > 8) s += `/${d.slice(8, 12)}`;
  if (d.length > 12) s += `-${d.slice(12, 14)}`;
  return s;
}