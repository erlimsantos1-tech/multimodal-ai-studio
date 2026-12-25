import assert from 'node:assert/strict';
import test from 'node:test';
import { TAMANHO_MAXIMO, validarImagem } from './imagem.js';

test('aceita imagem dentro do limite', () => {
  assert.equal(validarImagem({ type: 'image/png', size: 1000 }), null);
});

test('recusa outro tipo de arquivo', () => {
  assert.match(validarImagem({ type: 'application/pdf', size: 10 }), /JPG, PNG ou WebP/);
});

test('recusa imagem grande demais', () => {
  assert.match(validarImagem({ type: 'image/jpeg', size: TAMANHO_MAXIMO + 1 }), /8 MB/);
});
