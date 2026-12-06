#!/bin/bash
# Build et lancement du conteneur de l'API Midigen (serveur ou local). Le frontend se déploie à part, comme avant.
set -euo pipefail

# Toujours travailler depuis le dossier du script, quel que soit l'endroit d'où on le lance
cd "$(dirname "$0")"

# Port sur le serveur : BACK_PORT=3010 ./startBackend.sh s'il est déjà pris
BACK_PORT="${BACK_PORT:-3009}"

if ! docker info >/dev/null 2>&1; then
  echo "❌ Docker ne répond pas : lance Docker puis réessaie."
  exit 1
fi

for name in SECRET_MONGODBKEY SECRET_TOKEN; do
  if ! grep -q "^$name=." ./backend/env/.env 2>/dev/null; then
    echo "❌ $name manque dans backend/env/.env (modèle : backend/env.example)."
    exit 1
  fi
done

# Le build passe avant la suppression : s'il échoue, l'ancienne API reste en ligne.
echo "🔧 Build du backend..."
docker build -t midigen_backend ./backend

echo "🧼 Suppression de l'ancien conteneur..."
docker rm -f midigen_backend >/dev/null 2>&1 || true

# Les fichiers sont gardés hors du conteneur : ils survivent aux reconstructions.
mkdir -p ./uploads

echo "🚀 Lancement (port $BACK_PORT)..."
# Publié sur 127.0.0.1 seulement : on y accède par le vhost du serveur.
# PORT=3000 à l'intérieur du conteneur, quelle que soit la valeur de PORT dans env/.env (réglage local).
docker run -d --init \
  -p "127.0.0.1:$BACK_PORT:3000" \
  --env-file ./backend/env/.env \
  -e PORT=3000 \
  -v "$(pwd)/uploads:/usr/src/app/uploads" \
  --restart unless-stopped \
  --name midigen_backend \
  midigen_backend >/dev/null

echo "✅ API : http://127.0.0.1:$BACK_PORT/api/health"
