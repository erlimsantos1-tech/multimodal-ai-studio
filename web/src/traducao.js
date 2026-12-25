const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Repete enquanto a API responde que o modelo ainda está carregando (502 ou 503).
export async function traduzir(texto, { idioma = 'pt', aoAguardar, cancelado, tentativas = 120, intervalo = 5000, buscar = fetch } = {}) {
  for (let i = 0; i < tentativas && !cancelado?.(); i += 1) {
    const resposta = await buscar('/api/traduzir', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ texto, idioma }),
    });
    if (resposta.ok) return resposta.json();
    if (resposta.status !== 502 && resposta.status !== 503) throw new Error(`A API respondeu ${resposta.status}.`);
    aoAguardar?.();
    await esperar(intervalo);
  }
  throw new Error('O tradutor não ficou pronto a tempo.');
}
