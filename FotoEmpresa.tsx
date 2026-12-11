'use client';

/**
 * Foto da empresa em Configurações: o dono envia, troca ou remove.
 * A imagem é recortada em quadrado no aparelho antes de ir para o Storage.
 */
import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { ErroImagem, enviarLogoEmpresa, removerLogoEmpresa, TIPOS_LOGO_ACEITOS } from '@/lib/logo-empresa';

export default function FotoEmpresa({
  empresaId,
  modo,
  podeEditar,
  logoUrl,
  nomeEmpresa,
  onMudou,
  mostrar,
}: {
  empresaId: string;
  modo: 'supabase' | 'demo';
  podeEditar: boolean;
  logoUrl: string;
  nomeEmpresa: string;
  onMudou: (url: string) => void;
  mostrar: (texto: string, tipo?: 'erro') => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState<'enviar' | 'remover' | null>(null);

  async function escolher(file: File | undefined) {
    if (!file || !podeEditar) return;
    setOcupado('enviar');
    try {
      if (modo === 'demo') {
        const { prepararLogoEmpresa } = await import('@/lib/imagem');
        const blob = await prepararLogoEmpresa(file);
        const url = URL.createObjectURL(blob);
        // Demonstração: fica só neste aparelho, em data URL.
        const dataUrl = await new Promise<string>((ok, falha) => {
          const r = new FileReader();
          r.onload = () => ok(String(r.result));
          r.onerror = () => falha(new Error('read'));
          r.readAsDataURL(blob);
        });
        URL.revokeObjectURL(url);
        onMudou(dataUrl);
        try {
          const bruto = window.localStorage.getItem('fz-config-demo');
          const atual = bruto ? (JSON.parse(bruto) as Record<string, unknown>) : {};
          window.localStorage.setItem('fz-config-demo', JSON.stringify({ ...atual, logoUrl: dataUrl }));
        } catch {
          // se o storage falhar, a prévia ainda aparece até recarregar
        }
        mostrar('Pronto, foto atualizada nesta demonstração.');
        return;
      }
      const url = await enviarLogoEmpresa(empresaId, file);
      onMudou(url);
      mostrar('Pronto, foto da empresa atualizada.');
    } catch (err) {
      const msg =
        err instanceof ErroImagem || err instanceof Error
          ? err.message
          : 'Não foi possível enviar a foto. Tente novamente.';
      mostrar(msg, 'erro');
    } finally {
      setOcupado(null);
      if (input.current) input.current.value = '';
    }
  }

  async function remover() {
    if (!podeEditar || !logoUrl) return;
    setOcupado('remover');
    try {
      if (modo === 'demo') {
        onMudou('');
        try {
          const bruto = window.localStorage.getItem('fz-config-demo');
          const atual = bruto ? (JSON.parse(bruto) as Record<string, unknown>) : {};
          window.localStorage.setItem('fz-config-demo', JSON.stringify({ ...atual, logoUrl: '' }));
        } catch {
          /* ignore */
        }
        mostrar('Foto removida nesta demonstração.');
        return;
      }
      await removerLogoEmpresa(empresaId);
      onMudou('');
      mostrar('Foto removida.');
    } catch (err) {
      mostrar(err instanceof Error ? err.message : 'Não foi possível remover a foto.', 'erro');
    } finally {
      setOcupado(null);
    }
  }

  const inicial = (nomeEmpresa.trim().charAt(0) || 'B').toUpperCase();
  const ocupando = ocupado !== null;

  return (
    <div>
      <p className="mb-1.5 text-[15px] font-medium text-foreground">Foto da empresa</p>
      <div className="flex items-center gap-4">
        <span className="inline-flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-paper text-2xl font-semibold text-muted">
          {logoUrl ? (
            // Foto externa do Storage (ou data URL na demonstração).
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt={`Logo de ${nomeEmpresa || 'sua empresa'}`} className="h-full w-full object-cover" />
          ) : (
            <span aria-hidden>{inicial}</span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          {podeEditar ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={ocupando}
                onClick={() => input.current?.click()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-card px-3.5 text-[15px] font-medium text-foreground transition hover:bg-paper disabled:opacity-60"
              >
                {ocupado === 'enviar' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                {logoUrl ? 'Trocar foto' : 'Enviar foto'}
              </button>
              {logoUrl ? (
                <button
                  type="button"
                  disabled={ocupando}
                  onClick={() => void remover()}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-card px-3.5 text-[15px] font-medium text-foreground transition hover:bg-paper disabled:opacity-60"
                >
                  {ocupado === 'remover' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  Remover
                </button>
              ) : null}
            </div>
          ) : null}
          <p className="mt-1.5 text-sm text-muted">PNG, JPG ou WEBP, até 2 MB. Aparece no painel e no orçamento que o cliente abre.</p>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept={TIPOS_LOGO_ACEITOS}
        className="sr-only"
        disabled={!podeEditar || ocupando}
        onChange={(e) => void escolher(e.target.files?.[0])}
      />
    </div>
  );
}
