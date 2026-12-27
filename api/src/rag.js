import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';

export const RECUSA = 'Não encontrei essa informação na base.';
// Medidos em api/avaliacao/rag.mjs: perguntas da base pontuaram de 0,855 a 0,927 e
// perguntas de fora de 0,759 a 0,834 (28 perguntas).
export const LIMIAR = 0.84;
export const MARGEM = 0.03;
const INSTRUCAO =
  'Responda em português, em no máximo duas frases, usando somente o contexto. ' +
  `Se a resposta não estiver no contexto, diga exatamente: "${RECUSA}"`;

// Um arquivo .md por assunto: a primeira linha é o título, repetido em cada trecho
// para que a busca saiba de que assunto o trecho trata.
export async function lerTrechos(pasta) {
  const divisor = new RecursiveCharacterTextSplitter({ chunkSize: 500, chunkOverlap: 50 });
  const trechos = [];
  for (const arquivo of readdirSync(pasta).filter((nome) => nome.endsWith('.md')).sort()) {
    const [titulo, ...corpo] = readFileSync(join(pasta, arquivo), 'utf8').split('\n');
    const assunto = titulo.replace(/^#\s*/, '').trim();
    for (const parte of await divisor.splitText(corpo.join('\n').trim())) {
      trechos.push({ fonte: arquivo, texto: `${assunto}. ${parte}` });
    }
  }
  return trechos;
}

const paraBlob = (vetor) => new Uint8Array(Float32Array.from(vetor).buffer);
const paraVetor = (blob) => new Float32Array(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength));
// Os vetores chegam normalizados, então o produto escalar é a semelhança de cosseno.
const semelhanca = (a, b) => a.reduce((soma, valor, i) => soma + valor * b[i], 0);

// embutir(textos, tipo) devolve um vetor normalizado por texto; tipo é 'passage' ou 'query'.
export function criarBase(embutir, caminho = ':memory:') {
  const banco = new DatabaseSync(caminho);
  banco.exec('CREATE TABLE IF NOT EXISTS meta (chave TEXT PRIMARY KEY, valor TEXT)');
  banco.exec('CREATE TABLE IF NOT EXISTS trechos (id INTEGER PRIMARY KEY, fonte TEXT, texto TEXT, vetor BLOB)');
  return {
    // Só recalcula os vetores quando o conteúdo da base muda. Devolve true se indexou.
    async indexar(trechos) {
      const marca = createHash('sha256').update(JSON.stringify(trechos)).digest('hex');
      if (banco.prepare("SELECT valor FROM meta WHERE chave = 'marca'").get()?.valor === marca) return false;
      const vetores = await embutir(trechos.map((trecho) => trecho.texto), 'passage');
      banco.exec('BEGIN');
      banco.exec('DELETE FROM trechos');
      const inserir = banco.prepare('INSERT INTO trechos (fonte, texto, vetor) VALUES (?, ?, ?)');
      trechos.forEach((trecho, i) => inserir.run(trecho.fonte, trecho.texto, paraBlob(vetores[i])));
      banco.prepare("INSERT OR REPLACE INTO meta VALUES ('marca', ?)").run(marca);
      banco.exec('COMMIT');
      return true;
    },
    async buscar(pergunta, quantos = 3) {
      const [consulta] = await embutir([pergunta], 'query');
      return banco
        .prepare('SELECT fonte, texto, vetor FROM trechos')
        .all()
        .map(({ fonte, texto, vetor }) => ({ fonte, texto, semelhanca: semelhanca(consulta, paraVetor(vetor)) }))
        .sort((a, b) => b.semelhanca - a.semelhanca)
        .slice(0, quantos);
    },
  };
}

// gerar(mensagens) devolve o texto da resposta. Abaixo do limiar, o modelo nem é chamado.
// Só entram no contexto os trechos a até `margem` de semelhança do melhor: os demais
// são de outro assunto e confundem um modelo pequeno.
export function criarRag({ base, gerar, limiar, margem = Infinity, instrucao = INSTRUCAO }) {
  return {
    async responder(pergunta) {
      const trechos = await base.buscar(pergunta);
      if (!trechos.length || trechos[0].semelhanca < limiar) return { resposta: RECUSA, trechos, gerada: false };
      const usados = trechos.filter((trecho) => trechos[0].semelhanca - trecho.semelhanca <= margem);
      const contexto = usados.map((trecho) => trecho.texto).join('\n');
      const resposta = await gerar([
        { role: 'system', content: instrucao },
        { role: 'user', content: `Contexto: ${contexto}\nPergunta: ${pergunta}` },
      ]);
      return { resposta: resposta.trim(), trechos: usados, gerada: true };
    },
  };
}
