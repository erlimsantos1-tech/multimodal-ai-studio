"""Serviço de voz: recebe texto em português ou espanhol e devolve um arquivo WAV (Kokoro-82M)."""
import hashlib
import os
import re
import threading
import time
from pathlib import Path

import numpy as np
import soundfile as sf
from flask import Flask, jsonify, request, send_file

LIMITE_CARACTERES = 500
VOZES = {"pt": ("pf_dora", "pt-br"), "es": ("ef_dora", "es")}  # idioma: (voz do Kokoro, pronúncia)
MAXIMO_NA_FILA = 4
MAXIMO_NO_CACHE = 200
PAUSA_SEGUNDOS = 0.2


def dividir_frases(texto):
    return [f.strip() for f in re.split(r"(?<=[.!?;])\s+", texto) if f.strip()]


def criar_app(sintetizar, pasta_cache):
    """`sintetizar(frase, idioma)` devolve (amostras, taxa). É injetado para testar sem o modelo."""
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 10 * 1024
    cache = Path(pasta_cache).resolve()
    cache.mkdir(parents=True, exist_ok=True)
    trava = threading.Lock()  # uma síntese por vez, para não disputar CPU e memória
    fila = threading.BoundedSemaphore(MAXIMO_NA_FILA)

    def gravar(texto, idioma, destino):
        partes, taxa = [], None
        for frase in dividir_frases(texto):
            amostras, taxa = sintetizar(frase, idioma)
            if partes:
                partes.append(np.zeros(int(taxa * PAUSA_SEGUNDOS), dtype=amostras.dtype))
            partes.append(amostras)
        provisorio = destino.with_suffix(".tmp")
        sf.write(provisorio, np.concatenate(partes), taxa, format="WAV")
        os.replace(provisorio, destino)
        antigos = sorted(cache.glob("*.wav"), key=lambda p: p.stat().st_mtime)[:-MAXIMO_NO_CACHE]
        for arquivo in antigos:
            arquivo.unlink(missing_ok=True)

    @app.get("/saude")
    def saude():
        return jsonify(voz="pronta")

    @app.post("/tts")
    def tts():
        corpo = request.get_json(silent=True)
        texto = corpo.get("texto") if isinstance(corpo, dict) else None
        texto = texto.strip() if isinstance(texto, str) else ""
        if not texto:
            return jsonify(erro="Informe o texto a narrar."), 400
        if len(texto) > LIMITE_CARACTERES:
            return jsonify(erro=f"O texto passa de {LIMITE_CARACTERES} caracteres."), 413
        idioma = corpo.get("idioma", "pt")
        if not isinstance(idioma, str) or idioma not in VOZES:
            return jsonify(erro="Idioma não atendido."), 400

        inicio = time.perf_counter()
        nome = hashlib.sha256(f"{VOZES[idioma][0]}|{texto}".encode()).hexdigest()
        destino = cache / f"{nome}.wav"
        do_cache = destino.exists()
        if not do_cache:
            if not fila.acquire(blocking=False):
                return jsonify(erro="Muitos pedidos de voz na fila."), 503
            try:
                with trava:
                    if not destino.exists():
                        gravar(texto, idioma, destino)
            except Exception:
                app.logger.exception("falha na síntese")
                return jsonify(erro="Não consegui gerar o áudio."), 500
            finally:
                fila.release()

        resposta = send_file(destino, mimetype="audio/wav")
        resposta.headers["X-Tempo-Segundos"] = f"{time.perf_counter() - inicio:.2f}"
        resposta.headers["X-Cache"] = "sim" if do_cache else "nao"
        return resposta

    return app
