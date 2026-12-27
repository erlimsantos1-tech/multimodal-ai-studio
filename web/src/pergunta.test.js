import assert from 'node:assert/strict';
import test from 'node:test';
import { perguntar } from './pergunta.js';

const resposta = (status, corpo) => ({ ok: status === 200, status, json: async () => corpo });

test('espera a base carregar e devolve a resposta', async () => {
  const fila = [resposta(503), resposta(200, { resposta: 'A castanha.' })];
  const pedidos = [];
  const buscar = async (url, opcoes) => (pedidos.push([url, opcoes.body]), fila.shift());
  const saida = await perguntar('Qual é o fruto?', { intervalo: 0, buscar });
  assert.equal(saida.resposta, 'A castanha.');
  assert.deepEqual(pedidos[0], ['/api/perguntar', '{"pergunta":"Qual é o fruto?"}']);
});

test('não insiste em erro definitivo', async () => {
  await assert.rejects(perguntar('oi?', { buscar: async () => resposta(500) }), /500/);
});
