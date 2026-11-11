# Etapa 1: Build & Dependências de Produção
FROM node:24-alpine AS base

WORKDIR /usr/src/app

# Instalação de dependências
COPY package*.json ./
RUN npm ci --only=production

# Etapa 2: Imagem final segura e enxuta para produção
FROM node:24-alpine AS runner

WORKDIR /usr/src/app

# Define ambiente de produção
ENV NODE_ENV=production
ENV PORT=3000

# Usuário não-root para segurança reforçada
USER node

# Copia dependências e código-fonte
COPY --chown=node:node --from=base /usr/src/app/node_modules ./node_modules
COPY --chown=node:node package*.json ./
COPY --chown=node:node index.js ./
COPY --chown=node:node src ./src

EXPOSE 3000

# Execução da aplicação
CMD ["node", "index.js"]

