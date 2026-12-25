import assert from 'node:assert/strict';
import test from 'node:test';
import { traduzir } from './traducao.js';

const resposta = (status, corpo) => ({ ok: status === 200, status, json: async () => corpo });

test('espera o modelo carregar e devolve a tradução', async () => {
  const fila = [resposta(503), resposta(200, { traducao: 'um gato' })];
  const saida = await traduzir('a cat', { intervalo: 0, buscar: async () => fila.shift() });
  assert.equal(saida.traducao, 'um gato');
});

test('não insiste em erro definitivo', async () => {
  await assert.rejects(traduzir('a cat', { buscar: async () => resposta(500) }), /500/);
});
