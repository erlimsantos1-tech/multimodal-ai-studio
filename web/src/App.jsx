import { useEffect, useRef, useState } from 'react';
import { IDIOMAS } from './idiomas.js';
import { TIPOS, validarImagem } from './imagem.js';
import { traduzir } from './traducao.js';
import Narracao from './Narracao.jsx';

const LIMITE_CARACTERES = 500; // o mesmo limite da API

export default function App() {
  const [url, setUrl] = useState(null);
  const [estado, setEstado] = useState({ fase: 'vazio' });
  const [legenda, setLegenda] = useState(''); // começa com o texto do modelo e pode ser editada
  const [idioma, setIdioma] = useState('pt');
  const [traducao, setTraducao] = useState(null);
  const worker = useRef(null);
  const pedido = useRef(0);
  const pedidoTraducao = useRef(0);
  const idiomaAtual = useRef('pt'); // lido pelo aviso do worker, que não acompanha o estado

  useEffect(() => {
    const w = new Worker(new URL('./legenda.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => {
      if (data.id !== undefined && data.id !== pedido.current) return; // resposta de imagem antiga
      if (data.tipo === 'download') setEstado({ fase: 'download', ...data });
      if (data.tipo === 'gerando') setEstado({ fase: 'gerando' });
      if (data.tipo === 'legenda') {
        setEstado({ fase: 'pronto', ...data });
        setLegenda(data.texto);
        pedirTraducao(data.texto);
      }
      if (data.tipo === 'erro') setEstado({ fase: 'erro', mensagem: 'Não consegui gerar a legenda. Verifique a internet e envie a imagem de novo.', detalhe: data.mensagem });
    };
    w.onerror = () => setEstado({ fase: 'erro', mensagem: 'Falha ao iniciar o processamento no navegador.' });
    worker.current = w;
    return () => w.terminate();
  }, []);

  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);

  // Só vale a resposta do último pedido: trocar a imagem, o texto ou o idioma descarta as anteriores.
  async function pedirTraducao(texto) {
    pedidoTraducao.current += 1;
    const id = pedidoTraducao.current;
    const cancelado = () => id !== pedidoTraducao.current;
    const base = { origem: texto, idioma: idiomaAtual.current };
    setTraducao({ ...base, fase: 'traduzindo' });
    try {
      const saida = await traduzir(texto, {
        idioma: base.idioma,
        cancelado,
        aoAguardar: () => !cancelado() && setTraducao({ ...base, fase: 'aguardando' }),
      });
      if (!cancelado()) setTraducao({ ...base, fase: 'pronto', ...saida });
    } catch (erro) {
      if (!cancelado()) setTraducao({ ...base, fase: 'erro', detalhe: erro.message });
    }
  }

  function trocarIdioma(evento) {
    idiomaAtual.current = evento.target.value;
    setIdioma(evento.target.value);
    if (estado.fase === 'pronto' && textoLegenda) pedirTraducao(textoLegenda);
  }

  function escolher(evento) {
    const arquivo = evento.target.files?.[0];
    if (!arquivo) return;
    pedido.current += 1;
    pedidoTraducao.current += 1;
    setTraducao(null);
    setLegenda('');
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

  const textoLegenda = legenda.trim();
  const mudou = traducao !== null && textoLegenda !== traducao.origem;
  const destino = IDIOMAS.find((i) => i.codigo === traducao?.idioma);

  return (
    <main>
      <h1>Multimodal AI Studio</h1>
      <p className="sub">A imagem é processada no seu navegador e não é enviada a nenhum servidor. Só o texto da legenda vai para a API de tradução.</p>

      <label className="botao">
        Escolher imagem
        <input type="file" accept={TIPOS.join(',')} onChange={escolher} />
      </label>

      {url && <img src={url} alt={textoLegenda || 'Imagem enviada'} />}

      <div aria-live="polite">
        {estado.fase === 'carregando' && <p>Carregando o modelo...</p>}
        {estado.fase === 'download' && <p>Baixando o modelo ({estado.arquivo}): {estado.percentual}%</p>}
        {estado.fase === 'gerando' && <p>Gerando a legenda...</p>}
      </div>

      {estado.fase === 'pronto' && (
        <section>
          <h2><label htmlFor="legenda">Legenda (inglês)</label></h2>
          <textarea
            id="legenda"
            className="legenda"
            lang="en"
            rows={2}
            maxLength={LIMITE_CARACTERES}
            value={legenda}
            onChange={(evento) => setLegenda(evento.target.value)}
          />
          <p className="sub">
            Gerada em {estado.segundos.toFixed(1)} s{textoLegenda !== estado.texto && ' · editada por você'}
          </p>
          <p className="acoes">
            <label>
              Traduzir para{' '}
              <select value={idioma} onChange={trocarIdioma}>
                {IDIOMAS.map(({ codigo, nome }) => <option key={codigo} value={codigo}>{nome}</option>)}
              </select>
            </label>
            <button type="button" disabled={!textoLegenda || !(mudou || traducao?.fase === 'erro')} onClick={() => pedirTraducao(textoLegenda)}>
              Traduzir novamente
            </button>
          </p>
        </section>
      )}

      <div aria-live="polite">
        {mudou && <p className="sub">A legenda mudou. A tradução e o áudio abaixo ainda são do texto anterior.</p>}
        {traducao && (
          <section>
            <h2>Tradução ({destino.nome})</h2>
            {traducao.fase === 'traduzindo' && <p>Traduzindo...</p>}
            {traducao.fase === 'aguardando' && <p>O tradutor ainda está carregando. Na primeira vez ele é baixado.</p>}
            {traducao.fase === 'pronto' && (
              <>
                <p className="legenda" lang={destino.lang}>{traducao.traducao}</p>
                <p className="sub">Traduzida em {traducao.segundos.toFixed(1)} s</p>
              </>
            )}
            {traducao.fase === 'erro' && <p className="erro">Não consegui traduzir. {traducao.detalhe}</p>}
          </section>
        )}
        {traducao?.fase === 'pronto' && <Narracao texto={traducao.traducao} idioma={traducao.idioma} />}
        {estado.fase === 'erro' && <p className="erro">{estado.mensagem}</p>}
        {estado.detalhe && <p className="sub">Detalhe técnico: {estado.detalhe}</p>}
      </div>
    </main>
  );
}
