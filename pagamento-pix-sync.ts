/**
 * Aplica no banco o estado REAL de um pagamento Pix de plano.
 * SOMENTE NO SERVIDOR (service role). Recebe o pagamento JÁ BUSCADO na API do
 * Mercado Pago (nunca o corpo do webhook nem dados do navegador).
 * Idempotente: a função do banco não soma dias duas vezes para o mesmo pagamento.
 */
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { avaliarPagamentoPix, lerReferenciaPix, type PagamentoMp, type RegistroPagamentoPlano } from '@/lib/pagamento-pix';

export function ehPagamentoDePlanoPix(p: PagamentoMp): boolean {
  return lerReferenciaPix(p.referencia) !== null;
}

export async function sincronizarPagamentoPix(p: PagamentoMp): Promise<string> {
  const ref = lerReferenciaPix(p.referencia);
  if (!ref) return 'ignorado: não é Pix de plano';

  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('pagamentos_plano')
    .select('id, empresa_id, plano, periodo, valor, mp_payment_id, status')
    .eq('id', ref.pagamentoId)
    .maybeSingle();
  if (error) throw new Error(`Falha ao ler pagamento: ${error.message}`);

  const registro: RegistroPagamentoPlano | null = data ? { ...data, valor: Number(data.valor) } : null;
  const avaliacao = avaliarPagamentoPix(p, registro);
  if (!avaliacao.ok) {
    console.warn('[pix-plano] pagamento não confere', { pagamento: p.id, motivo: avaliacao.motivo });
    return `ignorado: ${avaliacao.motivo}`;
  }

  const { data: resultado, error: erroRpc } = await admin.rpc('processar_pagamento_plano', {
    p_pagamento: ref.pagamentoId,
    p_mp_payment_id: p.id,
    p_status: avaliacao.status,
    p_valor: p.valor ?? 0,
    p_moeda: p.moeda ?? '',
    p_metodo: p.metodo ?? '',
  });
  if (erroRpc) throw new Error(`Falha ao processar pagamento: ${erroRpc.message}`);
  return `pix: ${String(resultado)}`;
}

/**
 * Confere de novo, na API do Mercado Pago, os Pix de plano aprovados nos últimos `dias`
 * (janela de estorno/garantia). Se o MP disser estornado/contestado, aplica (o plano volta).
 * Roda no cron diário; é a rede de segurança caso o webhook do estorno não chegue.
 */
export async function reconciliarPixAprovados(
  buscar: (id: string) => Promise<PagamentoMp | null>,
  dias = 35,
  limite = 50,
): Promise<{ conferidos: number; alterados: number; falhas: number }> {
  const admin = getSupabaseAdmin();
  const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await admin
    .from('pagamentos_plano')
    .select('id, mp_payment_id')
    .eq('status', 'approved')
    .not('mp_payment_id', 'is', null)
    .gte('aprovado_em', desde)
    .order('aprovado_em', { ascending: false })
    .limit(limite);
  if (error) throw new Error(`Falha ao listar Pix aprovados: ${error.message}`);
  const r = { conferidos: 0, alterados: 0, falhas: 0 };
  for (const linha of data ?? []) {
    if (!linha.mp_payment_id) continue;
    try {
      const p = await buscar(linha.mp_payment_id);
      r.conferidos += 1;
      if (!p || p.status === 'approved') continue;
      const resultado = await sincronizarPagamentoPix(p);
      if (!resultado.startsWith('ignorado')) r.alterados += 1;
    } catch (e) {
      r.falhas += 1;
      console.error('[pix-plano] reconciliação falhou', { pagamento: linha.id, erro: e instanceof Error ? e.message : 'erro' });
    }
  }
  return r;
}
