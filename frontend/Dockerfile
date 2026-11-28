# Etapa de build: mesma versão maior do Node usada no CI
FROM node:24-alpine AS build

WORKDIR /app

# Dependências antes do código: esta camada só é refeita quando o lock muda
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# O Vite escreve a URL da API dentro do JavaScript gerado, então ela precisa existir
# no build, não na hora de rodar o container. Dentro da imagem não há .env na pasta-mãe
# (o envDir do vite.config), e o Vite usa esta variável de ambiente no lugar
ARG VITE_API_URL=http://localhost:8000
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# Etapa final: só os arquivos estáticos, servidos pelo nginx. As telas usam o hash da
# URL, então o servidor só precisa entregar o index.html e os assets
FROM nginx:1.28-alpine

COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
