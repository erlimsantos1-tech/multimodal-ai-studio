// O Florence-2 devolve "unanswerable" quando não consegue descrever a imagem.
export function legendaValida(texto) {
  const limpo = (texto ?? '').toLowerCase().replace(/[^a-z]/g, '');
  return limpo.length > 0 && limpo !== 'unanswerable';
}

// Tenta cada tarefa em ordem e devolve a primeira legenda válida, ou null.
export async function primeiraLegenda(tarefas, descrever) {
  for (const tarefa of tarefas) {
    const texto = (await descrever(tarefa)).trim();
    if (legendaValida(texto)) return texto;
  }
  return null;
}
