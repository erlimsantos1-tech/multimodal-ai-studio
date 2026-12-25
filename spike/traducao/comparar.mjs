// Compara tradutores en->pt. Base já medida: M2M100 q8 (7 erros em 10).
// Transformers.js 4.3.2 ignora o código de idioma do Marian, então o id é inserido aqui.
import { AutoModelForSeq2SeqLM, AutoTokenizer, Tensor, env, pipeline } from '@huggingface/transformers';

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

const tensor = (valores) => new Tensor('int64', BigInt64Array.from(valores, BigInt), [1, valores.length]);

async function marian(dtype) {
  const id = 'Xenova/opus-mt-en-ROMANCE';
  const tokenizador = await AutoTokenizer.from_pretrained(id);
  const modelo = await AutoModelForSeq2SeqLM.from_pretrained(id, { dtype });
  const idioma = tokenizador.convert_tokens_to_ids('>>pt_br<<');
  if (idioma === undefined) throw new Error('codigo >>pt_br<< ausente no vocabulario');
  return {
    async traduzir(frase) {
      const ids = [idioma, ...tokenizador.encode(frase)];
      const saida = await modelo.generate({
        input_ids: tensor(ids),
        attention_mask: tensor(ids.map(() => 1)),
        max_new_tokens: 80,
      });
      return tokenizador.batch_decode(saida, { skip_special_tokens: true })[0].trim();
    },
    fechar: () => modelo.dispose(),
  };
}

async function m2m100(dtype) {
  const modelo = await pipeline('translation', 'Xenova/m2m100_418M', { dtype });
  return {
    async traduzir(frase) {
      const [saida] = await modelo(frase, { src_lang: 'en', tgt_lang: 'pt' });
      return saida.translation_text.trim();
    },
    fechar: () => modelo.dispose(),
  };
}

const CANDIDATOS = [
  ['opus-mt q8', () => marian('q8')],
  ['opus-mt fp32', () => marian('fp32')],
  ['m2m100 fp32', () => m2m100('fp32')],
];

for (const [nome, criar] of CANDIDATOS) {
  try {
    const inicio = Date.now();
    const tradutor = await criar();
    console.log(`\n== ${nome} (carga ${((Date.now() - inicio) / 1000).toFixed(1)} s)`);
    for (const frase of FRASES) {
      const t0 = Date.now();
      const texto = await tradutor.traduzir(frase);
      console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s | ${frase} => ${texto}`);
    }
    await tradutor.fechar();
  } catch (erro) {
    console.log(`\n== ${nome} FALHOU: ${erro.message}`);
  }
}
