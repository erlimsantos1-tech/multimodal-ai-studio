import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { criarApp, LIMITE_CARACTERES, LIMITE_PERGUNTA } from './app.js';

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

async function perguntar(rag, corpo) {
  const servidor = criarApp(falso, { rag }).listen(0);
  try {
    const resposta = await fetch(`http://127.0.0.1:${servidor.address().port}/api/perguntar`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    });
    return { status: resposta.status, dados: await resposta.json() };
  } finally {
    servidor.close();
  }
}

const trechos = [{ fonte: 'caju.md', texto: 'Caju. O fruto é a castanha.', semelhanca: 0.9 }];
const ragFalso = (saida) => ({ pronto: () => true, responder: async () => saida });

test('responde à pergunta e cita as fontes', async () => {
  const { status, dados } = await perguntar(ragFalso({ resposta: 'A castanha.', trechos, gerada: true }), { pergunta: ' Qual é o fruto? ' });
  assert.equal(status, 200);
  assert.deepEqual([dados.resposta, dados.encontrada], ['A castanha.', true]);
  assert.deepEqual(dados.fontes, [{ fonte: 'caju.md', trecho: 'Caju. O fruto é a castanha.', semelhanca: 0.9 }]);
  assert.equal(typeof dados.segundos, 'number');
});

test('na recusa não cita fontes', async () => {
  const { dados } = await perguntar(ragFalso({ resposta: 'Não encontrei essa informação na base.', trechos, gerada: false }), { pergunta: 'Capital da França?' });
  assert.deepEqual([dados.encontrada, dados.fontes], [false, []]);
});

test('valida a pergunta e avisa quando a base não está pronta', async () => {
  const pronto = ragFalso({ resposta: 'x', trechos, gerada: true });
  assert.equal((await perguntar(pronto, { pergunta: ' ' })).status, 400);
  assert.equal((await perguntar(pronto, { pergunta: 'a'.repeat(LIMITE_PERGUNTA + 1) })).status, 413);
  assert.equal((await perguntar({ ...pronto, pronto: () => false }, { pergunta: 'oi?' })).status, 503);
  assert.equal((await perguntar(null, { pergunta: 'oi?' })).status, 503);
});

test('não expõe o erro interno da base', async () => {
  const quebrado = { pronto: () => true, responder: async () => { throw new Error('segredo'); } };
  const { status, dados } = await perguntar(quebrado, { pergunta: 'oi?' });
  assert.equal(status, 500);
  assert.doesNotMatch(dados.erro, /segredo/);
});
