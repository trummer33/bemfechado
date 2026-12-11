'use client';

/**
 * Som curto e agradável (dois tons, menos de meio segundo), gerado na hora pelo navegador.
 * Sem arquivo de áudio. O navegador só libera o som depois de um toque ou clique na página.
 */

type CtxAudio = AudioContext;
let contexto: CtxAudio | null = null;

function obterContexto(): CtxAudio | null {
  if (typeof window === 'undefined') return null;
  if (contexto) return contexto;
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    contexto = new Ctor();
  } catch {
    contexto = null;
  }
  return contexto;
}

/** Chame em um toque/clique do usuário para o som funcionar depois. */
export function desbloquearSom(): void {
  const ctx = obterContexto();
  if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
}

export function tocarAviso(): boolean {
  const ctx = obterContexto();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    const t = ctx.currentTime + 0.02;
    const notas: [number, number][] = [
      [784, 0],
      [1175, 0.15],
    ];
    for (const [freq, atraso] of notas) {
      const osc = ctx.createOscillator();
      const ganho = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      ganho.gain.setValueAtTime(0.0001, t + atraso);
      ganho.gain.exponentialRampToValueAtTime(0.2, t + atraso + 0.02);
      ganho.gain.exponentialRampToValueAtTime(0.0001, t + atraso + 0.38);
      osc.connect(ganho).connect(ctx.destination);
      osc.start(t + atraso);
      osc.stop(t + atraso + 0.42);
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}
