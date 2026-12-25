"""Mede o Bark em CPU com uma frase curta e uma média."""
import json
import os
import resource
import time

import numpy as np
from scipy.io import wavfile

OUT = "/out/tts.jsonl"
MODEL = "suno/bark-small"
VOICE = "v2/pt_speaker_6"
TEXTS = {
    "curta": "Dois gatos no sofá.",
    "media": "Um gato deitado no sofá, ao lado de outro gato, descansando à tarde.",
}


def record(data):
    data["pico_mb"] = round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024)
    with open(OUT, "a", encoding="utf-8") as file:
        file.write(json.dumps(data, ensure_ascii=False) + "\n")
    print(data)


open(OUT, "w").close()
try:
    import torch
    from transformers import AutoProcessor, BarkModel

    torch.set_num_threads(int(os.environ.get("TTS_THREADS", "2")))
    start = time.time()
    processor = AutoProcessor.from_pretrained(MODEL)
    model = BarkModel.from_pretrained(MODEL).eval()
    record({"teste": "carga", "modelo": MODEL, "ok": True, "carga_s": round(time.time() - start, 1)})

    rate = model.generation_config.sample_rate
    for name, text in TEXTS.items():
        start = time.time()
        inputs = processor(text, voice_preset=VOICE)
        with torch.inference_mode():
            audio = model.generate(**inputs).cpu().numpy().squeeze()
        elapsed = time.time() - start
        pcm = (np.clip(audio, -1, 1) * 32767).astype(np.int16)
        wavfile.write(f"/out/{name}.wav", rate, pcm)
        record({"teste": name, "ok": True, "inferencia_s": round(elapsed, 1), "audio_s": round(len(audio) / rate, 1)})
except Exception as error:  # grava a falha para diagnóstico
    record({"teste": "bark", "ok": False, "erro": str(error)[:600]})
