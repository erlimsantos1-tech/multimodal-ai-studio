import express from 'express';

export const LIMITE_CARACTERES = 500;
export const LIMITE_PERGUNTA = 300;

// O tradutor e a base de conhecimento (rag) são injetados para que os testes não carreguem modelos.
export function criarApp(tradutor, { urlVoz = process.env.TTS_URL ?? 'http://127.0.0.1:5000', rag = null } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));

  let fila = Promise.resolve(); // uma inferência por vez (tradução ou resposta), para não estourar a memória

  app.get('/api/saude', (_req, res) => {
    res.status(tradutor.pronto() ? 200 : 503).json({
      tradutor: tradutor.pronto() ? 'pronto' : 'carregando',
      base: rag?.pronto() ? 'pronta' : 'carregando',
    });
  });

  // Pergunta à base de conhecimento: busca os trechos e gera a resposta só com eles.
  app.post('/api/perguntar', async (req, res) => {
    const pergunta = typeof req.body?.pergunta === 'string' ? req.body.pergunta.trim() : '';
    if (!pergunta) return res.status(400).json({ erro: 'Informe a pergunta.' });
    if (pergunta.length > LIMITE_PERGUNTA) {
      return res.status(413).json({ erro: `A pergunta passa de ${LIMITE_PERGUNTA} caracteres.` });
    }
    if (!rag?.pronto()) return res.status(503).json({ erro: 'A base de conhecimento ainda está carregando.' });

    const trabalho = fila.then(async () => {
      const inicio = performance.now();
      const { resposta, trechos, gerada } = await rag.responder(pergunta);
      return {
        resposta,
        encontrada: gerada,
        // Numa recusa não há fonte a citar: os trechos achados são de outro assunto.
        fontes: gerada ? trechos.map(({ fonte, texto, semelhanca }) => ({ fonte, trecho: texto, semelhanca })) : [],
        segundos: (performance.now() - inicio) / 1000,
      };
    });
    fila = trabalho.catch(() => {});

    try {
      res.json(await trabalho);
    } catch (erro) {
      console.error('falha na resposta:', erro);
      res.status(500).json({ erro: 'Não consegui responder à pergunta.' });
    }
  });

  app.post('/api/traduzir', async (req, res) => {
    const texto = typeof req.body?.texto === 'string' ? req.body.texto.trim() : '';
    if (!texto) return res.status(400).json({ erro: 'Informe o texto a traduzir.' });
    if (texto.length > LIMITE_CARACTERES) {
      return res.status(413).json({ erro: `O texto passa de ${LIMITE_CARACTERES} caracteres.` });
    }
    if (!tradutor.pronto()) return res.status(503).json({ erro: 'O tradutor ainda está carregando.' });

    const trabalho = fila.then(async () => {
      const inicio = performance.now();
      const traducao = await tradutor.traduzir(texto);
      return { traducao, segundos: (performance.now() - inicio) / 1000 };
    });
    fila = trabalho.catch(() => {});

    try {
      res.json(await trabalho);
    } catch (erro) {
      console.error('falha na tradução:', erro);
      res.status(500).json({ erro: 'Não consegui traduzir o texto.' });
    }
  });

  // O navegador só fala com o Node: o serviço de voz não fica exposto.
  app.post('/api/audio', async (req, res) => {
    const texto = typeof req.body?.texto === 'string' ? req.body.texto.trim() : '';
    if (!texto) return res.status(400).json({ erro: 'Informe o texto a narrar.' });
    if (texto.length > LIMITE_CARACTERES) {
      return res.status(413).json({ erro: `O texto passa de ${LIMITE_CARACTERES} caracteres.` });
    }

    let resposta;
    let audio;
    try {
      resposta = await fetch(`${urlVoz}/tts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ texto }),
        signal: AbortSignal.timeout(110_000),
      });
      audio = Buffer.from(await resposta.arrayBuffer());
    } catch (erro) {
      console.error('serviço de voz indisponível:', erro.message);
      return res.status(503).json({ erro: 'O serviço de voz não respondeu.' });
    }
    if (!resposta.ok) {
      console.error('serviço de voz respondeu', resposta.status);
      return res.status(resposta.status === 503 ? 503 : 500).json({ erro: 'Não consegui gerar o áudio.' });
    }
    res.set({
      'content-type': 'audio/wav',
      'x-tempo-segundos': resposta.headers.get('x-tempo-segundos') ?? '0',
      'x-cache': resposta.headers.get('x-cache') ?? 'nao',
    });
    res.send(audio);
  });

  return app;
}
