'use client';

/** Botão de ícone que alterna entre tema claro e escuro (a escolha fica salva). */

import { Moon, Sun } from 'lucide-react';
import { useTema } from '@/lib/tema';

export default function BotaoTema({ className = '' }: { className?: string }) {
  const { escuro, definir } = useTema();
  const rotulo = escuro ? 'Usar tema claro' : 'Usar tema escuro';
  return (
    <button
      type="button"
      onClick={() => definir(escuro ? 'claro' : 'escuro')}
      aria-label={rotulo}
      title={rotulo}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition ${className}`}
    >
      {escuro ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}