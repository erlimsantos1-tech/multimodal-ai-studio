// Código usado pela tela => código que o modelo opus-mt-en-ROMANCE espera antes do texto.
export const IDIOMAS = { pt: '>>pt_br<<', es: '>>es<<' };

// Sem idioma no pedido vale o português. Devolve null quando o idioma não é atendido.
export function lerIdioma(valor = 'pt') {
  return typeof valor === 'string' && Object.hasOwn(IDIOMAS, valor) ? valor : null;
}
