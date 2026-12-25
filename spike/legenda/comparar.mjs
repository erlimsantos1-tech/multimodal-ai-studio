// Compara modelos de legenda nas fotos de ./fotos. Mede qualidade e tempo no Node (CPU).
import { readdirSync } from 'node:fs';
import { AutoProcessor, Florence2ForConditionalGeneration, env, load_image, pipeline } from '@huggingface/transformers';

env.cacheDir = process.env.MODELOS_DIR ?? './.modelos';

const PASTA = new URL('./fotos/', import.meta.url).pathname;
const fotos = readdirSync(PASTA).filter((n) => /\.(jpe?g|png|webp)$/i.test(n)).sort();
if (!fotos.length) throw new Error('Nenhuma foto em spike/legenda/fotos');

const segundos = (t0) => ((Date.now() - t0) / 1000).toFixed(1);

async function vit() {
  const modelo = await pipeline('image-to-text', 'Xenova/vit-gpt2-image-captioning', { dtype: 'q8' });
  return { legendar: async (imagem) => (await modelo(imagem))[0].generated_text.trim(), fechar: () => modelo.dispose() };
}

async function florence(dtype) {
  const id = 'onnx-community/Florence-2-base-ft';
  const modelo = await Florence2ForConditionalGeneration.from_pretrained(id, { dtype });
  const processador = await AutoProcessor.from_pretrained(id);
  const tarefa = '<CAPTION>';
  return {
    async legendar(imagem) {
      const entradas = await processador(imagem, processador.construct_prompts(tarefa));
      const ids = await modelo.generate({ ...entradas, max_new_tokens: 60 });
      const texto = processador.batch_decode(ids, { skip_special_tokens: false })[0];
      return processador.post_process_generation(texto, tarefa, imagem.size)[tarefa].trim();
    },
    fechar: () => modelo.dispose(),
  };
}

const CANDIDATOS = [
  ['vit-gpt2 q8 (atual)', vit],
  ['florence-2 q8', () => florence('q8')],
  ['florence-2 visao fp32 + q4', () => florence({ embed_tokens: 'fp32', vision_encoder: 'fp32', encoder_model: 'q4', decoder_model_merged: 'q4' })],
];

for (const [nome, criar] of CANDIDATOS) {
  try {
    const inicio = Date.now();
    const modelo = await criar();
    console.log(`\n== ${nome} (carga ${segundos(inicio)} s)`);
    for (const foto of fotos) {
      const imagem = await load_image(PASTA + foto);
      const t0 = Date.now();
      const legenda = await modelo.legendar(imagem);
      console.log(`${segundos(t0)} s | ${foto} => ${legenda}`);
    }
    await modelo.fechar();
  } catch (erro) {
    console.log(`\n== ${nome} FALHOU: ${erro.message}`);
  }
}
