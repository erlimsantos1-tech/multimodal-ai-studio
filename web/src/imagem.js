export const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];
export const TAMANHO_MAXIMO = 8 * 1024 * 1024;

// Devolve a mensagem de erro, ou null quando o arquivo pode ser processado.
export function validarImagem(arquivo) {
  if (!TIPOS.includes(arquivo.type)) return 'Envie uma imagem JPG, PNG ou WebP.';
  if (arquivo.size > TAMANHO_MAXIMO) return 'A imagem passa de 8 MB.';
  return null;
}
