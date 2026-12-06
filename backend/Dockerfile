FROM node:22-slim

WORKDIR /usr/src/app
ENV NODE_ENV=production

# Installation reproductible à partir du package-lock.json
COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

# Les fichiers envoyés sont écrits ici : monter ce dossier depuis le serveur (voir ../startbenjamingibert.sh)
RUN mkdir -p uploads

# Pas de .env dans l'image (voir .dockerignore) : les secrets sont passés au lancement (--env-file)
ENV PORT=3000
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s \
  CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
