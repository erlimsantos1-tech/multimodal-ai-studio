FROM node:24-bookworm-slim
WORKDIR /app
ENV ONNXRUNTIME_NODE_INSTALL=skip
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src
COPY base ./base
COPY avaliacao ./avaliacao
RUN npm test && mkdir -p /models && chown node:node /models
ENV MODELOS_DIR=/models NODE_ENV=production ORT_DISABLE_TELEMETRY=1
USER node
EXPOSE 3000
CMD ["node", "src/servidor.js"]
