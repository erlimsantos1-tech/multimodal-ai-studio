// Compara dois tradutores en->pt com legendas do tipo que o vit-gpt2 gera.
import { env, pipeline } from '@huggingface/transformers';

env.cacheDir = process.env.MODELOS_DIR ?? './.modelos';

const FRASES = [
  'a pile of fruit on a table',
  'a basket of fruit sitting on a counter top',
  'a man standing in a room with a cell phone',
  'a small building with a fence and a street',
  'a cat sitting on a couch with another cat',
  'a dog laying on the grass with a frisbee',
  'a group of people sitting around a table',
  'a bathroom with a sink and a mirror',
  'a red bus driving down a city street',
  'a plate of food with a fork and a knife',
];

const MODELOS = [
  { id: 'Xenova/m2m100_418M', preparar: (t) => t, opcoes: { src_lang: 'en', tgt_lang: 'pt' } },
  { id: 'Xenova/opus-mt-en-ROMANCE', preparar: (t) => `>>pt_br<< ${t}`, opcoes: {} },
];

for (const { id, preparar, opcoes } of MODELOS) {
  try {
    const inicio = Date.now();
    const tradutor = await pipeline('translation', id, { dtype: 'q8' });
    console.log(`\n== ${id} (carga ${((Date.now() - inicio) / 1000).toFixed(1)} s)`);
    for (const frase of FRASES) {
      const t0 = Date.now();
      const [saida] = await tradutor(preparar(frase), opcoes);
      console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s | ${frase} => ${saida.translation_text.trim()}`);
    }
    await tradutor.dispose();
  } catch (erro) {
    console.log(`\n== ${id} FALHOU: ${erro.message}`);
  }
}
