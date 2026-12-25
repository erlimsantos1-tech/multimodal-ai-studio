import { criarApp } from './app.js';
import { criarTradutor } from './tradutor.js';

const PORTA = Number(process.env.PORTA ?? 3000);
const tradutor = criarTradutor();

criarApp(tradutor).listen(PORTA, () => console.log(`API ouvindo na porta ${PORTA}`));

console.log('Carregando o tradutor...');
const inicio = Date.now();
tradutor
  .carregar()
  .then(() => console.log(`Tradutor pronto em ${((Date.now() - inicio) / 1000).toFixed(1)} s`))
  .catch((erro) => {
    console.error('Não foi possível carregar o tradutor:', erro);
    process.exit(1); // o Docker reinicia o serviço
  });
