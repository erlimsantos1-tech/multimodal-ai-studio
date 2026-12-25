FROM python:3.11-slim
WORKDIR /app
RUN pip install --no-cache-dir kokoro-onnx==0.6.1 soundfile
COPY test.py .
CMD ["python", "-u", "test.py"]
