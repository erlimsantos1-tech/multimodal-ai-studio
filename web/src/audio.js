const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Pede o áudio à API. Repete enquanto o serviço de voz ainda está subindo (502 ou 503).
export async function pedirAudio(texto, { idioma = 'pt', cancelado, tentativas = 24, intervalo = 5000, buscar = fetch } = {}) {
  for (let i = 0; i < tentativas && !cancelado?.(); i += 1) {
    const resposta = await buscar('/api/audio', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ texto, idioma }),
    });
    if (resposta.ok) {
      return {
        arquivo: await resposta.blob(),
        segundos: Number(resposta.headers.get('x-tempo-segundos') ?? 0),
        doCache: resposta.headers.get('x-cache') === 'sim',
      };
    }
    if (resposta.status !== 502 && resposta.status !== 503) throw new Error(`A API respondeu ${resposta.status}.`);
    await esperar(intervalo);
  }
  throw new Error('O serviço de voz não ficou pronto a tempo.');
}
