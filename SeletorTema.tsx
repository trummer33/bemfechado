'use client';

/** Escolha de aparência: Claro, Escuro ou Automático (segue o aparelho). */

import { Monitor, Moon, Sun } from 'lucide-react';
import { useTema, type PreferenciaTema } from '@/lib/tema';

const OPCOES: { id: PreferenciaTema; label: string; Icone: typeof Sun }[] = [
  { id: 'claro', label: 'Claro', Icone: Sun },
  { id: 'escuro', label: 'Escuro', Icone: Moon },
  { id: 'sistema', label: 'Automático', Icone: Monitor },
];

export default function SeletorTema() {
  const { preferencia, definir } = useTema();
  return (
    <div>
      <div role="radiogroup" aria-label="Aparência" className="grid grid-cols-3 gap-1 rounded-xl bg-track p-1">
        {OPCOES.map(({ id, label, Icone }) => {
          const ativo = preferencia === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={ativo}
              onClick={() => definir(id)}
              className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[13px] font-medium transition ${
                ativo ? 'bg-card text-heading shadow-sm' : 'text-muted hover:text-foreground'
              }`}
            >
              <Icone className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-[13px] leading-snug text-muted">Automático acompanha a configuração do aparelho.</p>
    </div>
  );
}