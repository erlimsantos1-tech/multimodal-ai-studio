import test from 'node:test';
import assert from 'node:assert/strict';
import { criarTradutor } from './tradutor.js';

function partesFalsas(codigos) {
  const recebido = {};
  return {
    recebido,
    tokenizador: {
      convert_tokens_to_ids: (codigo) => codigos[codigo],
      encode: () => [11, 12, 0],
      batch_decode: () => [' um gato '],
    },
    modelo: {
      async generate(entrada) {
        recebido.ids = Array.from(entrada.input_ids.data, Number);
        return 'saida';
      },
    },
  };
}

test('coloca o código do idioma antes dos tokens do texto', async () => {
  const partes = partesFalsas({ '>>pt_br<<': 7, '>>es<<': 8 });
  const tradutor = criarTradutor(async () => partes);
  assert.equal(tradutor.pronto(), false);
  await tradutor.carregar();
  assert.equal(tradutor.pronto(), true);
  assert.equal(await tradutor.traduzir('a cat'), 'um gato');
  assert.deepEqual(partes.recebido.ids, [7, 11, 12, 0]);
  await tradutor.traduzir('a cat', 'es');
  assert.deepEqual(partes.recebido.ids, [8, 11, 12, 0]);
});

test('não fica pronto se o código do idioma não existir no modelo', async () => {
  const tradutor = criarTradutor(async () => partesFalsas({ '>>pt_br<<': 7 }));
  await assert.rejects(tradutor.carregar(), />>es<</);
  assert.equal(tradutor.pronto(), false);
});
