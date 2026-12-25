// Mede a busca e a resposta da base de conhecimento. Roda dentro do container da API.
// O limiar fica em 0 para o gerador responder sempre: assim dá para calibrar a recusa.
import { carregarEmbutidor, carregarGerador } from './src/modelos-rag.js';
import { criarBase, criarRag, lerTrechos } from './src/rag.js';

// [pergunta, arquivo esperado (null = fora da base), palavra que a resposta certa contém]
const PERGUNTAS = [
  ['Qual é a porcentagem de água da melancia?', 'melancia.md', '92'],
  ['De onde vem a cor vermelha da melancia?', 'melancia.md', 'licopeno'],
  ['O que são os pontinhos na superfície do morango?', 'morango.md', 'aquênio'],
  ['Qual país é o maior produtor de maracujá?', 'maracuja.md', 'brasil'],
  ['Qual é o fruto verdadeiro do cajueiro?', 'caju.md', 'castanha'],
  ['Por que a castanha de caju precisa ser torrada?', 'caju.md', 'cáustico'],
  ['A bananeira é uma árvore?', 'banana.md', 'erva'],
  ['Como se chama a uva seca?', 'uva.md', 'passa'],
  ['O que é a bromelina?', 'abacaxi.md', 'enzima'],
  ['Como se chama o conjunto de folhas no topo do abacaxi?', 'abacaxi.md', 'coroa'],
  ['Quem descobriu o Brasil?', null, 'não encontrei'],
  ['Qual é a capital da França?', null, 'não encontrei'],
  ['Quantas calorias tem uma manga?', null, 'não encontrei'],
  ['Como trocar o pneu de um carro?', null, 'não encontrei'],
];

const s = (inicio) => ((Date.now() - inicio) / 1000).toFixed(1);
let t = Date.now();
const embutir = await carregarEmbutidor();
console.log(`busca carregada em ${s(t)} s`);
t = Date.now();
const gerar = await carregarGerador();
console.log(`gerador carregado em ${s(t)} s`);

const base = criarBase(embutir);
const trechos = await lerTrechos('./base');
t = Date.now();
await base.indexar(trechos);
console.log(`${trechos.length} trechos indexados em ${s(t)} s\n`);

const rag = criarRag({ base, gerar, limiar: 0 });
let buscaCerta = 0;
let respostaCerta = 0;
for (const [pergunta, esperado, palavra] of PERGUNTAS) {
  t = Date.now();
  const { resposta, trechos: achados } = await rag.responder(pergunta);
  const okBusca = esperado === null ? '-' : achados[0].fonte === esperado ? 'ok' : 'ERRO';
  const okResposta = resposta.toLowerCase().includes(palavra) ? 'ok' : 'ERRO';
  if (okBusca === 'ok') buscaCerta += 1;
  if (okResposta === 'ok') respostaCerta += 1;
  console.log(`P: ${pergunta}`);
  console.log(`   busca ${okBusca}: ${achados.map((a) => `${a.fonte} ${a.semelhanca.toFixed(3)}`).join(' | ')}`);
  console.log(`   resposta ${okResposta} (${s(t)} s): ${resposta.replace(/\s+/g, ' ')}`);
}
console.log(`\nbusca certa: ${buscaCerta} de 10 | resposta com a palavra esperada: ${respostaCerta} de ${PERGUNTAS.length}`);
console.log(`pico de memória deste teste: ${Math.round(process.resourceUsage().maxRSS / 1024)} MB`);
