// As legendas em inglês usam "sitting" também para objetos ("bananas sitting on a table"),
// e a tradução literal vira "bananas sentadas". Sem pessoa ou animal antes do verbo, ele sai.
const SERES = /\b(man|men|woman|women|person|people|boy|girl|child|children|kid|kids|baby|lady|guy|player|players|cat|cats|dog|dogs|bird|birds|horse|horses|cow|cows|sheep|elephant|elephants|bear|bears|zebra|zebras|giraffe|giraffes|animal|animals)\b/i;
const POSTURA = /\b(?:sitting|laying|lying)\s+(?=(?:on|in|next|near|beside|at|by|under)\b)/gi;

export function prepararLegenda(texto) {
  return texto.replace(POSTURA, (verbo, posicao) => (SERES.test(texto.slice(0, posicao)) ? verbo : ''));
}
