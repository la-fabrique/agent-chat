FROM node:24.11-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY cucumber.mjs ./
COPY steps ./steps
RUN mkdir reports && chown node reports
USER node
ENTRYPOINT ["npx", "cucumber-js"]
