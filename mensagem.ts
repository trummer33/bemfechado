/**
 * Mensagens de WhatsApp do Bem Fechado.
 * Chama a IA já configurada (/api/gerar-followup). Se a rota falhar, demorar
 * ou não tiver chave, usa mensagens prontas locais: o botão sempre funciona.
 */
import { formatBRL } from './format';
import { OBJECAO_LABELS, type Orcamento } from './types';
import { somenteDigitos, tentarGerarLinkWhatsApp } from './whatsapp';
import { isIdRamo, modelosDoRamo, preencherModelo } from './ramos';

export type EstiloMensagem = 'curta_direta' | 'quebra_objecao' | 'ultima_chamada';
export type TextosMensagem = Record<EstiloMensagem, string>;

export const ESTILOS_MENSAGEM: { chave: EstiloMensagem; label: string }[] = [
  { chave: 'curta_direta', label: 'Curta' },
  { chave: 'quebra_objecao', label: 'Tirar a dúvida' },
  { chave: 'ultima_chamada', label: 'Último lembrete' },
];

export interface ResultadoMensagens {
  textos: TextosMensagem;
  origem: 'ia' | 'pronta';
}

const TIMEOUT_MS = 12_000;

export function primeiroNome(nome: string): string {
  const limpo = nome.trim();
  return limpo.split(/\s+/)[0] || limpo;
}

/** Qual versão mostrar primeiro, pelo tempo parado e pelo motivo anotado. */
export function estiloSugerido(o: Pick<Orcamento, 'objecao'>, horasParado: number): EstiloMensagem {
  if (horasParado >= 96) return 'ultima_chamada';
  if (o.objecao && o.objecao !== 'sem_resposta') return 'quebra_objecao';
  return 'curta_direta';
}

/** Mensagens prontas, usadas quando a IA não responde. */
export function mensagensProntas(o: Orcamento, nomeEmpresa: string, ramo: string | null = null): TextosMensagem {
  const nome = primeiroNome(o.cliente_nome);
  const item = o.item_orcado.trim();
  const valor = o.valor > 0 ? formatBRL(o.valor) : '';
  const empresa = nomeEmpresa.trim();
  const apresentacao =
    empresa && empresa !== 'Minha Empresa' ? ` Aqui é da ${empresa}.` : '';

  let duvida: string;
  switch (o.objecao) {
    case 'preco':
      duvida = `${nome}, sei que ${valor || 'o valor'} pesa no bolso. Consigo ver um parcelamento ou uma opção que caiba melhor pra você no ${item}. Quer que eu veja?`;
      break;
    case 'prazo':
      duvida = `${nome}, sobre o prazo do ${item}: consigo ver uma data melhor pra você. Qual dia seria ideal?`;
      break;
    case 'pensando':
      duvida = `${nome}, sem pressa! Se ajudar, te mando um resumo rapidinho do ${item} com o valor e o que está incluso pra você decidir com calma.`;
      break;
    case 'concorrencia':
      duvida = `${nome}, faz sentido comparar. Se me contar o que achou da outra proposta do ${item}, vejo o que consigo melhorar por aqui. Pode ser?`;
      break;
    default:
      duvida = `${nome}, ficou alguma dúvida sobre o ${item}? Posso explicar rapidinho o que está incluso${valor ? ` nos ${valor}` : ''} ou ajustar alguma coisa.`;
  }

  if (isIdRamo(ramo) && ramo !== 'outro') {
    const m = modelosDoRamo(ramo);
    const vars = { nome, item, valor, empresa };
    return {
      curta_direta: preencherModelo(m.lembrete, vars),
      quebra_objecao: duvida,
      ultima_chamada: preencherModelo(m.ultimo, vars),
    };
  }

  return {
    curta_direta: `Oi ${nome}, tudo bem?${apresentacao} Conseguiu ver o orçamento do ${item}? Qualquer dúvida, é só me chamar.`,
    quebra_objecao: duvida,
    ultima_chamada: `${nome}, consigo segurar as condições do ${item} só por mais alguns dias. Ainda faz sentido pra você ou deixo pra uma próxima?`,
  };
}

function campoTexto(o: Record<string, unknown>, chave: string): string | null {
  const v = o[chave];
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function lerRespostaIA(data: unknown): { textos: TextosMensagem; fonte: unknown } | null {
  if (!data || typeof data !== 'object') return null;
  const o = data as Record<string, unknown>;
  const curta = campoTexto(o, 'curta_direta');
  const duvida = campoTexto(o, 'quebra_objecao');
  const ultima = campoTexto(o, 'ultima_chamada');
  if (!curta || !duvida || !ultima) return null;
  return {
    textos: { curta_direta: curta, quebra_objecao: duvida, ultima_chamada: ultima },
    fonte: o.fonte,
  };
}

/** Acrescenta a assinatura no fim (ex.: "João, Loja Silva"). Sem assinatura configurada, devolve o texto como está. */
export function assinarMensagem(texto: string, assinatura: string, nomeEmpresa: string): string {
  const quem = assinatura.trim();
  if (!quem || !texto.trim()) return texto;
  const empresa = nomeEmpresa.trim();
  const linha = empresa && empresa !== 'Minha Empresa' && !quem.toLowerCase().includes(empresa.toLowerCase()) ? `${quem}, ${empresa}` : quem;
  return texto.trimEnd().endsWith(linha) ? texto : `${texto.trimEnd()}\n\n${linha}`;
}

/** Gera as 3 versões da mensagem. Nunca lança: em qualquer falha devolve as prontas. */
export async function gerarMensagens(
  o: Orcamento,
  horasParado: number,
  nomeEmpresa: string,
  ramo: string | null = null,
): Promise<ResultadoMensagens> {
  const prontas: ResultadoMensagens = { textos: mensagensProntas(o, nomeEmpresa, ramo), origem: 'pronta' };
  if (!(o.valor > 0)) return prontas;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch('/api/gerar-followup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        cliente_nome: o.cliente_nome.slice(0, 120),
        item_orcado: o.item_orcado.slice(0, 300),
        valor: o.valor,
        objecao: o.objecao ? OBJECAO_LABELS[o.objecao] : '',
        horas_sem_resposta: Math.min(24 * 365, Math.max(0, Math.floor(horasParado))),
        nome_empresa: nomeEmpresa.slice(0, 120),
        ...(isIdRamo(ramo) ? { ramo } : {}),
      }),
    });
    if (!res.ok) return prontas;
    const lido = lerRespostaIA(await res.json());
    if (!lido) return prontas;
    return { textos: lido.textos, origem: lido.fonte === 'xai' ? 'ia' : 'pronta' };
  } catch {
    return prontas;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Link https://wa.me/55<número>?text=... sem duplicar o 55
 * (número que já começa com 55 e tem 12 ou 13 dígitos fica como está).
 */
export function linkWhatsApp(telefone: string, texto: string): string {
  const pronto = tentarGerarLinkWhatsApp(telefone, texto);
  if (pronto) return pronto;
  const d = somenteDigitos(telefone);
  const numero = d.startsWith('55') && (d.length === 12 || d.length === 13) ? d : `55${d}`;
  const query = texto.trim() ? `?text=${encodeURIComponent(texto.trim())}` : '';
  return `https://wa.me/${numero}${query}`;
}