// Resolve "@/..." (tsconfig paths) e imports sem extensão para os testes rodarem no Node puro.
import { existsSync, statSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXT = ['.ts', '.tsx', '.mts', '.js', '.mjs'];

function achar(base) {
  if (existsSync(base) && statSync(base).isFile()) return base;
  for (const e of EXT) if (existsSync(base + e)) return base + e;
  for (const e of EXT) if (existsSync(path.join(base, 'index' + e))) return path.join(base, 'index' + e);
  return null;
}

export async function resolve(especificador, contexto, proximo) {
  if (especificador.startsWith('@/')) {
    const f = achar(path.join(raiz, especificador.slice(2)));
    if (f) return { url: pathToFileURL(f).href, shortCircuit: true };
  }
  if ((especificador.startsWith('./') || especificador.startsWith('../')) && contexto.parentURL?.startsWith('file:')) {
    const pai = fileURLToPath(contexto.parentURL);
    if (!pai.includes(`${path.sep}node_modules${path.sep}`)) {
      const f = achar(path.resolve(path.dirname(pai), especificador));
      if (f) return { url: pathToFileURL(f).href, shortCircuit: true };
    }
  }
  if (especificador === 'next/server') return proximo('next/server.js', contexto);
  return proximo(especificador, contexto);
}
