# Etapa 1: Dependências de Produção
FROM node:24-alpine AS base

WORKDIR /usr/src/app

COPY package*.json ./
RUN npm ci --omit=dev

# Etapa 2: Imagem final para produção
FROM node:24-alpine AS runner

WORKDIR /usr/src/app

ENV NODE_ENV=production
ENV PORT=3000

RUN mkdir -p /usr/src/app && chown -R node:node /usr/src/app

COPY --chown=node:node --from=base /usr/src/app/node_modules ./node_modules
COPY --chown=node:node package*.json ./
COPY --chown=node:node index.js ./
COPY --chown=node:node public ./public
COPY --chown=node:node src ./src

USER node

EXPOSE 3000

CMD ["node", "index.js"]