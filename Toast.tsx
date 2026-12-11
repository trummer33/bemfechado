'use client';

/** Aviso rápido (sem dependências), posicionado acima do botão fixo no celular. */

import { useCallback, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type TipoToast = 'sucesso' | 'info' | 'erro';

export interface ItemToast {
  id: number;
  texto: string;
  tipo: TipoToast;
}

const DURACAO_MS = 3600;

export function useToasts() {
  const [itens, setItens] = useState<ItemToast[]>([]);
  const proximoId = useRef(1);

  const fechar = useCallback((id: number) => {
    setItens((atual) => atual.filter((t) => t.id !== id));
  }, []);

  const mostrar = useCallback(
    (texto: string, tipo: TipoToast = 'sucesso') => {
      const id = proximoId.current++;
      setItens((atual) => [...atual.slice(-2), { id, texto, tipo }]);
      window.setTimeout(() => fechar(id), DURACAO_MS);
    },
    [fechar],
  );

  return { itens, mostrar, fechar };
}

const ESTILOS: Record<TipoToast, string> = {
  sucesso: 'border-l-[#16805F]',
  info: 'border-l-sky-500',
  erro: 'border-l-rose-600',
};

function Icone({ tipo }: { tipo: TipoToast }) {
  if (tipo === 'erro') return <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600" />;
  if (tipo === 'info') return <Info className="h-5 w-5 shrink-0 text-sky-600" />;
  return <CheckCircle2 className="h-5 w-5 shrink-0 text-[#16805F]" />;
}

export function Toasts({ itens, onFechar }: { itens: ItemToast[]; onFechar: (id: number) => void }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:items-end sm:pr-6"
    >
      {itens.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`fz-toast-in pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl border border-line border-l-4 bg-card py-3 pl-3 pr-1 text-[15px] text-foreground shadow-lg shadow-black/10 ${ESTILOS[t.tipo]}`}
        >
          <Icone tipo={t.tipo} />
          <p className="flex-1 leading-snug">{t.texto}</p>
          <button
            type="button"
            onClick={() => onFechar(t.id)}
            aria-label="Fechar aviso"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted transition hover:bg-paper"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}