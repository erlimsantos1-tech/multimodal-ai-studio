import { pipeline } from '@huggingface/transformers';

const MODELO = 'Xenova/vit-gpt2-image-captioning';
let carregando = null;

function carregar() {
  carregando ??= pipeline('image-to-text', MODELO, {
    dtype: 'q8',
    progress_callback: (p) => {
      if (p.status === 'progress' && p.file?.endsWith('.onnx')) {
        self.postMessage({ tipo: 'download', arquivo: p.file, percentual: Math.round(p.progress) });
      }
    },
  }).catch((erro) => {
    carregando = null; // permite tentar de novo
    throw erro;
  });
  return carregando;
}

self.onmessage = async ({ data }) => {
  const { id, url } = data;
  try {
    const modelo = await carregar();
    self.postMessage({ tipo: 'gerando', id });
    const inicio = performance.now();
    const [saida] = await modelo(url);
    const segundos = (performance.now() - inicio) / 1000;
    self.postMessage({ tipo: 'legenda', id, texto: saida.generated_text.trim(), segundos });
  } catch (erro) {
    self.postMessage({ tipo: 'erro', id, mensagem: String(erro?.message ?? erro) });
  }
};
