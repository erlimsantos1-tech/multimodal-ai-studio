// Mede a busca e a resposta da base de conhecimento com os modelos reais.
// Uso: docker compose build api; docker compose run --rm --no-deps api node avaliacao/rag.mjs
// Rodada 1 (limiar 0, três trechos, q4): busca 10 de 10, resposta 7 de 10, recusa 1 de 4.
// Esta rodada compara formas de montar o contexto e a instrução, com o limiar de recusa
// tirado da rodada 1, e confere tudo em perguntas novas (validação).
import { fileURLToPath } from 'node:url';
import { carregarEmbutidor, carregarGerador } from '../src/modelos-rag.js';
import { RECUSA, criarBase, criarRag, lerTrechos } from '../src/rag.js';

const LIMIAR = 0.84; // rodada 1: menor acerto 0,855; maior pergunta de fora 0,821

// [pergunta, arquivo esperado (null = fora da base), palavras aceitas na resposta certa]
const CALIBRACAO = [
  ['Qual é a porcentagem de água da melancia?', 'melancia.md', ['92']],
  ['De onde vem a cor vermelha da melancia?', 'melancia.md', ['licopeno']],
  ['O que são os pontinhos na superfície do morango?', 'morango.md', ['aquenio']],
  ['Qual país é o maior produtor de maracujá?', 'maracuja.md', ['brasil']],
  ['Qual é o fruto verdadeiro do cajueiro?', 'caju.md', ['castanha']],
  ['Por que a castanha de caju precisa ser torrada?', 'caju.md', ['caustico', 'irrita']],
  ['A bananeira é uma árvore?', 'banana.md', ['erva', 'nao e uma arvore']],
  ['Como se chama a uva seca?', 'uva.md', ['passa']],
  ['O que é a bromelina?', 'abacaxi.md', ['enzima']],
  ['Como se chama o conjunto de folhas no topo do abacaxi?', 'abacaxi.md', ['coroa']],
  ['Quem descobriu o Brasil?', null],
  ['Qual é a capital da França?', null],
  ['Quantas calorias tem uma manga?', null],
  ['Como trocar o pneu de um carro?', null],
];
const VALIDACAO = [
  ['A que família pertence a melancia?', 'melancia.md', ['cucurbit']],
  ['Qual é a origem da melancia?', 'melancia.md', ['africa']],
  ['De qual vitamina o morango é rico?', 'morango.md', ['vitamina c']],
  ['Qual é a espécie de maracujá mais cultivada no Brasil?', 'maracuja.md', ['amarelo', 'azedo', 'edulis']],
  ['Como é conhecida a flor do maracujazeiro?', 'maracuja.md', ['paixao']],
  ['Em que região do Brasil o cajueiro é muito comum?', 'caju.md', ['nordeste']],
  ['De que mineral a banana é rica?', 'banana.md', ['potassio']],
  ['Qual é a origem da banana?', 'banana.md', ['asia']],
  ['Que bebidas são feitas com uva?', 'uva.md', ['vinho']],
  ['A que família pertence o abacaxi?', 'abacaxi.md', ['bromeli']],
  ['Quanto custa um quilo de uva?', null],
  ['Quem escreveu Dom Casmurro?', null],
  ['Qual é a previsão do tempo para amanhã?', null],
  ['Como plantar tomate?', null],
];

const INSTRUCAO_NOVA =
  'Você responde perguntas usando apenas o contexto fornecido. Responda em uma frase curta, ' +
  'em português do Brasil, repetindo as palavras do contexto. Não use nenhum outro conhecimento. ' +
  `Se o contexto não responder à pergunta, diga exatamente: "${RECUSA}"`;

const VARIANTES = [
  ['A: trechos a até 0,03 do melhor, instrução atual', { margem: 0.03 }],
  ['B: só o melhor trecho, instrução atual', { margem: 0 }],
  ['C: trechos a até 0,03 do melhor, instrução nova', { margem: 0.03, instrucao: INSTRUCAO_NOVA }],
];

const simples = (texto) => texto.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const s = (inicio) => ((Date.now() - inicio) / 1000).toFixed(1);

let t = Date.now();
const embutir = await carregarEmbutidor();
const gerar = await carregarGerador();
console.log(`modelos carregados em ${s(t)} s`);
const base = criarBase(embutir);
await base.indexar(await lerTrechos(fileURLToPath(new URL('../base', import.meta.url))));

console.log(`\n== BUSCA E LIMIAR ${LIMIAR} (igual para todas as variantes)`);
for (const [nome, grupo] of [['calibração', CALIBRACAO], ['validação', VALIDACAO]]) {
  let certas = 0;
  for (const [pergunta, esperado] of grupo) {
    const [melhor] = await base.buscar(pergunta);
    const passou = melhor.semelhanca >= LIMIAR;
    const ok = esperado === null ? !passou : passou && melhor.fonte === esperado;
    if (ok) certas += 1;
    console.log(`${ok ? 'ok  ' : 'ERRO'} ${melhor.semelhanca.toFixed(3)} ${melhor.fonte.padEnd(12)} ${esperado ?? 'fora da base'} | ${pergunta}`);
  }
  console.log(`-- ${nome}: ${certas} de ${grupo.length}\n`);
}

for (const [titulo, opcoes] of VARIANTES) {
  console.log(`\n== VARIANTE ${titulo}`);
  const rag = criarRag({ base, gerar, limiar: LIMIAR, ...opcoes });
  for (const [nome, grupo] of [['calibração', CALIBRACAO], ['validação', VALIDACAO]]) {
    let certas = 0;
    let recusas = 0;
    const tempos = [];
    for (const [pergunta, esperado, palavras] of grupo) {
      t = Date.now();
      const { resposta, gerada } = await rag.responder(pergunta);
      const texto = simples(resposta);
      const recusou = texto.startsWith(simples(RECUSA));
      const ok = esperado === null ? recusou : !recusou && palavras.some((palavra) => texto.includes(palavra));
      if (ok && esperado !== null) certas += 1;
      if (ok && esperado === null) recusas += 1;
      if (!gerada) continue; // recusa pelo limiar: já listada acima
      tempos.push(Number(s(t)));
      console.log(`${ok ? 'ok  ' : 'ERRO'} (${s(t)} s) ${pergunta} => ${resposta.replace(/\s+/g, ' ')}`);
    }
    const media = tempos.length ? (tempos.reduce((a, b) => a + b, 0) / tempos.length).toFixed(1) : '-';
    console.log(`-- ${nome}: respostas certas ${certas} de 10 | recusas certas ${recusas} de 4 | média ${media} s\n`);
  }
}
console.log(`pico de memória deste teste: ${Math.round(process.resourceUsage().maxRSS / 1024)} MB`);
