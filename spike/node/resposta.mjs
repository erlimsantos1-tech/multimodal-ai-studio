import { appendFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const OUT = '/out/resposta.jsonl';
const MODELOS = ['onnx-community/Qwen2.5-0.5B-Instruct', 'onnx-community/Qwen2.5-1.5B-Instruct'];
const CONTEXTO =
  'A fotossíntese é o processo pelo qual as plantas usam a luz do sol para transformar água e gás carbônico em glicose, ' +
  'liberando oxigênio. Ela acontece nos cloroplastos, onde fica a clorofila, o pigmento que dá a cor verde às folhas.';
const PERGUNTAS = [
  'O que é a fotossíntese?',
  'Onde a fotossíntese acontece?',
  'Quem descobriu o Brasil?', // fora do contexto: o esperado é recusar
];

const modelo = process.argv[2];

if (!modelo) {
  writeFileSync(OUT, '');
  for (const m of MODELOS) {
    console.log(`\n=== ${m} ===`);
    const r = spawnSync('node', ['resposta.mjs', m], { stdio: 'inherit' });
    if (r.status !== 0) {
      appendFileSync(OUT, JSON.stringify({ modelo: m, ok: false, erro: `processo encerrado (${r.signal ?? r.status})` }) + '\n');
    }
  }
} else {
  const { pipeline, env } = await import('@huggingface/transformers');
  env.cacheDir = '/models/js';
  const s = (t) => Number(((performance.now() - t) / 1000).toFixed(1));
  let t = performance.now();
  const gerar = await pipeline('text-generation', modelo, { dtype: 'q4' });
  const carga_s = s(t);
  for (const pergunta of PERGUNTAS) {
    t = performance.now();
    const out = await gerar(
      [
        { role: 'system', content: 'Responda em português, em no máximo duas frases, usando somente o contexto. Se a resposta não estiver no contexto, diga exatamente: "Não encontrei essa informação na base."' },
        { role: 'user', content: `Contexto: ${CONTEXTO}\nPergunta: ${pergunta}` },
      ],
      { max_new_tokens: 90, do_sample: false },
    );
    const linha = {
      modelo, pergunta, resposta: out[0].generated_text.at(-1).content, inferencia_s: s(t), carga_s,
      pico_mb: Math.round(process.resourceUsage().maxRSS / 1024), ok: true,
    };
    appendFileSync(OUT, JSON.stringify(linha) + '\n');
    console.log(linha);
  }
}
