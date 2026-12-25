import os

from kokoro_onnx import Kokoro
from waitress import serve

from app import VOZ, criar_app

PASTA = os.environ.get("MODELOS_DIR", "/models")

kokoro = Kokoro(f"{PASTA}/kokoro-v1.0.onnx", f"{PASTA}/voices-v1.0.bin")


def sintetizar(frase):
    return kokoro.create(frase, voice=VOZ, speed=1.0, lang="pt-br")


app = criar_app(sintetizar, os.environ.get("AUDIO_DIR", "/audios"))
print("Voz pronta na porta 5000", flush=True)
serve(app, host="0.0.0.0", port=5000, threads=8)
