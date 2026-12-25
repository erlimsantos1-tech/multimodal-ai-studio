# syntax=docker/dockerfile:1
FROM python:3.12-slim
WORKDIR /app
# Modelo e vozes entram na imagem, com conferência do conteúdo.
ADD --chmod=644 --checksum=sha256:beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx /models/kokoro-v1.0.onnx
ADD --chmod=644 --checksum=sha256:bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin /models/voices-v1.0.bin
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py servidor.py test_app.py ./
RUN useradd --system voz && mkdir /audios && chown voz /audios && python -m unittest -q
ENV MODELOS_DIR=/models AUDIO_DIR=/audios PYTHONUNBUFFERED=1
USER voz
EXPOSE 5000
CMD ["python", "servidor.py"]
