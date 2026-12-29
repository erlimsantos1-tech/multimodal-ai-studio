import assert from 'node:assert/strict';
import test from 'node:test';
import { legendaValida, primeiraLegenda } from './legenda.js';

test('rejeita legenda vazia e a resposta "unanswerable"', () => {
  for (const texto of ['', '  ', 'unanswerable', 'Unanswerable.', undefined]) assert.equal(legendaValida(texto), false);
  assert.equal(legendaValida('A green fruit on a marble table.'), true);
});

test('usa a segunda tarefa quando a primeira não descreve a imagem', async () => {
  const pedidas = [];
  const respostas = { '<CAPTION>': 'unanswerable', '<DETAILED_CAPTION>': ' A green fruit. ' };
  const descrever = async (tarefa) => (pedidas.push(tarefa), respostas[tarefa]);
  assert.equal(await primeiraLegenda(['<CAPTION>', '<DETAILED_CAPTION>'], descrever), 'A green fruit.');
  assert.deepEqual(pedidas, ['<CAPTION>', '<DETAILED_CAPTION>']);
});

test('para na primeira legenda válida e devolve null quando nenhuma serve', async () => {
  let chamadas = 0;
  assert.equal(await primeiraLegenda(['a', 'b'], async () => ((chamadas += 1), 'A red apple.')), 'A red apple.');
  assert.equal(chamadas, 1);
  assert.equal(await primeiraLegenda(['a', 'b'], async () => 'unanswerable'), null);
});
