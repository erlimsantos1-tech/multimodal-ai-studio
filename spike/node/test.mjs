import { appendFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const OUT = '/out/node.jsonl';
const CASES = {
  legenda: {
    task: 'image-to-text', model: 'Xenova/vit-gpt2-image-captioning', dtype: 'q8',
    run: (p) => p('https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/cats.jpg'),
  },
  traducao: {
    task: 'translation', model: 'Xenova/m2m100_418M', dtype: 'q8',
    run: (p) => p('A cat laying on a couch with another cat.', { src_lang: 'en', tgt_lang: 'pt' }),
  },
  embeddings: {
    task: 'feature-extraction', model: 'Xenova/multilingual-e5-small', dtype: 'q8',
    run: async (p) => {
      const t = await p('query: o que é fotossíntese?', { pooling: 'mean', normalize: true });
      return { dimensoes: t.dims };
    },
  },
  resposta: {
    task: 'text-generation', model: 'onnx-community/Qwen2.5-0.5B-Instruct', dtype: 'q4',
    run: async (p) => {
      const out = await p([
        { role: 'system', content: 'Responda em português usando apenas o contexto.' },
        { role: 'user', content: 'Contexto: A fotossíntese transforma luz em energia química nas plantas.\nPergunta: O que faz a fotossíntese?' },
      ], { max_new_tokens: 60, do_sample: false });
      return out[0].generated_text.at(-1).content;
    },
  },
};

const seconds = (start) => Number(((performance.now() - start) / 1000).toFixed(1));
const name = process.argv[2];

if (!name) {
  // Um processo por modelo: o pico de memória fica isolado.
  writeFileSync(OUT, '');
  for (const key of Object.keys(CASES)) {
    console.log(`\n=== ${key} ===`);
    const r = spawnSync('node', ['test.mjs', key], { stdio: 'inherit' });
    if (r.status !== 0 && r.status !== 1) {
      appendFileSync(OUT, JSON.stringify({ teste: key, ok: false, erro: `processo encerrado (${r.signal ?? r.status})` }) + '\n');
    }
  }
} else {
  const c = CASES[name];
  const result = { teste: name, modelo: c.model, dtype: c.dtype };
  try {
    const { pipeline, env } = await import('@huggingface/transformers');
    env.cacheDir = '/models/js';
    let start = performance.now();
    const pipe = await pipeline(c.task, c.model, { dtype: c.dtype });
    result.carga_s = seconds(start); // inclui o download na primeira vez
    start = performance.now();
    result.saida = await c.run(pipe);
    result.inferencia_s = seconds(start);
    result.ok = true;
  } catch (error) {
    result.ok = false;
    result.erro = String(error?.message ?? error).slice(0, 600);
    process.exitCode = 1;
  }
  result.pico_mb = Math.round(process.resourceUsage().maxRSS / 1024);
  appendFileSync(OUT, JSON.stringify(result) + '\n');
  console.log(result);
}
