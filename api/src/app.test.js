import assert from 'node:assert/strict';
import test from 'node:test';
import { criarApp, LIMITE_CARACTERES } from './app.js';

async function chamar(tradutor, corpo) {
  const servidor = criarApp(tradutor).listen(0);
  try {
    const resposta = await fetch(`http://127.0.0.1:${servidor.address().port}/api/traduzir`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    });
    return { status: resposta.status, dados: await resposta.json() };
  } finally {
    servidor.close();
  }
}

const falso = { pronto: () => true, traduzir: async (t) => `pt:${t}` };

test('traduz um texto válido', async () => {
  const { status, dados } = await chamar(falso, { texto: ' a cat ' });
  assert.equal(status, 200);
  assert.equal(dados.traducao, 'pt:a cat');
});

test('recusa texto vazio e texto longo demais', async () => {
  assert.equal((await chamar(falso, { texto: '  ' })).status, 400);
  assert.equal((await chamar(falso, { texto: 'a'.repeat(LIMITE_CARACTERES + 1) })).status, 413);
});

test('avisa quando o modelo ainda está carregando', async () => {
  assert.equal((await chamar({ ...falso, pronto: () => false }, { texto: 'a cat' })).status, 503);
});

test('não expõe o erro interno', async () => {
  const quebrado = { pronto: () => true, traduzir: async () => { throw new Error('segredo'); } };
  const { status, dados } = await chamar(quebrado, { texto: 'a cat' });
  assert.equal(status, 500);
  assert.doesNotMatch(dados.erro, /segredo/);
});
