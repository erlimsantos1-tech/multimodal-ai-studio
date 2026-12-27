# Multimodal AI Studio

Projeto da disciplina IA Generativa Avançada (UniFECAF).

Objetivo: enviar uma imagem, receber a legenda, traduzir para português, ouvir o áudio e consultar uma base de conhecimento, com modelos públicos rodando localmente, sem placa de vídeo.

## Situação

| Etapa | Entrega | Situação |
| --- | --- | --- |
| E1 | Teste dos modelos e medição de tempo e memória | concluída |
| E2 | Interface React com legenda no navegador | concluída |
| E3 | Tradução no backend Node.js | concluída |
| E4 | Voz no serviço Python/Flask | concluída |
| E5 | Base de conhecimento com busca semântica e resposta gerada (RAG) | em validação no navegador |
| E6 a E9 | Medição de desempenho, documentação e vídeo | a fazer |

## Modelos escolhidos

| Função | Modelo | Fonte |
| --- | --- | --- |
| Legenda | onnx-community/Florence-2-base-ft (q8, MIT) | Hugging Face |
| Tradução | Xenova/opus-mt-en-ROMANCE (fp32, pt-BR) | Hugging Face |
| Busca | Xenova/multilingual-e5-small | Hugging Face |
| Resposta | onnx-community/Qwen2.5-0.5B-Instruct | Hugging Face |
| Voz | Kokoro-82M, voz pf_dora | Hugging Face / kokoro-onnx |

Rejeitados nos testes: `suno/bark-small` (cerca de 242 s para 10 s de áudio e qualidade reprovada na escuta) e `Qwen2.5-1.5B-Instruct` (mais lento e com erro factual).

Escolha do tradutor (E3), em 10 legendas de teste:

| Modelo | Erros de sentido (10 legendas de teste) | Tempo por frase |
| --- | --- | --- |
| Xenova/m2m100_418M (q8) | 7 | 1,3 a 2,1 s |
| Xenova/opus-mt-en-ROMANCE (q8) | 1 | 0,3 a 0,4 s |
| Xenova/opus-mt-en-ROMANCE (fp32), adotado | 0 | 0,2 a 0,4 s |

Antes de traduzir, a API remove "sitting", "laying" e "lying" quando não há pessoa ou animal na frase, para evitar "bananas sentadas". A legenda em inglês exibida não muda.

Dois ajustes medidos com o modelo em execução: "watermelon" não está no vocabulário do opus-mt (é quebrada em `water`+`melo`+`n` e saía como "um pouco de água"), então a palavra é trocada por "melancia" antes da tradução; e o artigo de "morango" e "maracujá" é corrigido depois ("uma morango" para "um morango"). É um glossário pontual: outras palavras fora do vocabulário podem falhar do mesmo modo.

Limitação conhecida: desvios pequenos de português, como "um grupo de pessoas sentados".

Escolha do modelo de legenda, em 8 fotos de frutas (assunto principal correto, tempo no Node, CPU):

| Modelo | Acertos | Tempo por foto |
| --- | --- | --- |
| Xenova/vit-gpt2-image-captioning (q8) | 2 de 8 | 0,9 a 1,6 s |
| Florence-2-base-ft (q8) | 6 de 8 | 5,5 a 7,6 s (Node), 11,3 s no navegador (1 medição) |

Falhas do Florence-2: não identificou caju nem maracujá.

Medições brutas: `docs/evidencias/e1/`.

## Base de conhecimento (RAG)

A base são sete fichas em `api/base/` (melancia, morango, maracujá, caju, banana, uva e abacaxi), escritas para este trabalho. O caminho de uma pergunta:

