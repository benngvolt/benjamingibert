#!/bin/bash
# Build et lancement du site benjamingibert.com et de l'API Midigen.
#
#   ./startbenjamingibert.sh          les deux
#   ./startbenjamingibert.sh front    le site seul
#   ./startbenjamingibert.sh back     l'API seule
set -euo pipefail

# Toujours travailler depuis le dossier du script, quel que soit l'endroit d'où on le lance
cd "$(dirname "$0")"

# Site : mêmes noms et même port qu'avant (le nginx du serveur y est branché)
FRONT_NAME=nightingales-container
FRONT_IMAGE=nightingales
FRONT_PORT=3001

# API : le même port que dans backend/vhost.conf
BACK_NAME=midigen_backend
BACK_IMAGE=midigen_backend
BACK_PORT=3009

front=true
back=true
case "${1:-}" in
  "") ;;
  front) back=false ;;
  back) front=false ;;
  *) echo "Utilisation : $0 [front|back]"; exit 1 ;;
esac

if ! docker info >/dev/null 2>&1; then
  echo "❌ Docker ne répond pas : lance Docker puis réessaie."
  exit 1
fi

if $back; then
  for name in SECRET_MONGODBKEY SECRET_TOKEN; do
    if ! grep -q "^$name=." ./backend/env/.env 2>/dev/null; then
      echo "❌ $name manque dans backend/env/.env (modèle : backend/env.example)."
      exit 1
    fi
  done
fi

# Les deux builds passent avant de toucher aux conteneurs : si l'un échoue, tout reste en ligne.
if $back; then
  echo "🔧 Build de l'API..."
  docker build -t "$BACK_IMAGE" ./backend
fi
if $front; then
  echo "🎼 Build du site..."
  docker build -t "$FRONT_IMAGE" ./frontend
fi

if $back; then
  # Les fichiers sont gardés hors du conteneur : ils survivent aux reconstructions.
  mkdir -p ./uploads

  echo "🚀 Lancement de l'API (port $BACK_PORT)..."
  docker rm -f "$BACK_NAME" >/dev/null 2>&1 || true
  # Publiée sur 127.0.0.1 seulement : on y accède par le vhost du serveur.
  # PORT=3000 à l'intérieur du conteneur, quelle que soit la valeur de PORT dans env/.env (réglage local).
  docker run -d --init \
    -p "127.0.0.1:$BACK_PORT:3000" \
    --env-file ./backend/env/.env \
    -e PORT=3000 \
    -v "$(pwd)/uploads:/usr/src/app/uploads" \
    --restart unless-stopped \
    --name "$BACK_NAME" \
    "$BACK_IMAGE" >/dev/null
fi

if $front; then
  echo "🚀 Lancement du site (port $FRONT_PORT)..."
  docker rm -f "$FRONT_NAME" >/dev/null 2>&1 || true
  docker run -d -p "$FRONT_PORT:80" --restart unless-stopped --name "$FRONT_NAME" "$FRONT_IMAGE" >/dev/null
  echo "✅ Site : http://localhost:$FRONT_PORT"
fi

if $back; then
  # On attend que l'API réponde et joigne la base.
  database=""
  for _ in $(seq 1 20); do
    database=$(docker exec "$BACK_NAME" node -e "fetch('http://127.0.0.1:3000/api/health').then((r) => r.json()).then((j) => console.log(j.database))" 2>/dev/null || true)
    [ "$database" = "true" ] && break
    sleep 1
  done
  if [ "$database" = "true" ]; then
    echo "✅ API : http://127.0.0.1:$BACK_PORT (base MongoDB jointe)"
  else
    echo "⚠️  L'API ne joint pas MongoDB. Voir : docker logs $BACK_NAME"
    exit 1
  fi
fi
