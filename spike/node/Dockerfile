FROM node:24-bookworm-slim
WORKDIR /app
# Só CPU: não baixar os binários CUDA do ONNX Runtime.
ENV ONNXRUNTIME_NODE_INSTALL=skip
COPY package.json .
RUN npm install --omit=dev --no-audit --no-fund
COPY test.mjs .
CMD ["node", "test.mjs"]
