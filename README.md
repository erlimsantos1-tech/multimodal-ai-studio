# Multimodal AI Studio

Projeto da disciplina IA Generativa Avançada (UniFECAF). Autor: Erli Martins dos Santos, RA 221680.

A aplicação recebe uma imagem, gera a legenda em inglês, traduz para o português do Brasil, narra a tradução em áudio e responde a perguntas sobre uma base de conhecimento. Todos os modelos são públicos e rodam localmente, sem placa de vídeo e sem chave de API.

## Problema e solução

Descrever imagens em português falado exige hoje três ou quatro serviços pagos em nuvem (visão, tradução, voz e um modelo de linguagem), cada um com custo por uso e envio de dados para terceiros. Para uma escola, uma loja pequena ou um projeto de acessibilidade, isso significa custo recorrente e exposição das imagens.

O Multimodal AI Studio mostra que o mesmo fluxo cabe em um notebook comum:

1. A imagem é processada no próprio navegador e não sai do computador.
2. Só o texto da legenda vai para a API local, que traduz.
3. Um serviço local transforma a tradução em áudio.
4. Perguntas são respondidas com base em fichas próprias, com a fonte exibida.

O custo é o tempo de resposta: de segundos, em vez de frações de segundo. As medições estão na seção de desempenho.

## Arquitetura

```mermaid
flowchart LR
  U[Usuário] --> W
  subgraph Navegador
    W[React + Vite] --> L[Web Worker: Transformers.js<br/>Florence-2, legenda]
  end
  W -- "/api (texto)" --> N[nginx]
  N --> A
  subgraph API [Node.js + Express]
    A[Rotas e fila] --> T[opus-mt: tradução]
    A --> R[RAG: e5-small + SQLite + Qwen2.5]
  end
  A -- "POST /tts (rede interna)" --> F[Python + Flask<br/>Kokoro: voz]
```

| Componente | Pasta | Papel |
| --- | --- | --- |
| Interface | `web/` | React 19 com Vite. Valida a imagem, roda a legenda em um Web Worker, mostra tradução, áudio e a caixa de perguntas. Em produção é servida pelo nginx, que também encaminha `/api` para o Node |
| API | `api/` | Node.js 24 com Express 5. Traduz, encaminha o pedido de áudio ao serviço de voz e responde às perguntas (busca nos trechos e geração da resposta) |
| Voz | `tts/` | Python 3.12 com Flask, servido pelo waitress. Gera arquivos WAV e guarda um cache em disco |
| Base de conhecimento | `api/base/` | Sete fichas em Markdown, indexadas em SQLite |

Comunicação: o navegador só fala com o nginx (porta 8080, publicada apenas em 127.0.0.1). O nginx repassa `/api` ao Node, e só o Node fala com o Flask, por uma rede Docker interna sem saída para a internet. Tudo é HTTP com JSON, exceto o áudio, devolvido como WAV.

## Modelos públicos

