// Por que "watermelon" vira "um pouco de agua"? Roda dentro do container da API.
import { AutoTokenizer } from '@huggingface/transformers';
import { criarTradutor } from './src/tradutor.js';

const FRASES = [
  // 1) a falha e variacoes de uma coisa por vez
  'A watermelon cut in half on a wooden table.',
  'A watermelon cut in half on a wooden table',
  'a watermelon cut in half on a wooden table.',
  'A watermelon on a table.',
  'A melon on a table.',
  // 2) hipotese de correcao: o nome ja em portugues dentro da frase em ingles
  'A melancia cut in half on a wooden table.',
  // 3) outras palavras que podem sofrer o mesmo
  'A pineapple on a table.',
  'A strawberry on a table.',
  'A passion fruit on a table.',
  'A cashew fruit on a table.',
  'A grapefruit cut in half on a table.',
  'A pumpkin on a table.',
  'A cupcake on a table.',
  'A skateboard on the floor.',
  'A toothbrush on a sink.',
  // 4) conferir a correcao em outras construcoes
  'a watermelon on a table.',
  'Two watermelons on a table.',
  'A slice of watermelon.',
  'A glass of watermelon juice.',
];

const tradutor = criarTradutor();
await tradutor.carregar();
const tokenizador = await AutoTokenizer.from_pretrained('Xenova/opus-mt-en-ROMANCE');
for (const palavra of ['watermelon', 'melon', 'pineapple']) {
  console.log(`tokens de ${palavra}: ${JSON.stringify(tokenizador.tokenize(palavra))}`);
}
for (const frase of FRASES) {
  console.log(`${frase} => ${await tradutor.traduzir(frase)}`);
}
