/**
 * Sincroniza a assinatura do Mercado Pago com a tabela empresas.
 * SOMENTE NO SERVIDOR (usa service role + token do Mercado Pago).
 * Nunca confia em dados do navegador: o estado vem sempre da API do Mercado Pago.
 * Idempotente: rodar duas vezes deixa o mesmo resultado.
 */
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { lerReferencia, planoPago } from '@/lib/assinatura';
import { valorDeAssinaturaAceito } from '@/lib/precos';
import { buscarAssinatura, cancelarAssinatura, type Preapproval } from '@/lib/mercadopago';
import { planoAposFimDaAssinaturaPaga, type DadosPlanoEmpresa } from '@/lib/promo';

function maisNova(a: Preapproval, b: Preapproval): boolean {
  const ta = a.date_created ? Date.parse(a.date_created) : 0;
  const tb = b.date_created ? Date.parse(b.date_created) : 0;
  return ta > tb;
}

/** Aplica no banco o estado REAL da assinatura (buscado na API do Mercado Pago). */
export async function sincronizarAssinatura(preapprovalId: string): Promise<string> {
  const assinatura = await buscarAssinatura(preapprovalId);
  const ref = lerReferencia(assinatura.external_reference);
  if (!ref) return 'ignorado: referência desconhecida';

  const plano = planoPago(ref.plano);
  if (!plano) return 'ignorado: plano desconhecido';
  const admin = getSupabaseAdmin();
  const { data: empresa, error: erroBusca } = await admin
    .from('empresas')
    .select('id, plano, mp_preapproval_id, assinatura_status, desconto_status, promo_ate, promo_plano')
    .eq('id', ref.empresaId)
    .maybeSingle();
  if (erroBusca) throw new Error(`Falha ao ler empresa: ${erroBusca.message}`);
  if (!empresa) return 'ignorado: empresa não encontrada';

  // O valor só precisa conferir para ATIVAR ou registrar a assinatura. Aceita o preço cheio e, só para
  // empresa com desconto aprovado no banco, o preço com 20% a menos. Pausa e cancelamento são sempre processados.
  if (assinatura.status === 'authorized' || assinatura.status === 'pending') {
    const valorOk =
      assinatura.moeda === 'BRL' && valorDeAssinaturaAceito(assinatura.valor, plano.price, empresa.desconto_status, plano.id);
    if (!valorOk) {
      console.warn('[assinatura-sync] valor/moeda não confere com o plano', { preapproval: assinatura.id, plano: plano.id });
      return 'ignorado: valor não confere';
    }
  }

  const agora = new Date().toISOString();
  const atualId = empresa.mp_preapproval_id;

  if (assinatura.status === 'authorized') {
    if (atualId && atualId !== assinatura.id) {
      // Já existe outra assinatura ligada à empresa. Se ela estiver ativa, fica só a mais nova
      // (evita cobrar duas vezes quem trocou de plano). Pendente/pausada não é mexida.
      const atual = await buscarAssinatura(atualId);
      if (atual.status === 'authorized') {
        if (maisNova(atual, assinatura)) {
          await cancelarAssinatura(assinatura.id);
          return 'cancelada: assinatura mais antiga duplicada';
        }
        await cancelarAssinatura(atualId);
      }
    }
    const { error } = await admin
      .from('empresas')
      .update({
        plano: plano.id,
        mp_preapproval_id: assinatura.id,
        assinatura_status: 'authorized',
        assinatura_atualizada_em: agora,
      })
      .eq('id', empresa.id);
    if (error) throw new Error(`Falha ao ativar plano: ${error.message}`);
    return `plano ${plano.id} ativo`;
  }

  if (assinatura.status === 'paused' || assinatura.status === 'cancelled') {
    // Só rebaixa se for a assinatura atual da empresa (uma antiga cancelada não mexe).
    if (atualId !== assinatura.id) return 'ignorado: não é a assinatura atual';
    const dados: DadosPlanoEmpresa = {
      plano: empresa.plano,
      assinatura_status: empresa.assinatura_status,
      mp_preapproval_id: empresa.mp_preapproval_id,
      promo_ate: empresa.promo_ate ?? null,
      promo_plano: empresa.promo_plano ?? null,
    };
    // Se a cortesia ainda vale, o Pro promocional permanece. As colunas promo_* não são apagadas.
    const planoDepois = planoAposFimDaAssinaturaPaga(dados);
    const { error } = await admin
      .from('empresas')
      .update({ plano: planoDepois, assinatura_status: assinatura.status, assinatura_atualizada_em: agora })
      .eq('id', empresa.id);
    if (error) throw new Error(`Falha ao rebaixar plano: ${error.message}`);
    return planoDepois === 'gratis'
      ? `plano voltou para gratis (${assinatura.status})`
      : `promo mantida (${planoDepois}) após ${assinatura.status}`;
  }

  if (assinatura.status === 'pending') {
    if (atualId && atualId !== assinatura.id) return 'ignorado: já existe outra assinatura';
    const { error } = await admin
      .from('empresas')
      .update({ mp_preapproval_id: assinatura.id, assinatura_status: 'pending', assinatura_atualizada_em: agora })
      .eq('id', empresa.id);
    if (error) throw new Error(`Falha ao registrar assinatura pendente: ${error.message}`);
    return 'pendente registrada';
  }

  return `ignorado: status ${assinatura.status}`;
}