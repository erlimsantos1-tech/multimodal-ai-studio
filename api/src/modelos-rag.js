import { env, pipeline } from '@huggingface/transformers';

env.cacheDir = process.env.MODELOS_DIR ?? './.modelos';

export async function carregarEmbutidor() {
  const modelo = await pipeline('feature-extraction', 'Xenova/multilingual-e5-small', { dtype: 'q8' });
  // O e5 foi treinado com os prefixos "query: " e "passage: ".
  return async (textos, tipo) => {
    const saida = await modelo(textos.map((texto) => `${tipo}: ${texto}`), { pooling: 'mean', normalize: true });
    return saida.tolist();
  };
}

export async function carregarGerador() {
  const modelo = await pipeline('text-generation', 'onnx-community/Qwen2.5-0.5B-Instruct', { dtype: 'q4' });
  return async (mensagens) => {
    const saida = await modelo(mensagens, { max_new_tokens: 90, do_sample: false });
    return saida[0].generated_text.at(-1).content;
  };
}
