import test from 'node:test';
import assert from 'node:assert/strict';
import { prepararLegenda } from './preparar.js';

test('tira o verbo de postura quando o sujeito é um objeto', () => {
  assert.equal(prepararLegenda('a pile of bananas sitting on top of a table'), 'a pile of bananas on top of a table');
  assert.equal(prepararLegenda('a basket of fruit sitting on a counter top'), 'a basket of fruit on a counter top');
  assert.equal(prepararLegenda('a vase that is sitting in a window'), 'a vase that is in a window');
});

test('mantém o verbo quando há pessoa ou animal', () => {
  for (const frase of ['a cat sitting on a couch', 'a group of people sitting around a table', 'a man sitting on a bench']) {
    assert.equal(prepararLegenda(frase), frase);
  }
});
