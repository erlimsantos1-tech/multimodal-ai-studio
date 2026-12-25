import { useEffect, useState } from 'react';
import { pedirAudio } from './audio.js';

export default function Narracao({ texto, idioma }) {
  const [estado, setEstado] = useState({ fase: 'gerando' });

  useEffect(() => {
    let cancelado = false;
    let url;
    setEstado({ fase: 'gerando' });
    pedirAudio(texto, { idioma, cancelado: () => cancelado })
      .then(({ arquivo, segundos, doCache }) => {
        if (cancelado) return;
        url = URL.createObjectURL(arquivo);
        setEstado({ fase: 'pronto', url, segundos, doCache });
      })
      .catch((erro) => !cancelado && setEstado({ fase: 'erro', detalhe: erro.message }));
    return () => {
      cancelado = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [texto, idioma]);

  return (
    <section>
      <h2>Áudio</h2>
      {estado.fase === 'gerando' && <p>Gerando o áudio...</p>}
      {estado.fase === 'pronto' && (
        <>
          <audio controls src={estado.url} />
          <p className="sub">
            {estado.doCache ? 'Reaproveitado do cache' : `Gerado em ${estado.segundos.toFixed(1)} s`}
            {' · '}
            <a href={estado.url} download="legenda.wav">Baixar o arquivo</a>
          </p>
        </>
      )}
      {estado.fase === 'erro' && <p className="erro">Não consegui gerar o áudio. {estado.detalhe}</p>}
    </section>
  );
}