| Função | Modelo | Onde roda | Formato | Licença | Fonte |
| --- | --- | --- | --- | --- | --- |
| Legenda (imagem para texto) | [onnx-community/Florence-2-base-ft](https://huggingface.co/onnx-community/Florence-2-base-ft) | Navegador (Transformers.js, WebAssembly) | ONNX q8 | MIT | Hugging Face |
| Tradução inglês para português | [Xenova/opus-mt-en-ROMANCE](https://huggingface.co/Xenova/opus-mt-en-ROMANCE), conversão do [Helsinki-NLP/opus-mt-en-ROMANCE](https://huggingface.co/Helsinki-NLP/opus-mt-en-ROMANCE) | Node (Transformers.js) | ONNX fp32 | Apache 2.0 | Hugging Face |
| Busca semântica | [Xenova/multilingual-e5-small](https://huggingface.co/Xenova/multilingual-e5-small), conversão do [intfloat/multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small) | Node (Transformers.js) | ONNX q8 | MIT | Hugging Face |
| Resposta | [onnx-community/Qwen2.5-0.5B-Instruct](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct), conversão do [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) | Node (Transformers.js) | ONNX q4 | Apache 2.0 | Hugging Face |
| Voz (texto para áudio) | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), voz pf_dora, via [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) | Flask (kokoro-onnx) | ONNX | Apache 2.0 | Hugging Face e kokoro-onnx |

Todos rodam localmente. Nenhuma API externa de IA é usada: os modelos são baixados uma vez do Hugging Face (ou embutidos na imagem, no caso da voz) e depois ficam em cache.

Critérios de escolha: funcionar em CPU, caber na memória de um notebook, ter licença aberta e passar em um teste medido no computador do autor. Os testes que decidiram cada escolha:

**Legenda**, em 8 fotos de frutas (assunto principal correto):

| Modelo | Acertos | Tempo por foto |
| --- | --- | --- |
| Xenova/vit-gpt2-image-captioning (q8) | 2 de 8 | 0,9 a 1,6 s |
| Florence-2-base-ft (q8), adotado | 6 de 8 | 5,5 a 7,6 s no Node, 11,3 a 17,1 s no navegador |

O Florence-2 não identificou caju nem maracujá. Essas oito eram fotos de estúdio, usadas só na comparação e não incluídas no repositório. O resultado com fotos reais está em Exemplos de entrada e saída.

**Tradução**, em 10 legendas de teste:

| Modelo | Erros de sentido | Tempo por frase |
| --- | --- | --- |
| Xenova/m2m100_418M (q8) | 7 | 1,3 a 2,1 s |
| Xenova/opus-mt-en-ROMANCE (q8) | 1 | 0,3 a 0,4 s |
| Xenova/opus-mt-en-ROMANCE (fp32), adotado | 0 | 0,2 a 0,4 s |

**Voz**: o `suno/bark-small`, sugerido no enunciado, levou cerca de 242 s para gerar 10 s de áudio e foi reprovado na escuta (voz metálica e com sotaque). O Kokoro gerou 4,4 s de áudio em 5,3 s no mesmo teste e foi aprovado.

**Resposta**: o `Qwen2.5-1.5B-Instruct` levou de 9 a 63 s por resposta, usou 4,3 GB e cometeu erro factual. O de 0,5B respondeu em 4 a 8 s com 2,0 GB.

Medições brutas da primeira etapa: `docs/evidencias/e1/`.

### Ajustes na tradução

- A API remove "sitting", "laying" e "lying" quando não há pessoa ou animal na frase, para evitar "bananas sentadas". A legenda em inglês exibida não muda.
- "watermelon" não está no vocabulário do opus-mt (é quebrada em `water`+`melo`+`n` e saía como "um pouco de água"). A palavra é trocada por "melancia" antes da tradução.
- O artigo de "morango" e "maracujá" é corrigido depois da tradução ("uma morango" vira "um morango").

É um glossário pontual: outras palavras fora do vocabulário podem falhar do mesmo modo. Também restam desvios pequenos de concordância, como "um grupo de pessoas sentados".

## Tecnologias e bibliotecas

| Camada | Tecnologias |
| --- | --- |
| Interface | React 19, Vite 8, Transformers.js 4.3 (`@huggingface/transformers`), Web Worker, nginx 1.29 |
| API | Node.js 24, Express 5, Transformers.js 4.3, `@langchain/textsplitters`, SQLite nativo do Node (`node:sqlite`) |
| Voz | Python 3.12, Flask 3.1, waitress, kokoro-onnx, ONNX Runtime, soundfile |
| Infraestrutura | Docker e Docker Compose |
| Testes | `node --test` (interface e API) e `unittest` (voz) |

## Como executar

Requisitos: Docker Desktop, cerca de 8 GB de memória livre para o Docker e internet na primeira execução.

```
git clone https://github.com/erlimsantos1-tech/multimodal-ai-studio.git
cd multimodal-ai-studio
docker compose up --build
```

1. Espere as linhas "Tradutor pronto" e "Base de conhecimento pronta" no terminal. Na primeira execução a API baixa os modelos de tradução, busca e resposta (estimativa: entre 1 e 2 GB) e os guarda em um volume.
2. Abra http://localhost:8080.
3. Escolha uma imagem JPG, PNG ou WebP de até 8 MB. Na primeira vez o navegador baixa o modelo de legenda e o guarda em cache.
4. Leia a legenda e a tradução, ouça o áudio e faça uma pergunta à base de conhecimento.

A instalação a partir do ZIP do repositório, em uma pasta nova, foi testada no computador do autor.

Para parar: `Ctrl+C` e `docker compose down`. Os volumes `modelos` e `audios` preservam os modelos e o cache de áudio. Para apagar tudo: `docker compose down -v`.

### Containers

| Serviço | Imagem base | Porta | Limite de memória | Observações |
| --- | --- | --- | --- | --- |
| `web` | nginx:1.29-alpine | 8080 em 127.0.0.1 | sem limite (usa 5 MB) | Build em dois estágios: o Node compila, o nginx serve |
| `api` | node:24-bookworm-slim | interna (3000) | 6 GB | Roda como usuário sem privilégios, volume `modelos` |
| `tts` | python:3.12-slim | interna (5000) | 1 GB | Rede sem internet, modelo embutido com conferência SHA-256, volume `audios` |

Os testes automáticos rodam dentro do build de cada imagem: se um teste falha, a imagem não é gerada.

### Configuração de cada serviço

| Serviço | Variável | Padrão | Função |
| --- | --- | --- | --- |
| Interface (React) | nenhuma | | Em desenvolvimento, o Vite encaminha `/api` para `http://127.0.0.1:3000` (`web/vite.config.js`). Em produção, o nginx faz o mesmo para o serviço `api` (`web/nginx.conf`) |
| API | `PORTA` | 3000 | Porta HTTP |
| API | `MODELOS_DIR` | `/models` no container, `./.modelos` fora dele | Cache dos modelos e banco SQLite da base |
| API | `TTS_URL` | `http://tts:5000` no Compose | Endereço do serviço de voz |
| Voz | `MODELOS_DIR` | `/models` | Pasta com `kokoro-v1.0.onnx` e `voices-v1.0.bin` |
| Voz | `AUDIO_DIR` | `/audios` | Cache dos áudios gerados |
| API e voz | `ORT_DISABLE_TELEMETRY` | 1 | Desliga a telemetria do ONNX Runtime |

Não há chaves nem senhas: nenhum arquivo `.env` é necessário.

Execução sem Docker, para desenvolvimento (três terminais):

```
cd tts && pip install -r requirements.txt && MODELOS_DIR=./modelos AUDIO_DIR=./audios python servidor.py
cd api && npm ci && TTS_URL=http://127.0.0.1:5000 npm start
cd web && npm ci && npm run dev
```

O serviço de voz precisa dos dois arquivos do Kokoro em `MODELOS_DIR` (os endereços estão em `tts/Dockerfile`). O Vite encaminha `/api` para `http://127.0.0.1:3000`. O caminho com Docker é o que foi validado.

## API

| Rota | Entrada | Saída |
| --- | --- | --- |
| `GET /api/saude` | | 200 quando o tradutor está pronto. Informa também o estado da base |
| `POST /api/traduzir` | `{"texto": "a cat"}`, até 500 caracteres | `{"traducao", "segundos"}` |
| `POST /api/audio` | `{"texto": "um gato"}`, até 500 caracteres | Arquivo WAV. O Node repassa ao Flask (`POST /tts`) |
| `POST /api/perguntar` | `{"pergunta": "..."}`, até 300 caracteres | `{"resposta", "encontrada", "fontes", "segundos"}` |

Tradução e resposta entram na mesma fila, uma inferência por vez. Enquanto um modelo carrega, a rota responde 503 e a interface tenta de novo sozinha.

## Exemplos de entrada e saída

Quatro fotos do autor, feitas com celular, processadas no computador de teste. As fotos estão em `docs/exemplos/`.

| Entrada | Legenda (navegador) | Tradução (Node) | Áudio (Flask) | Tela |
| --- | --- | --- | --- | --- |
| <img src="docs/exemplos/foto-maca.jpg" width="120" alt="Maçã sobre uma bancada"> | "A red apple sitting on top of a table." em 11,8 s | "Uma maçã vermelha em cima de uma mesa." em 0,3 s | [audio-maca.wav](docs/exemplos/audio-maca.wav): 2 s de fala, gerados em 2,9 s | [tela-maca.png](docs/exemplos/tela-maca.png) |
| <img src="docs/exemplos/foto-limao.jpg" width="120" alt="Limão sobre uma bancada"> | "A green object on a white surface." em 11,8 s | "Um objeto verde em uma superfície branca." em 0,2 s | [audio-limao.wav](docs/exemplos/audio-limao.wav): 2 s de fala, gerados em 2,4 s | [tela-limao.png](docs/exemplos/tela-limao.png) |
| <img src="docs/exemplos/foto-ameixa.jpg" width="120" alt="Ameixa sobre uma bancada"> | "A maroon colored object on a marble surface." em 11,7 s | "Um objeto de cor marrom em uma superfície de mármore." em 0,2 s | [audio-ameixa.wav](docs/exemplos/audio-ameixa.wav): 3 s de fala, gerados em 2,9 s | [tela-ameixa.png](docs/exemplos/tela-ameixa.png) |
| <img src="docs/exemplos/foto-abacate.jpg" width="120" alt="Abacate sobre uma bancada"> | "In this image we can see a green color object on the white color surface." em 26,2 s, na segunda tentativa | "Nesta imagem podemos ver um objeto de cor verde na superfície de cor branca." em 0,3 s | [audio-abacate.wav](docs/exemplos/audio-abacate.wav): 4 s de fala, gerados em 4,2 s | [tela-abacate.png](docs/exemplos/tela-abacate.png) |

Os tempos são os exibidos nas telas. O arquivo `audio-maca.wav` foi baixado da tela do aplicativo. Os outros três foram gerados em uma execução separada do mesmo serviço de voz (`tts/app.py`, Kokoro, voz pf_dora), a partir das traduções da tabela. Todos são mono, 24 kHz.

O que esses exemplos mostram:

- A maçã foi reconhecida, e o verbo "sitting" foi removido antes da tradução, como descrito nos ajustes.
- Limão, ameixa e abacate receberam descrições corretas, mas genéricas: o modelo descreveu cor e superfície sem nomear a fruta. Com fotos de estúdio o resultado foi melhor (6 de 8). Fotos reais, vistas de cima, são mais difíceis para este modelo.
- Na foto do abacate o modelo devolveu "unanswerable" na legenda curta. O aplicativo detecta essa resposta e pede a legenda detalhada, o que dobra o tempo.
- "Maroon" foi traduzido como "marrom". O termo mais preciso seria "bordô".

<img src="docs/exemplos/tela-maca.png" width="420" alt="Tela do aplicativo com legenda, tradução, áudio e pergunta recusada">

Perguntas à base de conhecimento:

| Pergunta | Resposta | Tempo |
| --- | --- | --- |
| Qual é a porcentagem de água da melancia? | "A melancia contém cerca de 92% de água.", com a ficha `melancia.md` como fonte | 4,3 a 7,7 s |
| Qual é o fruto verdadeiro do cajueiro? | "O fruto verdadeiro do cajueiro é a castanha.", com a ficha `caju.md` como fonte | 6,8 s |
| Qual é a capital da França? | "Não encontrei essa informação na base." | Imediato, sem acionar o modelo |
| Qual os nutrientes que a maçã tem? | "Não encontrei essa informação na base.": a maçã não está na base | Imediato, sem acionar o modelo |

## Base de conhecimento (RAG)

A base são sete fichas em `api/base/` (melancia, morango, maracujá, caju, banana, uva e abacaxi), escritas para este trabalho. O caminho de uma pergunta:

1. As fichas são divididas em trechos de até 500 caracteres (RecursiveCharacterTextSplitter, do LangChain) e cada trecho vira um vetor com o `multilingual-e5-small`. Os vetores ficam em um banco SQLite e só são recalculados quando o conteúdo da base muda.
2. A pergunta vira um vetor e é comparada com todos os trechos (semelhança de cosseno).
3. Se o melhor trecho fica abaixo de 0,84, a API recusa a pergunta sem acionar o modelo de resposta.
4. A pergunta também precisa citar uma das frutas da base, ou ter todos os seus termos presentes nos trechos encontrados. Caso contrário, é recusada.
5. Passando pelos dois filtros, o `Qwen2.5-0.5B-Instruct` responde usando só os trechos a até 0,03 de semelhança do melhor. A tela mostra a resposta e os trechos usados, para conferência.

Medição com os modelos reais, 20 perguntas da base e 8 de fora. O corte de 0,84 foi tirado das 14 primeiras perguntas (calibração) e conferido nas outras 14 (validação).

| Medida | Calibração | Validação |
| --- | --- | --- |
| Busca: ficha certa em primeiro lugar | 10 de 10 | 10 de 10 |
| Recusa de perguntas de fora da base | 4 de 4 | 4 de 4 |
| Resposta correta (conferência manual) | 7 de 10 | 8 de 10 |
| Tempo por resposta, uma pergunta por vez | 4 a 13 s | 4 a 13 s |

Configurações comparadas na resposta: três trechos sem filtro (7 de 10 na calibração e trechos de outras frutas misturados na resposta), filtro por margem de 0,03 (adotada), só o melhor trecho (mesmo resultado da adotada) e uma instrução mais rígida (5 e 6 de 10, rejeitada).

Limites conhecidos, todos do modelo de resposta, que é pequeno para rodar sem placa de vídeo: erra perguntas de sim ou não ("A bananeira é uma árvore?"), às vezes responde com um trecho vizinho em vez do pedido (origem da melancia) e em um caso entrou em repetição até o limite de 90 tokens. A folga do corte é estreita: a pergunta de fora mais parecida pontuou 0,834 e a da base menos parecida 0,855. Em uso real o limite apareceu: "Qual os nutrientes que o abacate tem?" pontuou 0,86 contra a ficha do abacaxi, e o modelo inventou uma resposta. O filtro de assunto (passo 4) foi criado por causa desse caso. Ele recusa perguntas sobre frutas vizinhas (abacate, maçã, limão, ameixa, conferidas no aplicativo) e mantém as 20 perguntas da base, conferidas por teste automático contra as fichas. Resta um caso sem proteção: a pergunta que cita uma fruta da base, mas pede algo que a ficha não traz. Por isso a tela sempre mostra as fontes.

Para repetir a medição:

```
docker compose build api
docker compose run --rm --no-deps api node avaliacao/rag.mjs
```

## Desempenho e otimização

Computador de teste: notebook com Intel Core i7-7500U (2 núcleos, 4 threads), 24 GB de memória, sem placa de vídeo, Windows com Docker Desktop (11,6 GB visíveis para o Docker).

| Etapa | Tempo medido |
| --- | --- |
| Legenda no navegador (Florence-2) | 11,3 a 17,1 s, conforme a imagem. 26,2 s quando precisa da segunda tentativa |
| Tradução | 0,2 a 0,6 s |
| Áudio de uma legenda (cerca de 3 s de fala) | 2,4 a 2,7 s. Repetido, vem do cache |
| Resposta da base de conhecimento | 4 a 13 s. Recusa: imediata |
| Carga do tradutor na partida | 2,4 a 40 s, conforme o disco |
| Carga da base (busca, índice e modelo de resposta) | 64 s |

Em uma das rodadas os tempos foram maiores (legenda 15,1 s, tradução 5,6 s e áudio 16,0 s). A causa não foi isolada.

| Serviço | Memória em uso, com todos os modelos carregados | Limite | Imagem (conteúdo) |
| --- | --- | --- | --- |
| `web` | 5 MB | sem limite | 33 MB |
| `api` | 3,3 GB | 6 GB | 449 MB |
| `tts` | 511 MB | 1 GB | 440 MB |

O que foi feito para caber em CPU:

- **Modelos quantizados.** Legenda e busca em 8 bits, resposta em 4 bits. A tradução ficou em 32 bits porque a versão de 8 bits errou uma palavra no teste e a diferença de tempo foi nula.
- **Legenda fora da thread da interface.** O modelo roda em um Web Worker: a tela não trava durante os 11 s de processamento. Os cabeçalhos COOP e COEP do nginx liberam o WebAssembly com mais de um núcleo.
- **Uma inferência por vez.** Tradução e resposta compartilham uma fila na API, e a voz limita a fila a 4 pedidos. Isso evita que dois modelos disputem os dois núcleos e estourem a memória.
- **Carga em sequência.** A API carrega o tradutor e só depois a base, para os picos de memória não se somarem.
- **Cache em três níveis.** Modelos em volume Docker e no cache do navegador, áudios já gerados em disco (até 200 arquivos, chave SHA-256 do texto) e vetores da base em SQLite, recalculados só quando as fichas mudam.
- **Recusa sem modelo.** Perguntas fora do assunto são barradas pela busca, que leva milissegundos, sem acionar o gerador.
- **Limites de entrada.** Imagem de até 8 MB, texto de até 500 caracteres e pergunta de até 300.
- **Imagens enxutas.** Bases `slim` e `alpine`, dependências só de produção e build da interface em dois estágios.

## Testes

| Onde | Quantidade | O que cobrem |
| --- | --- | --- |
| API | 23 | Rotas, validação de entrada, fila, tradutor, glossário, base de conhecimento e filtro de assunto, com modelos simulados |
| Interface | 12 | Validação de imagem, validação da legenda com segunda tentativa e chamadas à API com espera e repetição |
| Voz | 3 | Geração do WAV com cache, validação do texto e divisão em frases |

Os modelos reais são medidos à parte: `api/avaliacao/rag.mjs` (base de conhecimento) e os roteiros em `spike/` (legenda, tradução e voz).

## Segurança e privacidade

- A imagem não sai do navegador. Só o texto da legenda e as perguntas vão para a API local.
- A única porta publicada (8080) escuta apenas em 127.0.0.1.
- O serviço de voz não tem porta publicada nem acesso à internet.
- API e voz rodam como usuários sem privilégios dentro dos containers.
- Os arquivos do modelo de voz são conferidos por SHA-256 no build.
- A telemetria do ONNX Runtime está desligada.
- As rotas não devolvem mensagens internas de erro.
- O repositório não contém chaves, senhas nem dados de terceiros.

## Limitações

- A legenda leva de 11 a 17 s por imagem neste computador. Em fotos de estúdio não reconheceu duas de oito frutas. Em quatro fotos reais, nomeou a fruta em uma e descreveu as outras de forma genérica.
- O glossário da tradução cobre os casos encontrados nos testes, não o idioma inteiro.
- O modelo de resposta acertou 15 de 20 perguntas. As fontes ficam visíveis para o usuário conferir.
- Na primeira execução é preciso internet para baixar os modelos.

## Licenças de terceiros

Florence-2: MIT. opus-mt-en-ROMANCE: Apache 2.0. multilingual-e5-small: MIT. Qwen2.5-0.5B-Instruct: Apache 2.0. Kokoro-82M: Apache 2.0. kokoro-onnx: MIT. A conversão de texto em fonemas do Kokoro usa espeak-ng, que é GPL-3.0. As licenças foram conferidas nas páginas dos modelos originais no Hugging Face.

## Uso de IA no desenvolvimento

O projeto foi desenvolvido com apoio de um assistente de IA (Claude, da Anthropic), que escreveu a maior parte do código e da documentação e aparece como autor no histórico de alterações. O autor definiu os requisitos e as decisões, executou todos os testes e medições no próprio computador, validou cada etapa no navegador e apontou os defeitos corrigidos ao longo do trabalho, como a melancia não reconhecida, as "bananas sentadas" e a resposta inventada sobre o abacate.

## Estrutura do repositório

```
web/        interface React e configuração do nginx
api/        API Node.js, base de conhecimento (base/) e avaliação (avaliacao/)
tts/        serviço de voz em Python/Flask
spike/      roteiros de teste e comparação de modelos
docs/       medições e evidências
compose.yaml
```
