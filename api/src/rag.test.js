import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { RECUSA, criarBase, criarRag, dentroDoAssunto, lerTrechos } from './rag.js';

// Embutidor de teste: um eixo por palavra-chave, vetor normalizado.
const EIXOS = ['melancia', 'caju', 'banana'];
let chamadas = 0;
async function embutir(textos) {
  chamadas += 1;
  return textos.map((texto) => {
    const bruto = EIXOS.map((eixo) => (texto.toLowerCase().includes(eixo) ? 1 : 0));
    const norma = Math.hypot(...bruto) || 1;
    return bruto.map((valor) => valor / norma);
  });
}

const TRECHOS = [
  { fonte: 'melancia.md', texto: 'Melancia. Tem 92% de água.' },
  { fonte: 'caju.md', texto: 'Caju. O fruto verdadeiro é a castanha.' },
];

test('lê a base real e põe o título em cada trecho', async () => {
  const trechos = await lerTrechos(fileURLToPath(new URL('../base', import.meta.url)));
  assert.ok(trechos.length >= 7);
  assert.ok(trechos.every((trecho) => trecho.texto.length <= 560 && /^[A-ZÀ-Ú][^.]+\. \S/.test(trecho.texto)));
  assert.ok(trechos.some((trecho) => trecho.fonte === 'melancia.md' && trecho.texto.startsWith('Melancia. ')));
});

test('busca devolve primeiro o trecho mais parecido', async () => {
  const base = criarBase(embutir);
  await base.indexar(TRECHOS);
  const [primeiro, segundo] = await base.buscar('o que é o caju?');
  assert.equal(primeiro.fonte, 'caju.md');
  assert.ok(Math.abs(primeiro.semelhanca - 1) < 1e-6);
  assert.equal(segundo.semelhanca, 0);
});

test('não recalcula os vetores se a base não mudou', async () => {
  const base = criarBase(embutir);
  assert.equal(await base.indexar(TRECHOS), true);
  const antes = chamadas;
  assert.equal(await base.indexar(TRECHOS), false);
  assert.equal(chamadas, antes);
  assert.equal(await base.indexar([...TRECHOS, { fonte: 'banana.md', texto: 'Banana. Rica em potássio.' }]), true);
  assert.equal((await base.buscar('banana'))[0].fonte, 'banana.md');
  assert.equal((await base.buscar('banana', 5)).length, 3);
});

test('responde com o contexto encontrado e recusa abaixo do limiar', async () => {
  const base = criarBase(embutir);
  await base.indexar(TRECHOS);
  const recebidas = [];
  const rag = criarRag({ base, limiar: 0.5, gerar: async (mensagens) => (recebidas.push(mensagens), ' A castanha. ') });

  const certa = await rag.responder('Qual é o fruto verdadeiro do caju?');
  assert.deepEqual([certa.resposta, certa.gerada, certa.trechos[0].fonte], ['A castanha.', true, 'caju.md']);
  assert.match(recebidas[0][1].content, /Contexto: Caju\. O fruto verdadeiro é a castanha\.[\s\S]*Pergunta: Qual é o fruto/);

  const fora = await rag.responder('Quem descobriu o Brasil?');
  assert.deepEqual([fora.resposta, fora.gerada], [RECUSA, false]);
  assert.equal(recebidas.length, 1);
});

test('deixa fora do contexto os trechos distantes do melhor', async () => {
  const base = { buscar: async () => [
    { fonte: 'a.md', texto: 'A', semelhanca: 0.9 },
    { fonte: 'b.md', texto: 'B', semelhanca: 0.88 },
    { fonte: 'c.md', texto: 'C', semelhanca: 0.8 },
  ] };
  const contextos = [];
  const gerar = async (mensagens) => (contextos.push(mensagens[1].content), 'ok');
  const perto = await criarRag({ base, gerar, limiar: 0.5, margem: 0.03 }).responder('p');
  await criarRag({ base, gerar, limiar: 0.5, margem: 0 }).responder('p');
  await criarRag({ base, gerar, limiar: 0.5 }).responder('p');
  assert.deepEqual(contextos, ['Contexto: A\nB\nPergunta: p', 'Contexto: A\nPergunta: p', 'Contexto: A\nB\nC\nPergunta: p']);
  assert.deepEqual(perto.trechos.map((trecho) => trecho.fonte), ['a.md', 'b.md']);
});

