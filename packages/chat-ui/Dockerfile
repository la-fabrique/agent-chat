FROM node:24.11-alpine AS build
WORKDIR /build/chat-ui
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY public ./public
COPY src ./src
RUN npx tsc --noEmit -p . && npx vite build

FROM nginx:1.31-alpine-slim
# Given at start: OIDC_AUTHORITY, and CHAT_API_URL or OIDC_CLIENT_ID to override. The filter keeps envsubst away from
# nginx's own variables ($host, $uri…).
ENV CHAT_API_URL=http://chat-api:8400 \
    OIDC_CLIENT_ID=chat-ui \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    NGINX_ENVSUBST_FILTER=^(CHAT_API_URL|OIDC_AUTHORITY|OIDC_CLIENT_ID|NGINX_LOCAL_RESOLVERS)$
COPY default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /build/chat-ui/dist /usr/share/nginx/html
