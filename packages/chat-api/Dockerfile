FROM node:24.11-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY sql ./sql
COPY src ./src
USER node
# OpenTelemetry auto-instrumentation: HTTP, Fastify, pg and undici traces and metrics, and the logs, loaded before the
# application; configured by the OTEL_* variables of compose.yml.
CMD ["node", "--import", "@opentelemetry/auto-instrumentations-node/register", "src/main.ts"]
