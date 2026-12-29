import { useEffect, useRef, useState } from 'react';
import { TIPOS, validarImagem } from './imagem.js';
import { traduzir } from './traducao.js';
import Narracao from './Narracao.jsx';
import Pergunta from './Pergunta.jsx';

export default function App() {
  const [url, setUrl] = useState(null);
  const [estado, setEstado] = useState({ fase: 'vazio' });
  const [traducao, setTraducao] = useState(null);
  const worker = useRef(null);
  const pedido = useRef(0);

  useEffect(() => {
    const w = new Worker(new URL('./legenda.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => {
      if (data.id !== undefined && data.id !== pedido.current) return; // resposta de imagem antiga
      if (data.tipo === 'download') setEstado({ fase: 'download', ...data });
      if (data.tipo === 'gerando') setEstado({ fase: 'gerando' });
      if (data.tipo === 'legenda') {
        setEstado({ fase: 'pronto', ...data });
        pedirTraducao(data.texto, data.id);
      }
      if (data.tipo === 'sem_legenda') setEstado({ fase: 'erro', mensagem: 'O modelo não conseguiu descrever esta imagem. Tente outra foto ou outro ângulo.' });
      if (data.tipo === 'erro') setEstado({ fase: 'erro', mensagem: 'Não consegui gerar a legenda. Verifique a internet e envie a imagem de novo.', detalhe: data.mensagem });
    };
    w.onerror = () => setEstado({ fase: 'erro', mensagem: 'Falha ao iniciar o processamento no navegador.' });
    worker.current = w;
    return () => w.terminate();
  }, []);

  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);

  async function pedirTraducao(texto, id) {
    const cancelado = () => id !== pedido.current;
    setTraducao({ fase: 'traduzindo' });
    try {
      const saida = await traduzir(texto, {
        cancelado,
        aoAguardar: () => !cancelado() && setTraducao({ fase: 'aguardando' }),
      });
      if (!cancelado()) setTraducao({ fase: 'pronto', ...saida });
    } catch (erro) {
      if (!cancelado()) setTraducao({ fase: 'erro', detalhe: erro.message });
    }
  }

  function escolher(evento) {
    const arquivo = evento.target.files?.[0];
    if (!arquivo) return;
    pedido.current += 1;
    setTraducao(null);
    const erro = validarImagem(arquivo);
    if (erro) {
      setUrl(null);
      setEstado({ fase: 'erro', mensagem: erro });
      return;
    }
    const nova = URL.createObjectURL(arquivo);
    setUrl(nova);
    setEstado({ fase: 'carregando' });
    worker.current.postMessage({ id: pedido.current, url: nova });
  }

  return (
    <main>
      <h1>Multimodal AI Studio</h1>
      <p className="sub">A imagem é processada no seu navegador e não é enviada a nenhum servidor. Só o texto da legenda vai para a API de tradução.</p>

      <label className="botao">
        Escolher imagem
        <input type="file" accept={TIPOS.join(',')} onChange={escolher} />
      </label>

      {url && <img src={url} alt={estado.fase === 'pronto' ? estado.texto : 'Imagem enviada'} />}

      <div aria-live="polite">
        {estado.fase === 'carregando' && <p>Carregando o modelo...</p>}
        {estado.fase === 'download' && <p>Baixando o modelo ({estado.arquivo}): {estado.percentual}%</p>}
        {estado.fase === 'gerando' && <p>Gerando a legenda...</p>}
        {estado.fase === 'pronto' && (
          <section>
            <h2>Legenda (inglês)</h2>
            <p className="legenda" lang="en">{estado.texto}</p>
            <p className="sub">Gerada em {estado.segundos.toFixed(1)} s</p>
          </section>
        )}
        {traducao && (
          <section>
            <h2>Tradução (português)</h2>
            {traducao.fase === 'traduzindo' && <p>Traduzindo...</p>}
            {traducao.fase === 'aguardando' && <p>O tradutor ainda está carregando. Na primeira vez ele é baixado.</p>}
            {traducao.fase === 'pronto' && (
              <>
                <p className="legenda">{traducao.traducao}</p>
                <p className="sub">Traduzida em {traducao.segundos.toFixed(1)} s</p>
              </>
            )}
            {traducao.fase === 'erro' && <p className="erro">Não consegui traduzir. {traducao.detalhe}</p>}
          </section>
        )}
        {traducao?.fase === 'pronto' && <Narracao texto={traducao.traducao} />}
        {estado.fase === 'erro' && <p className="erro">{estado.mensagem}</p>}
        {estado.detalhe && <p className="sub">Detalhe técnico: {estado.detalhe}</p>}
      </div>

      <Pergunta />
    </main>
  );
}