// Perguntas da avaliação (api/avaliacao/rag.mjs) contra a base real, sem modelos.
test('filtro de assunto: aceita as 20 perguntas da base e recusa frutas de fora', async () => {
  const trechos = await lerTrechos(fileURLToPath(new URL('../base', import.meta.url)));
  const assuntos = [...new Set(trechos.map((trecho) => trecho.assunto))];
  assert.deepEqual(assuntos, ['Abacaxi', 'Banana', 'Caju', 'Maracujá', 'Melancia', 'Morango', 'Uva']);
  const de = (fonte) => trechos.filter((trecho) => trecho.fonte === fonte);

  const daBase = [
    ['Qual é a porcentagem de água da melancia?', 'melancia.md'], ['De onde vem a cor vermelha da melancia?', 'melancia.md'],
    ['O que são os pontinhos na superfície do morango?', 'morango.md'], ['Qual país é o maior produtor de maracujá?', 'maracuja.md'],
    ['Qual é o fruto verdadeiro do cajueiro?', 'caju.md'], ['Por que a castanha de caju precisa ser torrada?', 'caju.md'],
    ['A bananeira é uma árvore?', 'banana.md'], ['Como se chama a uva seca?', 'uva.md'], ['O que é a bromelina?', 'abacaxi.md'],
    ['Como se chama o conjunto de folhas no topo do abacaxi?', 'abacaxi.md'], ['A que família pertence a melancia?', 'melancia.md'],
    ['Qual é a origem da melancia?', 'melancia.md'], ['De qual vitamina o morango é rico?', 'morango.md'],
    ['Qual é a espécie de maracujá mais cultivada no Brasil?', 'maracuja.md'], ['Como é conhecida a flor do maracujazeiro?', 'maracuja.md'],
    ['Em que região do Brasil o cajueiro é muito comum?', 'caju.md'], ['De que mineral a banana é rica?', 'banana.md'],
    ['Qual é a origem da banana?', 'banana.md'], ['Que bebidas são feitas com uva?', 'uva.md'], ['A que família pertence o abacaxi?', 'abacaxi.md'],
  ];
  for (const [pergunta, fonte] of daBase) assert.equal(dentroDoAssunto(pergunta, de(fonte), assuntos), true, pergunta);

  const deFora = [
    ['Qual os nutrientes que o abacate tem?', 'abacaxi.md'], ['Qual a origem do abacate?', 'abacaxi.md'],
    ['A maçã é rica em vitamina C?', 'morango.md'], ['Qual é a origem do limão?', 'melancia.md'],
    ['Quantas calorias tem uma manga?', 'morango.md'], ['Como plantar tomate?', 'melancia.md'], ['A maçã tem sementes?', 'morango.md'],
  ];
  for (const [pergunta, fonte] of deFora) assert.equal(dentroDoAssunto(pergunta, de(fonte), assuntos), false, pergunta);
  // Não cita o assunto, mas a ficha da melancia responde: todos os termos estão no trecho.
  assert.equal(dentroDoAssunto('O melão é da família da abóbora?', de('melancia.md'), assuntos), true);
});

test('com assuntos informados, recusa sem chamar o gerador mesmo acima do limiar', async () => {
  const base = { buscar: async () => [{ fonte: 'abacaxi.md', texto: 'Abacaxi. O abacaxi contém bromelina.', semelhanca: 0.86 }] };
  let chamadas = 0;
  const rag = criarRag({ base, limiar: 0.84, assuntos: ['Abacaxi'], gerar: async () => ((chamadas += 1), 'ok') });
  const fora = await rag.responder('Qual os nutrientes que o abacate tem?');
  assert.deepEqual([fora.resposta, fora.gerada, chamadas], [RECUSA, false, 0]);
  const dentro = await rag.responder('O que é a bromelina?');
  assert.deepEqual([dentro.gerada, chamadas], [true, 1]);
});
