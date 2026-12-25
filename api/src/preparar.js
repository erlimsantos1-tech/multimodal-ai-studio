// As legendas em inglês usam "sitting" também para objetos ("bananas sitting on a table"),
// e a tradução literal vira "bananas sentadas". Sem pessoa ou animal antes do verbo, ele sai.
const SERES = /\b(man|men|woman|women|person|people|boy|girl|child|children|kid|kids|baby|lady|guy|player|players|cat|cats|dog|dogs|bird|birds|horse|horses|cow|cows|sheep|elephant|elephants|bear|bears|zebra|zebras|giraffe|giraffes|animal|animals)\b/i;
const POSTURA = /\b(?:sitting|laying|lying)\s+(?=(?:on|in|next|near|beside|at|by|under)\b)/gi;

// O opus-mt não tem "watermelon" no vocabulário: quebra em water+melo+n e traduz como água.
// Com o nome já em português dentro da frase em inglês, o modelo o copia corretamente.
const GLOSSARIO = [
  [/\bwatermelons\b/gi, 'melancias'],
  [/\bwatermelon\b/gi, 'melancia'],
];

export function prepararLegenda(texto) {
  const semPostura = texto.replace(POSTURA, (verbo, posicao) => (SERES.test(texto.slice(0, posicao)) ? verbo : ''));
  return GLOSSARIO.reduce((frase, [termo, nome]) => frase.replace(termo, nome), semPostura);
}

// O modelo erra o gênero destes substantivos ("uma morango").
const ARTIGO_ERRADO = /\b(u|U)ma (?=(?:morango|maracujá)(?!\p{L}))/gu;

export function ajustarTraducao(texto) {
  return texto.replace(ARTIGO_ERRADO, '$1m ');
}
