import { env, pipeline } from '@huggingface/transformers';

const MODELO = 'Xenova/m2m100_418M';
env.cacheDir = process.env.MODELOS_DIR ?? './.modelos';

export function criarTradutor() {
  let modelo = null;
  return {
    pronto: () => modelo !== null,
    async carregar() {
      modelo = await pipeline('translation', MODELO, { dtype: 'q8' });
    },
    async traduzir(texto) {
      const [saida] = await modelo(texto, { src_lang: 'en', tgt_lang: 'pt' });
      return saida.translation_text.trim();
    },
  };
}
