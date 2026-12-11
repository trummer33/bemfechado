/**
 * Ramos de atividade e modelos de mensagem por ramo (Bem Fechado).
 * Os ids batem com a CHECK empresas_ramo_valido (migration 0010).
 * Sem imports para rodar também nos testes do Node.
 *
 * Variáveis dos modelos: {nome} (primeiro nome do cliente), {item}, {valor}, {empresa}, {link}.
 */

export const IDS_RAMO = [
  'pintor',
  'ar_condicionado',
  'eletricista',
  'encanador',
  'marceneiro',
  'construcao',
  'limpeza',
  'loja',
  'autopecas',
  'oficina',
  'beleza',
  'outro',
] as const;

export type IdRamo = (typeof IDS_RAMO)[number];

export type ModelosRamo = {
  /** Mensagem que acompanha o link do orçamento. */
  envio: string;
  /** Lembrete leve depois de alguns dias. */
  lembrete: string;
  /** Último lembrete, sem pressão. */
  ultimo: string;
  /** Cobrança gentil depois do aceite. */
  cobranca: string;
  /** Pedido de avaliação no Google. */
  avaliacao: string;
};

export type Ramo = {
  id: IdRamo;
  nome: string;
  /** Como a IA deve chamar o trabalho ("serviço de pintura"). */
  servico: string;
  /** Dica de vocabulário para a IA. */
  dicaIa: string;
  modelos: ModelosRamo;
};

const PADRAO: ModelosRamo = {
  envio: 'Oi, {nome}! Aqui é da {empresa}. Segue o orçamento de {item}: {link}\nPor esse link você vê os detalhes, aceita e paga com Pix. Qualquer dúvida, me chama.',
  lembrete: 'Oi, {nome}, tudo bem? Conseguiu ver o orçamento de {item}? Se ficou alguma dúvida, me fala que eu explico.',
  ultimo: '{nome}, estou fechando a agenda dos próximos dias. Ainda faz sentido o orçamento de {item} pra você? Se não for o momento, tudo bem.',
  cobranca: 'Oi, {nome}! Passando para lembrar do pagamento de {valor} referente a {item}. O Pix está no link do orçamento: {link}\nObrigado!',
  avaliacao: 'Oi, {nome}! Obrigado pela confiança no serviço. Se puder, deixe uma avaliação da {empresa} no Google, ajuda muito: {link}',
};

