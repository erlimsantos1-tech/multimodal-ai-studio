import { useRef, useState } from 'react';
import { perguntar } from './pergunta.js';

const LIMITE = 300;

export default function Pergunta() {
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState({ fase: 'vazio' });
  const pedido = useRef(0);

  async function enviar(evento) {
    evento.preventDefault();
    const pergunta = texto.trim();
    if (!pergunta) return;
    const id = (pedido.current += 1);
    const cancelado = () => id !== pedido.current;
    setEstado({ fase: 'buscando' });
    try {
      const saida = await perguntar(pergunta, {
        cancelado,
        aoAguardar: () => !cancelado() && setEstado({ fase: 'aguardando' }),
      });
      if (!cancelado()) setEstado({ fase: 'pronto', ...saida });
    } catch (erro) {
      if (!cancelado()) setEstado({ fase: 'erro', detalhe: erro.message });
    }
  }

  return (
    <section>
      <h2>Pergunte à base de conhecimento</h2>
      <p className="sub">A base tem fichas sobre melancia, morango, maracujá, caju, banana, uva e abacaxi. A resposta usa só esses textos.</p>
      <form className="pergunta" onSubmit={enviar}>
        <input
          type="text"
          value={texto}
          maxLength={LIMITE}
          onChange={(evento) => setTexto(evento.target.value)}
          placeholder="Ex.: Qual é a porcentagem de água da melancia?"
          aria-label="Pergunta"
        />
        <button className="botao" type="submit" disabled={!texto.trim() || estado.fase === 'buscando'}>Perguntar</button>
      </form>
      <div aria-live="polite">
        {estado.fase === 'buscando' && <p>Buscando na base e gerando a resposta...</p>}
        {estado.fase === 'aguardando' && <p>A base de conhecimento ainda está carregando. Na primeira vez os modelos são baixados.</p>}
        {estado.fase === 'pronto' && (
          <>
            <p className="legenda">{estado.resposta}</p>
            <p className="sub">
              {estado.encontrada ? `Respondida em ${estado.segundos.toFixed(1)} s` : 'Pergunta fora do assunto da base: recusada sem acionar o modelo de resposta'}
            </p>
            {estado.fontes.length > 0 && (
              <details>
                <summary>Fontes usadas ({estado.fontes.length})</summary>
                {estado.fontes.map((fonte, i) => (
                  <p className="sub" key={i}>
                    <strong>{fonte.fonte}</strong> (semelhança {fonte.semelhanca.toFixed(2)}): {fonte.trecho}
                  </p>
                ))}
              </details>
            )}
          </>
        )}
        {estado.fase === 'erro' && <p className="erro">Não consegui responder. {estado.detalhe}</p>}
      </div>
    </section>
  );
}
