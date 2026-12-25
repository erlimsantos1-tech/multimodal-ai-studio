import { AutoModelForSeq2SeqLM, AutoTokenizer, Tensor, env } from '@huggingface/transformers';
import { ajustarTraducao, prepararLegenda } from './preparar.js';

const MODELO = 'Xenova/opus-mt-en-ROMANCE';
const IDIOMA = '>>pt_br<<';
env.cacheDir = process.env.MODELOS_DIR ?? './.modelos';

async function carregarDoHub() {
  return {
    tokenizador: await AutoTokenizer.from_pretrained(MODELO),
    modelo: await AutoModelForSeq2SeqLM.from_pretrained(MODELO, { dtype: 'fp32' }),
  };
}

const tensor = (valores) => new Tensor('int64', BigInt64Array.from(valores, BigInt), [1, valores.length]);

export function criarTradutor(carregarPartes = carregarDoHub) {
  let partes = null;
  let idioma;
  return {
    pronto: () => partes !== null,
    async carregar() {
      const carregadas = await carregarPartes();
      idioma = carregadas.tokenizador.convert_tokens_to_ids(IDIOMA);
      if (idioma === undefined) throw new Error(`O modelo não conhece o código ${IDIOMA}`);
      partes = carregadas;
    },
    async traduzir(texto) {
      // O Transformers.js 4.3.2 trata o código de idioma do Marian como texto comum,
      // por isso o id é colocado direto na frente dos tokens.
      const ids = [idioma, ...partes.tokenizador.encode(prepararLegenda(texto))];
      const saida = await partes.modelo.generate({
        input_ids: tensor(ids),
        attention_mask: tensor(ids.map(() => 1)),
        max_new_tokens: 256,
      });
      return ajustarTraducao(partes.tokenizador.batch_decode(saida, { skip_special_tokens: true })[0].trim());
    },
  };
}
