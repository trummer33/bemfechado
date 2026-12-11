/**
 * Benchmark de modelos xAI. A chave vem de --env-file e nunca é impressa.
 * Uso: node --env-file=.env.local --experimental-transform-types scripts/benchmark-ia.mts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import {
  ESQUEMA_EXTRACAO,
  ESQUEMA_OBJECAO,
  chamarXaiJson,
  ErroXai,
  normalizarExtracao,
  sistemaExtracao,
  SISTEMA_OBJECAO,
  promptObjecao,
} from '../lib/ia/nucleo.ts';

const key = process.env.XAI_API_KEY;
if (!key) { console.log('XAI_API_KEY ausente'); process.exit(2); }

const CONVERSA = `[02/12/2026, 14:31] Maria Souza: Oi, quanto fica o jogo de 4 pneus aro 15?
[02/12/2026, 14:40] Auto Peças Silva: Boa tarde, Maria! O jogo de 4 pneus aro 15 com instalação e alinhamento fica R$ 1.600,00.
[02/12/2026, 14:45] Auto Peças Silva: À vista no Pix consigo por R$ 1.480,00.
[02/12/2026, 14:52] Maria Souza: Vou ver com meu marido. Meu número é (67) 99812-3456`;

const FOLLOWUP_SCHEMA = {
  name: 'followup_whatsapp',
  schema: {
    type: 'object',
    properties: {
      curta_direta: { type: 'string' },
      quebra_objecao: { type: 'string' },
      ultima_chamada: { type: 'string' },
    },
    required: ['curta_direta', 'quebra_objecao', 'ultima_chamada'],
    additionalProperties: false,
  },
};

const FOLLOWUP_SYS = `Você escreve 3 follow-ups curtos de WhatsApp em português do Brasil, em primeira pessoa, sem markdown, sem travessão, sem inventar desconto ou prazo. Responda só com o JSON pedido.`;

function qualidadeExtracao(d: ReturnType<typeof normalizarExtracao>) {
  const ok = {
    nome: d.cliente_nome === 'Maria Souza',
    zap: d.cliente_whatsapp === '67998123456',
    item: !!d.item_orcado && /pneu/i.test(d.item_orcado),
    valor: d.valor === 1480,
    data: d.data === '2026-12-02',
  };
  return { ...ok, pontos: Object.values(ok).filter(Boolean).length };
}
function qualidadeFoto(d: ReturnType<typeof normalizarExtracao>) {
  const ok = {
    nome: d.cliente_nome === 'Carlos Andrade',
    zap: d.cliente_whatsapp === '67998765432',
    item: !!d.item_orcado && /sofá|sofa/i.test(d.item_orcado),
    valor: d.valor === 2300,
    data: d.data === '2026-12-01',
  };
  return { ...ok, pontos: Object.values(ok).filter(Boolean).length };
}
function qualidadeTextos(textos: string[]) {
  const junto = textos.join(' | ');
  const inventou = /%\s*de desconto|brinde|garantia de \d|balanceamento|acompanhamento completo/i.test(junto);
  const emoji = /[\p{Extended_Pictographic}]/u.test(junto);
  const markdown = /\*\*|__|—/.test(junto);
  return { n: textos.length, inventou, emoji, markdown, chars: textos.reduce((a, t) => a + t.length, 0) };
}

const aliasForaDaLista = [
  'grok-4-fast-non-reasoning',
  'grok-4-1-fast-non-reasoning',
  'grok-3-fast',
  'grok-3-mini',
  'grok-code-fast-1',
  'grok-4-fast',
];

const candidatos = [
  { id: 'grok-3-mini', effort: undefined as string | undefined, why: 'atual (baseline)' },
  { id: 'grok-4.20-0309-non-reasoning', effort: undefined, why: 'lista: não raciocina, texto+imagem' },
  { id: 'grok-4.3', effort: 'none', why: 'lista: raciocínio desligado' },
  { id: 'grok-4.3', effort: 'low', why: 'lista: padrão atual da visão' },
];

async function uma(label: string, modelo: string, effort: string | undefined, fn: (p: { apiKey: string; modelo: string }) => Promise<unknown>) {
  const t0 = Date.now();
  try {
    const out = await fn({ apiKey: key!, modelo });
    return { label, modelo, effort: effort ?? '-', ms: Date.now() - t0, ok: true, out };
  } catch (e) {
    const msg = e instanceof ErroXai ? `${e.status} ${(e.message || '').replace(/Bearer\s+\S+/gi, '[redacted]').slice(0, 160)}` : String(e).replace(/Bearer\s+\S+/gi, '[redacted]').slice(0, 160);
    return { label, modelo, effort: effort ?? '-', ms: Date.now() - t0, ok: false, erro: msg };
  }
}

// 1) Descobrir quais aliases existem (1 chamada mínima)
console.log('=== aliases fora da lista (existência) ===');
for (const id of aliasForaDaLista) {
  const r = await uma('ping', id, undefined, ({ apiKey, modelo }) =>
    chamarXaiJson({
      apiKey, modelo, sistema: 'Responda só com JSON.', usuario: 'Diga olá.',
      esquema: { name: 'ping', schema: { type: 'object', properties: { ok: { type: 'string' } }, required: ['ok'], additionalProperties: false } },
      maxTokens: 20, timeoutMs: 12_000, tentativas: 1, temperatura: 0,
    }),
  );
  console.log(`  ${id}: ${r.ok ? 'OK ' + r.ms + 'ms' : 'FALHOU ' + r.erro}`);
}

const fotoPath = 'D:/tmp/v5-orcamento-exemplo.jpg';
let dataUrl: string | null = null;
try { dataUrl = 'data:image/jpeg;base64,' + readFileSync(fotoPath).toString('base64'); } catch { console.log('foto ausente, pulando visão'); }

const linhas: string[] = [];
function log(s: string) { console.log(s); linhas.push(s); }

for (const c of candidatos) {
  log(`\n======== ${c.id} effort=${c.effort ?? '-'} (${c.why}) ========`);
  const extra = { tentativas: 1 as const, timeoutMs: 20_000, fetchImpl: undefined as undefined, ...(c.effort ? {} : {}) };

  // hook effort into chamarXaiJson via wrapping fetch? We'll pass after we add support.
  // For now, inject by temporarily patching: use a custom fetch that... no, better add reasoningEffort in the call below after code update.
  // In this first run, only non-effort models + we'll add effort in the script body directly if needed.

  const r1 = await uma('extrair', c.id, c.effort, async ({ apiKey, modelo }) => {
    const bruto = await chamarComEffort(apiKey, modelo, c.effort, {
      sistema: sistemaExtracao('Auto Peças Silva', '2026-12-04'),
      usuario: `Conversa colada:\n"""\n${CONVERSA}\n"""`,
      esquema: ESQUEMA_EXTRACAO,
      maxTokens: 400,
      temperatura: 0,
    });
    return normalizarExtracao(bruto, new Date('2026-12-04T15:00:00Z'));
  });
  if (r1.ok) {
    const q = qualidadeExtracao(r1.out as ReturnType<typeof normalizarExtracao>);
    log(`  extrair  ${r1.ms}ms  qualidade ${q.pontos}/5  ${JSON.stringify(r1.out)}`);
  } else log(`  extrair  ${r1.ms}ms  FALHOU ${r1.erro}`);

  const r2 = await uma('objecao', c.id, c.effort, async ({ apiKey, modelo }) => {
    const bruto = await chamarComEffort(apiKey, modelo, c.effort, {
      sistema: SISTEMA_OBJECAO,
      usuario: promptObjecao('tá caro, vi mais barato na outra loja', { nome: 'Auto Peças Silva', segmento: 'Autopeças' }, { clienteNome: 'Maria Souza', item: 'Jogo de 4 pneus aro 15 com instalação', valor: 1480 }),
      esquema: ESQUEMA_OBJECAO,
      maxTokens: 500,
      temperatura: 0.5,
    }) as Record<string, string>;
    return [bruto.resposta_empatia, bruto.resposta_alternativa, bruto.resposta_curta].filter(Boolean);
  });
  if (r2.ok) {
    const q = qualidadeTextos(r2.out as string[]);
    log(`  objecao  ${r2.ms}ms  n=${q.n} inventou=${q.inventou} emoji=${q.emoji} md=${q.markdown} chars=${q.chars}`);
    log(`           ${(r2.out as string[]).map((t) => t.slice(0, 140)).join(' || ')}`);
  } else log(`  objecao  ${r2.ms}ms  FALHOU ${r2.erro}`);

  const r3 = await uma('followup', c.id, c.effort, async ({ apiKey, modelo }) => {
    const bruto = await chamarComEffort(apiKey, modelo, c.effort, {
      sistema: FOLLOWUP_SYS,
      usuario: 'Empresa: Auto Peças Silva. Cliente: Maria (chame de "Maria"). Item: jogo de 4 pneus aro 15. Valor: R$ 1.480,00. Objeção: achou caro. Tempo sem resposta: 12 horas. Gere as 3 abordagens.',
      esquema: FOLLOWUP_SCHEMA,
      maxTokens: 500,
      temperatura: 0.6,
    }) as Record<string, string>;
    return [bruto.curta_direta, bruto.quebra_objecao, bruto.ultima_chamada].filter(Boolean);
  });
  if (r3.ok) {
    const q = qualidadeTextos(r3.out as string[]);
    log(`  followup ${r3.ms}ms  n=${q.n} inventou=${q.inventou} emoji=${q.emoji} md=${q.markdown} chars=${q.chars}`);
    log(`           ${(r3.out as string[]).map((t) => t.slice(0, 140)).join(' || ')}`);
  } else log(`  followup ${r3.ms}ms  FALHOU ${r3.erro}`);

  if (dataUrl) {
    const r4 = await uma('foto', c.id, c.effort, async ({ apiKey, modelo }) => {
      const bruto = await chamarComEffort(apiKey, modelo, c.effort, {
        sistema: sistemaExtracao('Móveis Bela Casa', '2026-12-04'),
        usuario: [
          { type: 'image_url', image_url: { url: dataUrl!, detail: 'high' } },
          { type: 'text', text: 'Leia este orçamento e preencha os campos.' },
        ],
        esquema: ESQUEMA_EXTRACAO,
        maxTokens: 400,
      });
      return normalizarExtracao(bruto, new Date('2026-12-04T15:00:00Z'));
    });
    if (r4.ok) {
      const q = qualidadeFoto(r4.out as ReturnType<typeof normalizarExtracao>);
      log(`  foto     ${r4.ms}ms  qualidade ${q.pontos}/5  ${JSON.stringify(r4.out)}`);
    } else log(`  foto     ${r4.ms}ms  FALHOU ${r4.erro}`);
  }
}

async function chamarComEffort(
  apiKey: string,
  modelo: string,
  effort: string | undefined,
  c: { sistema: string; usuario: string | import('../lib/ia/nucleo.ts').ParteConteudo[]; esquema: { name: string; schema: Record<string, unknown> }; maxTokens: number; temperatura?: number },
) {
  // Inline fetch so we can send reasoning_effort without changing nucleo yet.
  const corpo: Record<string, unknown> = {
    model: modelo,
    max_tokens: c.maxTokens,
    response_format: { type: 'json_schema', json_schema: { name: c.esquema.name, strict: true, schema: c.esquema.schema } },
    messages: [
      { role: 'system', content: c.sistema },
      { role: 'user', content: c.usuario },
    ],
  };
  if (typeof c.temperatura === 'number') corpo.temperature = c.temperatura;
  if (effort) corpo.reasoning_effort = effort;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch('https://api.x.ai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(corpo),
      signal: ctrl.signal,
    });
    const json = await res.json().catch(() => null) as { choices?: Array<{ message?: { content?: string | null } }>; error?: { message?: string } | string } | null;
    if (!res.ok) {
      const detalhe = typeof json?.error === 'string' ? json.error : json?.error?.message;
      throw new ErroXai(`xAI respondeu ${res.status}${detalhe ? `: ${detalhe.slice(0, 200)}` : ''}`, res.status, false);
    }
    const conteudo = json?.choices?.[0]?.message?.content;
    if (!conteudo) throw new ErroXai('vazia', 502, true);
    const { extrairJson } = await import('../lib/ia/nucleo.ts');
    return extrairJson(conteudo);
  } finally {
    clearTimeout(timer);
  }
}

writeFileSync('D:/tmp/benchmark-ia.txt', linhas.join('\n'), 'utf8');
console.log('\nGravado em D:\\tmp\\benchmark-ia.txt');



