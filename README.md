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
| E5 a E9 | Base de conhecimento, containers, documentação e vídeo | a fazer |

## Modelos escolhidos

| Função | Modelo | Fonte |
| --- | --- | --- |
| Legenda | onnx-community/Florence-2-base-ft (q8, MIT) | Hugging Face |
| Tradução | Xenova/opus-mt-en-ROMANCE (fp32, pt-BR e espanhol) | Hugging Face |
| Busca | Xenova/multilingual-e5-small | Hugging Face |
| Resposta | onnx-community/Qwen2.5-0.5B-Instruct | Hugging Face |
| Voz | Kokoro-82M, vozes pf_dora (português) e ef_dora (espanhol) | Hugging Face / kokoro-onnx |

Rejeitados nos testes: `suno/bark-small` (cerca de 242 s para 10 s de áudio e qualidade reprovada na escuta) e `Qwen2.5-1.5B-Instruct` (mais lento e com erro factual).

Escolha do tradutor (E3), em 10 legendas de teste:

| Modelo | Erros de sentido | Tempo por frase |
| --- | --- | --- |
| Xenova/m2m100_418M (q8) | 7 | 1,3 a 2,1 s |
| Xenova/opus-mt-en-ROMANCE (q8) | 1 | 0,3 a 0,4 s |
| Xenova/opus-mt-en-ROMANCE (fp32), adotado | 0 | 0,2 a 0,4 s |

Antes de traduzir, a API remove "sitting", "laying" e "lying" quando não há pessoa ou animal na frase, para evitar "bananas sentadas". A legenda em inglês exibida não muda.

Limitação conhecida: desvios pequenos de português, como "um grupo de pessoas sentados".

Escolha do modelo de legenda, em 8 fotos de frutas (assunto principal correto, tempo no Node, CPU):

| Modelo | Acertos | Tempo por foto |
| --- | --- | --- |
| Xenova/vit-gpt2-image-captioning (q8) | 2 de 8 | 0,9 a 1,6 s |
| Florence-2-base-ft (q8), em validação no navegador | 6 de 8 | 5,5 a 7,6 s |

Falhas do Florence-2: não identificou caju nem maracujá.

Medições brutas: `docs/evidencias/e1/`.

## Como executar

Requisito: Docker Desktop.

```
docker compose up --build
```

Abra http://localhost:8080 e escolha uma imagem JPG, PNG ou WebP de até 8 MB. Na primeira vez o navegador baixa o modelo de legenda do Hugging Face e depois o reutiliza do cache. O serviço `api` baixa o modelo de tradução na primeira execução e o guarda em um volume.

A legenda aparece em uma caixa de texto e pode ser corrigida. Depois de editar, clique em **Traduzir novamente** para refazer a tradução e o áudio. O campo **Traduzir para** troca entre português e espanhol, também para o áudio.

## API

`POST /api/traduzir` com `{"texto": "a cat"}` devolve `{"traducao": "...", "segundos": 0.0}`. Limite de 500 caracteres. O campo opcional `idioma` aceita `pt` (padrão) ou `es`; outro valor devolve 400.
`GET /api/saude` responde 200 quando o tradutor está pronto.
`POST /api/audio` com `{"texto": "um gato"}` devolve um arquivo WAV e aceita o mesmo campo `idioma`. O Node repassa o pedido ao serviço Flask (`POST /tts`), que não tem porta publicada.

## Voz

O serviço `tts` usa Kokoro-82M (voz `pf_dora` em português do Brasil e `ef_dora` em espanhol, ainda sem avaliação de escuta). Ele divide o texto em frases, gera uma síntese por vez, limita a fila a 4 pedidos e guarda até 200 áudios em cache. O modelo entra na imagem, com conferência por SHA-256. O serviço roda em uma rede sem saída para a internet e com a telemetria do ONNX Runtime desligada (`ORT_DISABLE_TELEMETRY=1`).

Licenças: Kokoro-82M é Apache 2.0, kokoro-onnx é MIT e a conversão de texto em fonemas usa espeak-ng (GPL-3.0).
