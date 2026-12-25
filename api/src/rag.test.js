import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { RECUSA, criarBase, criarRag, lerTrechos } from './rag.js';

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
