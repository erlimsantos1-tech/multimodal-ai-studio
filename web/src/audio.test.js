import assert from 'node:assert/strict';
import test from 'node:test';
import { pedirAudio } from './audio.js';

test('espera o serviço subir e devolve o arquivo', async () => {
  const respostas = [
    new Response('', { status: 503 }),
    new Response('RIFF', { headers: { 'x-tempo-segundos': '2.4', 'x-cache': 'sim' } }),
  ];
  const saida = await pedirAudio('um gato', { intervalo: 0, buscar: async () => respostas.shift() });
  assert.equal(await saida.arquivo.text(), 'RIFF');
  assert.equal(saida.segundos, 2.4);
  assert.equal(saida.doCache, true);
});

test('não insiste em erro definitivo', async () => {
  await assert.rejects(pedirAudio('x', { buscar: async () => new Response('', { status: 500 }) }), /500/);
});
