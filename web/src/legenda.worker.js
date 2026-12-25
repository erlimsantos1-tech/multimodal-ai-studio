import { AutoProcessor, Florence2ForConditionalGeneration, load_image } from '@huggingface/transformers';

const MODELO = 'onnx-community/Florence-2-base-ft';
const TAREFA = '<CAPTION>';
let carregando = null;

function carregar() {
  const progress_callback = (p) => {
    if (p.status === 'progress' && p.file?.endsWith('.onnx')) {
      self.postMessage({ tipo: 'download', arquivo: p.file, percentual: Math.round(p.progress) });
    }
  };
  carregando ??= Promise.all([
    Florence2ForConditionalGeneration.from_pretrained(MODELO, { dtype: 'q8', progress_callback }),
    AutoProcessor.from_pretrained(MODELO),
  ]).catch((erro) => {
    carregando = null; // permite tentar de novo
    throw erro;
  });
  return carregando;
}

self.onmessage = async ({ data }) => {
  const { id, url } = data;
  try {
    const [modelo, processador] = await carregar();
    self.postMessage({ tipo: 'gerando', id });
    const inicio = performance.now();
    const imagem = await load_image(url);
    const entradas = await processador(imagem, processador.construct_prompts(TAREFA));
    const ids = await modelo.generate({ ...entradas, max_new_tokens: 60 });
    const bruto = processador.batch_decode(ids, { skip_special_tokens: false })[0];
    const texto = processador.post_process_generation(bruto, TAREFA, imagem.size)[TAREFA].trim();
    const segundos = (performance.now() - inicio) / 1000;
    self.postMessage({ tipo: 'legenda', id, texto, segundos });
  } catch (erro) {
    self.postMessage({ tipo: 'erro', id, mensagem: String(erro?.message ?? erro) });
  }
};
