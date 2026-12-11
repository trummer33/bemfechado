/**
 * Limite de pedidos das rotas públicas do link do orçamento (/api/o/...).
 * Fica na memória de cada instância do servidor: é uma barreira contra abuso
 * simples, não uma garantia global. O token (24 caracteres aleatórios) é a proteção principal.
 */
const MAX_CHAVES = 5000;

export class LimitePorJanela {
  private usos = new Map<string, number[]>();
  constructor(
    private readonly limite: number,
    private readonly janelaMs: number,
  ) {}

  /** Registra um uso e devolve true se ainda está dentro do limite. */
  permitir(chave: string, agora = Date.now()): boolean {
    const desde = agora - this.janelaMs;
    const lista = (this.usos.get(chave) ?? []).filter((t) => t > desde);
    if (lista.length >= this.limite) {
      this.usos.set(chave, lista);
      return false;
    }
    lista.push(agora);
    this.usos.delete(chave);
    this.usos.set(chave, lista);
    if (this.usos.size > MAX_CHAVES) {
      const maisAntiga = this.usos.keys().next().value;
      if (maisAntiga !== undefined) this.usos.delete(maisAntiga);
    }
    return true;
  }
}

/** IP do cliente atrás da Vercel (primeiro da lista). */
export function ipDoPedido(req: Request): string {
  const xff = req.headers.get('x-forwarded-for') ?? '';
  const ip = xff.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'desconhecido';
  return ip.slice(0, 64);
}

/** Aceita só POST do próprio site (sem Origin, como em alguns navegadores antigos, também passa). */
export function origemPermitida(req: Request): boolean {
  const origem = req.headers.get('origin');
  if (!origem) return true;
  try {
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
    return new URL(origem).host === host;
  } catch {
    return false;
  }
}
