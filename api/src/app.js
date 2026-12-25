import express from 'express';

export const LIMITE_CARACTERES = 500;

// O tradutor é injetado para que os testes não precisem carregar o modelo.
export function criarApp(tradutor) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));

  let fila = Promise.resolve(); // uma tradução por vez, para não estourar a memória

  app.get('/api/saude', (_req, res) => {
    res.status(tradutor.pronto() ? 200 : 503).json({ tradutor: tradutor.pronto() ? 'pronto' : 'carregando' });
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

  return app;
}
