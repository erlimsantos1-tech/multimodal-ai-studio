import test from 'node:test';
import assert from 'node:assert/strict';
import { ajustarTraducao, prepararLegenda } from './preparar.js';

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

// Casos medidos no PC do autor: o modelo quebra "watermelon" em water+melo+n e traduz como água.
test('troca watermelon pelo nome em português antes de traduzir', () => {
  assert.equal(prepararLegenda('A watermelon cut in half on a wooden table.'), 'A melancia cut in half on a wooden table.');
  assert.equal(prepararLegenda('two Watermelons on a table'), 'two melancias on a table');
  assert.equal(prepararLegenda('A melon on a table.'), 'A melon on a table.');
});

test('corrige o artigo de substantivos masculinos', () => {
  assert.equal(ajustarTraducao('Uma morango em uma mesa.'), 'Um morango em uma mesa.');
  assert.equal(ajustarTraducao('Há uma maracujá aqui.'), 'Há um maracujá aqui.');
  assert.equal(ajustarTraducao('Uma melancia em uma mesa.'), 'Uma melancia em uma mesa.');
});
