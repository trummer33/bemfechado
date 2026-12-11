import { readFileSync } from 'node:fs';
import { ESQUEMA_EXTRACAO, ESQUEMA_OBJECAO, ErroXai, extrairJson, normalizarExtracao, sistemaExtracao, SISTEMA_OBJECAO, promptObjecao, type ParteConteudo } from '../lib/ia/nucleo.ts';
const key = process.env.XAI_API_KEY!;
const CONVERSA = `[02/12/2026, 14:31] Maria Souza: Oi, quanto fica o jogo de 4 pneus aro 15?
[02/12/2026, 14:40] Auto Peças Silva: Boa tarde, Maria! O jogo de 4 pneus aro 15 com instalação e alinhamento fica R$ 1.600,00.
[02/12/2026, 14:45] Auto Peças Silva: À vista no Pix consigo por R$ 1.480,00.
[02/12/2026, 14:52] Maria Souza: Vou ver com meu marido. Meu número é (67) 99812-3456`;
const foto = 'data:image/jpeg;base64,' + readFileSync('D:/tmp/v5-orcamento-exemplo.jpg').toString('base64');
const FOLLOWUP = { name: 'followup_whatsapp', schema: { type: 'object', properties: { curta_direta: { type: 'string' }, quebra_objecao: { type: 'string' }, ultima_chamada: { type: 'string' } }, required: ['curta_direta', 'quebra_objecao', 'ultima_chamada'], additionalProperties: false } };
async function call(modelo: string, sistema: string, usuario: string | ParteConteudo[], esquema: { name: string; schema: Record<string, unknown> }, maxTokens: number, temperatura?: number) {
  const corpo: Record<string, unknown> = { model: modelo, max_tokens: maxTokens, response_format: { type: 'json_schema', json_schema: { name: esquema.name, strict: true, schema: esquema.schema } }, messages: [{ role: 'system', content: sistema }, { role: 'user', content: usuario }] };
  if (temperatura != null) corpo.temperature = temperatura;
  const t0 = Date.now();
  const res = await fetch('https://api.x.ai/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify(corpo) });
  const json = await res.json() as { choices?: Array<{ message?: { content?: string | null } }>; error?: { message?: string } | string };
  const ms = Date.now() - t0;
  if (!res.ok) {
    const d = typeof json.error === 'string' ? json.error : json.error?.message;
    throw new ErroXai(`${res.status} ${(d||'').slice(0,160)}`, res.status, false);
  }
  return { ms, bruto: extrairJson(json.choices?.[0]?.message?.content || '{}') };
}
const models = ['grok-4-1-fast-non-reasoning', 'grok-4-fast-non-reasoning'];
for (const modelo of models) {
  console.log('\n========', modelo, '========');
  for (let i = 1; i <= 2; i++) {
    try {
      const e = await call(modelo, sistemaExtracao('Auto Peças Silva', '2026-12-04'), `Conversa colada:\n"""\n${CONVERSA}\n"""`, ESQUEMA_EXTRACAO, 400, 0);
      const d = normalizarExtracao(e.bruto, new Date('2026-12-04T15:00:00Z'));
      const pts = [d.cliente_nome==='Maria Souza', d.cliente_whatsapp==='67998123456', /pneu/i.test(d.item_orcado||''), d.valor===1480, d.data==='2026-12-02'].filter(Boolean).length;
      console.log(`  extrair  r${i} ${e.ms}ms  ${pts}/5  ${JSON.stringify(d)}`);
    } catch (err) { console.log('  extrair FALHOU', err instanceof Error ? err.message.slice(0,160) : err); }
    try {
      const e = await call(modelo, SISTEMA_OBJECAO, promptObjecao('tá caro, vi mais barato na outra loja', { nome: 'Auto Peças Silva', segmento: 'Autopeças' }, { clienteNome: 'Maria Souza', item: 'Jogo de 4 pneus aro 15 com instalação', valor: 1480 }), ESQUEMA_OBJECAO, 500, 0.5);
      const o = e.bruto as Record<string,string>;
      const t = [o.resposta_empatia, o.resposta_alternativa, o.resposta_curta];
      console.log(`  objecao  r${i} ${e.ms}ms  n=${t.filter(Boolean).length} inventou=${/%|brinde|balanceamento/i.test(t.join(' '))}  ${t.map(x=> (x||'').slice(0,110)).join(' || ')}`);
    } catch (err) { console.log('  objecao FALHOU', err instanceof Error ? err.message.slice(0,160) : err); }
    try {
      const e = await call(modelo, 'Você escreve 3 follow-ups curtos de WhatsApp em português do Brasil, em primeira pessoa, sem markdown, sem travessão, sem inventar desconto ou prazo. Responda só com o JSON pedido.', 'Empresa: Auto Peças Silva. Cliente: Maria. Item: jogo de 4 pneus aro 15. Valor: R$ 1.480,00. Objeção: achou caro. Tempo sem resposta: 12 horas. Gere as 3 abordagens.', FOLLOWUP, 500, 0.6);
      const o = e.bruto as Record<string,string>;
      const t = [o.curta_direta, o.quebra_objecao, o.ultima_chamada];
      console.log(`  followup r${i} ${e.ms}ms  n=${t.filter(Boolean).length} inventou=${/%|brinde/i.test(t.join(' '))}  ${t.map(x=> (x||'').slice(0,110)).join(' || ')}`);
    } catch (err) { console.log('  followup FALHOU', err instanceof Error ? err.message.slice(0,160) : err); }
    try {
      const e = await call(modelo, sistemaExtracao('Móveis Bela Casa', '2026-12-04'), [{ type: 'image_url', image_url: { url: foto, detail: 'high' } }, { type: 'text', text: 'Leia este orçamento e preencha os campos.' }], ESQUEMA_EXTRACAO, 400);
      const d = normalizarExtracao(e.bruto, new Date('2026-12-04T15:00:00Z'));
      const pts = [d.cliente_nome==='Carlos Andrade', d.cliente_whatsapp==='67998765432', /sofa|sofá/i.test(d.item_orcado||''), d.valor===2300, d.data==='2026-12-01'].filter(Boolean).length;
      console.log(`  foto     r${i} ${e.ms}ms  ${pts}/5  ${JSON.stringify(d)}`);
    } catch (err) { console.log('  foto FALHOU', err instanceof Error ? err.message.slice(0,160) : err); }
  }
}