1. As fichas são divididas em trechos de até 500 caracteres (RecursiveCharacterTextSplitter, do LangChain) e cada trecho vira um vetor com o `multilingual-e5-small`. Os vetores ficam em um banco SQLite e só são recalculados quando o conteúdo da base muda.
2. A pergunta vira um vetor e é comparada com todos os trechos (semelhança de cosseno).
3. Se o melhor trecho fica abaixo de 0,84, a API recusa a pergunta sem acionar o modelo de resposta.
4. Caso contrário, o `Qwen2.5-0.5B-Instruct` responde usando só os trechos a até 0,03 de semelhança do melhor. A tela mostra a resposta e os trechos usados, para conferência.

Medição com os modelos reais em um notebook sem placa de vídeo (i7-7500U, 2 núcleos), 20 perguntas da base e 8 de fora. O corte de 0,84 foi tirado das 14 primeiras perguntas (calibração) e conferido nas outras 14 (validação).

| Medida | Calibração | Validação |
| --- | --- | --- |
| Busca: ficha certa em primeiro lugar | 10 de 10 | 10 de 10 |
| Recusa de perguntas de fora da base | 4 de 4 | 4 de 4 |
| Resposta correta (conferência manual) | 7 de 10 | 8 de 10 |
| Tempo por resposta, uma pergunta por vez | 4 a 13 s | 4 a 13 s |

Configurações comparadas na resposta: três trechos sem filtro (7 de 10 na calibração e trechos de outras frutas misturados na resposta), filtro por margem de 0,03 (adotada), só o melhor trecho (mesmo resultado da adotada) e uma instrução mais rígida (5 e 6 de 10, rejeitada). Pico de memória da avaliação: 2,7 GB.

Limites conhecidos, todos do modelo de resposta, que é pequeno para rodar sem placa de vídeo: erra perguntas de sim ou não ("A bananeira é uma árvore?"), às vezes responde com um trecho vizinho em vez do pedido (origem da melancia) e em um caso entrou em repetição até o limite de 90 tokens, o que também alonga o tempo. A folga do corte é estreita: a pergunta de fora mais parecida pontuou 0,834 e a da base menos parecida 0,855, então uma pergunta de fora muito próxima do tema pode passar. Por isso a tela sempre mostra as fontes.

Para repetir a medição:

```
docker compose build api
docker compose run --rm --no-deps api node avaliacao/rag.mjs
```

## Como executar

Requisito: Docker Desktop.

```
docker compose up --build
```

Abra http://localhost:8080 e escolha uma imagem JPG, PNG ou WebP de até 8 MB. Na primeira vez o navegador baixa o modelo de legenda do Hugging Face e depois o reutiliza do cache. O serviço `api` baixa os modelos de tradução, busca e resposta na primeira execução e os guarda em um volume. Abaixo da imagem há a caixa de perguntas à base de conhecimento.

## API

`POST /api/traduzir` com `{"texto": "a cat"}` devolve `{"traducao": "...", "segundos": 0.0}`. Limite de 500 caracteres.
`GET /api/saude` responde 200 quando o tradutor está pronto e informa se a base de conhecimento já carregou.
`POST /api/perguntar` com `{"pergunta": "..."}` devolve `{"resposta", "encontrada", "fontes", "segundos"}`. Limite de 300 caracteres. Tradução e resposta entram na mesma fila, uma inferência por vez.
`POST /api/audio` com `{"texto": "um gato"}` devolve um arquivo WAV. O Node repassa o pedido ao serviço Flask (`POST /tts`), que não tem porta publicada.

## Voz

O serviço `tts` usa Kokoro-82M (voz `pf_dora`, português do Brasil). Ele divide o texto em frases, gera uma síntese por vez, limita a fila a 4 pedidos e guarda até 200 áudios em cache. O modelo entra na imagem, com conferência por SHA-256. O serviço roda em uma rede sem saída para a internet e com a telemetria do ONNX Runtime desligada (`ORT_DISABLE_TELEMETRY=1`).

Licenças: Kokoro-82M é Apache 2.0, kokoro-onnx é MIT e a conversão de texto em fonemas usa espeak-ng (GPL-3.0).
