import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { criarApp } from './app.js';
import { carregarEmbutidor, carregarGerador } from './modelos-rag.js';
import { LIMIAR, MARGEM, criarBase, criarRag, lerTrechos } from './rag.js';
import { criarTradutor } from './tradutor.js';

const PORTA = Number(process.env.PORTA ?? 3000);
const PASTA_BASE = fileURLToPath(new URL('../base', import.meta.url));
const BANCO = join(process.env.MODELOS_DIR ?? './.modelos', 'base.sqlite');
const tradutor = criarTradutor();

let rag = null;
const base = { pronto: () => rag !== null, responder: (pergunta) => rag.responder(pergunta) };
const segundos = (inicio) => ((Date.now() - inicio) / 1000).toFixed(1);

async function carregarBase() {
  const inicio = Date.now();
  const banco = criarBase(await carregarEmbutidor(), BANCO);
  const trechos = await lerTrechos(PASTA_BASE);
  const indexou = await banco.indexar(trechos);
  const gerar = await carregarGerador();
  const assuntos = [...new Set(trechos.map((trecho) => trecho.assunto))];
  rag = criarRag({ base: banco, gerar, limiar: LIMIAR, margem: MARGEM, assuntos });
  console.log(`Base de conhecimento pronta em ${segundos(inicio)} s (${indexou ? 'trechos indexados' : 'índice reaproveitado'})`);
}

criarApp(tradutor, { rag: base }).listen(PORTA, () => console.log(`API ouvindo na porta ${PORTA}`));

// Um modelo de cada vez, para o pico de memória da carga não se somar.
console.log('Carregando o tradutor...');
const inicio = Date.now();
tradutor
  .carregar()
  .then(() => console.log(`Tradutor pronto em ${segundos(inicio)} s`))
  .then(carregarBase)
  .catch((erro) => {
    console.error('Não foi possível carregar os modelos:', erro);
    process.exit(1); // o Docker reinicia o serviço
  });
