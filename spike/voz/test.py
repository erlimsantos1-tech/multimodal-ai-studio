import hashlib, json, os, resource, time, urllib.request
import soundfile as sf
from kokoro_onnx import Kokoro

BASE = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/"
ARQUIVOS = {
    "kokoro-v1.0.onnx": "beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a",
    "voices-v1.0.bin": "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d",
}
PASTA = "/models/kokoro"
os.makedirs(PASTA, exist_ok=True)


def baixar(nome, esperado):
    caminho = f"{PASTA}/{nome}"
    if not os.path.exists(caminho):
        print("baixando", nome)
        urllib.request.urlretrieve(BASE + nome, caminho + ".tmp")
        os.replace(caminho + ".tmp", caminho)
    h = hashlib.sha256()
    with open(caminho, "rb") as f:
        for bloco in iter(lambda: f.read(1 << 20), b""):
            h.update(bloco)
    if h.hexdigest() != esperado:
        os.remove(caminho)
        raise SystemExit(f"arquivo {nome} diferente do esperado, apagado")
    return caminho


modelo, vozes = (baixar(n, h) for n, h in ARQUIVOS.items())
saida = open("/out/voz.jsonl", "w")


def registrar(**dados):
    dados["pico_mb"] = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024
    saida.write(json.dumps(dados, ensure_ascii=False) + "\n")
    saida.flush()
    print(dados)


t = time.time()
kokoro = Kokoro(modelo, vozes)
registrar(teste="carga", carga_s=round(time.time() - t, 1))
for nome, texto in {
    "curta": "Dois gatos no sofá.",
    "media": "Um gato deitado no sofá, ao lado de outro gato, descansando à tarde.",
    "longa": "A fotossíntese é o processo pelo qual as plantas usam a luz do sol para produzir alimento, liberando oxigênio.",
}.items():
    t = time.time()
    audio, taxa = kokoro.create(texto, voice="pf_dora", speed=1.0, lang="pt-br")
    registrar(teste=nome, inferencia_s=round(time.time() - t, 1), audio_s=round(len(audio) / taxa, 1))
    sf.write(f"/out/kokoro_{nome}.wav", audio, taxa)
