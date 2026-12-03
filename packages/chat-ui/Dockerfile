FROM node:24.11-alpine AS build
WORKDIR /build/chat-ui
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY public ./public
COPY src ./src
RUN npx tsc --noEmit -p . && npx vite build

FROM nginx:1.31-alpine-slim
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /build/chat-ui/dist /usr/share/nginx/html
