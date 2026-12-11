// Teste real das funções de IA com a chave já configurada no .env.local (o valor nunca é mostrado).
// Uso: node --env-file=.env.local --experimental-transform-types scripts/testar-ia-ao-vivo.mts [foto.jpg]
import { readFileSync } from 'node:fs';
import { ErroXai, chamarXaiJson, ESQUEMA_EXTRACAO, executarExtracao, executarObjecao, modeloTexto, modeloVisao, normalizarExtracao, sistemaExtracao } from '../lib/ia/nucleo.ts';

const apiKey = process.env.XAI_API_KEY;
console.log('XAI_API_KEY configurada:', Boolean(apiKey));
console.log('XAI_MODEL configurada:', Boolean(process.env.XAI_MODEL), '-> modelo de texto:', modeloTexto(process.env));
console.log('XAI_VISION_MODEL configurada:', Boolean(process.env.XAI_VISION_MODEL), '-> modelo de visão padrão:', modeloVisao(process.env));
if (!apiKey) process.exit(2);

const conversa = `[02/12/2026, 14:31] Maria Souza: Oi, boa tarde! Quanto fica o jogo de 4 pneus aro 15 pro meu Onix?
[02/12/2026, 14:40] Auto Peças Silva: Boa tarde, Maria! O jogo de 4 pneus aro 15 com instalação e alinhamento fica R$ 1.600,00.
[02/12/2026, 14:45] Auto Peças Silva: À vista no Pix consigo por R$ 1.480,00.
[02/12/2026, 14:52] Maria Souza: Entendi. Vou ver com meu marido e te falo. Meu outro número é (67) 99812-3456`;

console.log('\n1) Conversa colada');
let t0 = Date.now();
const r1 = await executarExtracao({ texto: conversa, nomeEmpresa: 'Auto Peças Silva' }, { apiKey, modeloTexto: modeloTexto(process.env), modeloVisao: modeloVisao(process.env) });
console.log(JSON.stringify(r1), `${Date.now() - t0} ms`);

console.log('\n2) Objeção "tá caro" com contexto');
t0 = Date.now();
const r2 = await executarObjecao('tá caro, vi mais barato na outra loja', { nome: 'Auto Peças Silva', segmento: 'Autopeças' }, { clienteNome: 'Maria Souza', item: 'Jogo de 4 pneus aro 15 com instalação', valor: 1480 }, { apiKey, modelo: modeloTexto(process.env) });
console.log(JSON.stringify(r2, null, 1), `${Date.now() - t0} ms`);

console.log('\n3) Objeção "vou pensar" sem contexto');
const r3 = await executarObjecao('vou pensar', { nome: 'Clínica Sorriso', segmento: 'Clínica ou consultório' }, {}, { apiKey, modelo: modeloTexto(process.env) });
console.log(JSON.stringify(r3.respostas.map((r) => r.texto)), r3.fonte);

const foto = process.argv[2];
if (foto) {
  const dataUrl = 'data:image/jpeg;base64,' + readFileSync(foto).toString('base64');
  const candidatos = [...new Set([process.env.XAI_VISION_MODEL, 'grok-4.3', 'grok-4.7', 'grok-4', 'grok-2-vision-1212'].filter((m): m is string => Boolean(m)))];
  console.log('\n4) Foto do orçamento, testando modelos de visão:', candidatos.join(', '));
  for (const modelo of candidatos) {
    t0 = Date.now();
    try {
      const bruto = await chamarXaiJson({
        apiKey,
        modelo,
        sistema: sistemaExtracao('Móveis Bela Casa', new Date().toISOString().slice(0, 10)),
        usuario: [
          { type: 'image_url', image_url: { url: dataUrl, detail: 'high' } },
          { type: 'text', text: 'Leia este orçamento e preencha os campos.' },
        ],
        esquema: ESQUEMA_EXTRACAO,
        maxTokens: 2000,
        timeoutMs: 45_000,
        tentativas: 1,
      });
      console.log(`  ${modelo}: OK`, JSON.stringify(normalizarExtracao(bruto)), `${Date.now() - t0} ms`);
    } catch (e) {
      console.log(`  ${modelo}: FALHOU`, e instanceof ErroXai ? `${e.status} ${e.message}` : String(e).slice(0, 200));
    }
  }
}