export const RAMOS: readonly Ramo[] = [
  {
    id: 'pintor',
    nome: 'Pintura',
    servico: 'serviço de pintura',
    dicaIa: 'Pintor residencial ou comercial: fale de acabamento, preparação da parede, material, prazo de obra e sinal para comprar tinta.',
    modelos: {
      ...PADRAO,
      envio: 'Oi, {nome}! Aqui é da {empresa}. Segue o orçamento da pintura ({item}): {link}\nNo link estão os itens, o prazo e o Pix para o sinal do material. Qualquer dúvida, me chama.',
      lembrete: 'Oi, {nome}, tudo bem? Conseguiu ver o orçamento da pintura? Se quiser, ajusto algum cômodo ou o tipo de tinta.',
      ultimo: '{nome}, estou montando a agenda de obras das próximas semanas. Ainda quer fazer a pintura ({item})? Se não for agora, sem problema.',
    },
  },
  {
    id: 'ar_condicionado',
    nome: 'Ar-condicionado',
    servico: 'serviço de ar-condicionado',
    dicaIa: 'Técnico de ar-condicionado: instalação, limpeza, manutenção preventiva, BTUs, garantia do serviço e agendamento de visita.',
    modelos: {
      ...PADRAO,
      envio: 'Oi, {nome}! Aqui é da {empresa}. Segue o orçamento do ar-condicionado ({item}): {link}\nNo link você aceita e já pode pagar com Pix. Me fala o melhor dia para a visita.',
      lembrete: 'Oi, {nome}, tudo certo? Sobre o orçamento do ar ({item}): tenho horários livres esta semana. Quer que eu reserve um para você?',
      ultimo: '{nome}, com o calor a agenda enche rápido. Ainda quer fazer o serviço do ar ({item})? Se preferir deixar para depois, tudo bem.',
    },
  },
  {
    id: 'eletricista',
    nome: 'Elétrica',
    servico: 'serviço elétrico',
    dicaIa: 'Eletricista: segurança da instalação, quadro, disjuntores, tomadas, chuveiro, material incluso e prazo.',
    modelos: {
      ...PADRAO,
      envio: 'Oi, {nome}! Aqui é da {empresa}. Segue o orçamento do serviço elétrico ({item}): {link}\nNo link estão os itens e o Pix. Qualquer dúvida sobre o material, me chama.',
      lembrete: 'Oi, {nome}, tudo bem? Ficou alguma dúvida no orçamento do serviço elétrico? Posso explicar cada item por aqui.',
    },
  },
  {
    id: 'encanador',
    nome: 'Hidráulica',
    servico: 'serviço de hidráulica',
    dicaIa: 'Encanador: vazamento, troca de registro, caixa d’água, desentupimento, urgência e garantia.',
    modelos: PADRAO,
  },
  {
    id: 'marceneiro',
    nome: 'Marcenaria e móveis',
    servico: 'móveis sob medida',
    dicaIa: 'Marceneiro ou montador: medidas, material (MDF), acabamento, prazo de produção e entrada para começar.',
    modelos: PADRAO,
  },
  {
    id: 'construcao',
    nome: 'Construção e reforma',
    servico: 'obra',
    dicaIa: 'Pedreiro, gesseiro ou reforma: etapas da obra, material, mão de obra, prazo e sinal.',
    modelos: PADRAO,
  },
  {
    id: 'limpeza',
    nome: 'Limpeza e jardinagem',
    servico: 'serviço de limpeza',
    dicaIa: 'Limpeza, diarista ou jardinagem: frequência, tamanho do local, materiais e dia da semana.',
    modelos: PADRAO,
  },
  {
    id: 'loja',
    nome: 'Loja',
    servico: 'pedido',
    dicaIa: 'Loja que vende pelo WhatsApp: produto separado, estoque, retirada ou entrega, forma de pagamento.',
    modelos: {
      ...PADRAO,
      envio: 'Oi, {nome}! Aqui é da {empresa}. Segue o orçamento de {item}: {link}\nPelo link você confirma o pedido e paga com Pix.',
      lembrete: 'Oi, {nome}, tudo bem? O {item} que você pediu ainda está separado aqui. Quer que eu mantenha a reserva?',
      ultimo: '{nome}, vou liberar a reserva do {item} amanhã. Se ainda quiser, é só me avisar por aqui.',
    },
  },
  {
    id: 'autopecas',
    nome: 'Autopeças',
    servico: 'peça',
    dicaIa: 'Autopeças: aplicação no veículo, marca da peça, garantia, retirada no balcão ou entrega.',
    modelos: {
      ...PADRAO,
      lembrete: 'Oi, {nome}, tudo bem? A peça ({item}) ainda está separada aqui. Quer que eu mantenha para você?',
    },
  },
  {
    id: 'oficina',
    nome: 'Oficina mecânica',
    servico: 'serviço no carro',
    dicaIa: 'Oficina: diagnóstico, peças e mão de obra, segurança do veículo, prazo de entrega do carro.',
    modelos: PADRAO,
  },
  {
    id: 'beleza',
    nome: 'Beleza e estética',
    servico: 'atendimento',
    dicaIa: 'Salão ou estética: horário, procedimento, cuidados e reserva da agenda.',
    modelos: PADRAO,
  },
  {
    id: 'outro',
    nome: 'Outro serviço',
    servico: 'serviço',
    dicaIa: 'Prestador de serviço em geral.',
    modelos: PADRAO,
  },
];

export function isIdRamo(v: unknown): v is IdRamo {
  return typeof v === 'string' && (IDS_RAMO as readonly string[]).includes(v);
}

export function ramoPorId(id: unknown): Ramo | null {
  return RAMOS.find((r) => r.id === id) ?? null;
}

/** Troca {variáveis} pelo valor. Variável sem valor some junto com espaços extras. */
export function preencherModelo(modelo: string, vars: Partial<Record<'nome' | 'item' | 'valor' | 'empresa' | 'link', string>>): string {
  const empresa = (vars.empresa ?? '').trim();
  let base = modelo;
  if (!empresa || empresa === 'Minha Empresa') {
    base = base.replace(/ ?Aqui é da \{empresa\}\./g, '').replace(/da \{empresa\}/g, 'do nosso trabalho');
  }
  return base
    .replace(/\{(nome|item|valor|empresa|link)\}/g, (_, k: keyof typeof vars) => (vars[k] ?? '').trim())
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.!?:])/g, '$1')
    .trim();
}

export function modelosDoRamo(id: unknown): ModelosRamo {
  return ramoPorId(id)?.modelos ?? PADRAO;
}
