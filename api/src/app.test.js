import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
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

async function pedirAudio(urlVoz, texto) {
  const servidor = criarApp(falso, { urlVoz }).listen(0);
  try {
    const resposta = await fetch(`http://127.0.0.1:${servidor.address().port}/api/audio`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ texto }),
    });
    return { status: resposta.status, cabecalhos: resposta.headers, corpo: Buffer.from(await resposta.arrayBuffer()) };
  } finally {
    servidor.close();
  }
}

test('repassa o áudio do serviço de voz', async () => {
  const voz = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'audio/wav', 'x-tempo-segundos': '1.50', 'x-cache': 'nao' });
    res.end('RIFF-falso');
  }).listen(0);
  try {
    const saida = await pedirAudio(`http://127.0.0.1:${voz.address().port}`, 'um gato');
    assert.equal(saida.status, 200);
    assert.equal(saida.cabecalhos.get('content-type'), 'audio/wav');
    assert.equal(saida.cabecalhos.get('x-tempo-segundos'), '1.50');
    assert.equal(saida.corpo.toString(), 'RIFF-falso');
  } finally {
    voz.close();
  }
});

test('avisa quando o serviço de voz está fora e valida o texto', async () => {
  assert.equal((await pedirAudio('http://127.0.0.1:1', 'um gato')).status, 503);
  assert.equal((await pedirAudio('http://127.0.0.1:1', ' ')).status, 400);
});
