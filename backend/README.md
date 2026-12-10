# API Midigen

Enregistre les animations fabriquées dans Midigen (réglages, MIDI, audio, vidéo) et les montages qui les assemblent.

Même organisation que les autres backends : Express, Mongoose (MongoDB Atlas), jeton JWT, multer. Les fichiers sont rangés sur le serveur, dans `uploads/`.

```
server.js            serveur http (port PORT, 3000 par défaut)
app.js               connexion MongoDB, sécurité, routes
env/.env             SECRET_MONGODBKEY, SECRET_TOKEN (non versionné, modèle : env.example)
config/storage.js    dossiers, taille maximale, extensions acceptées
models/              user, animation, assembly (montage)
controllers/         la logique de chaque route
routes/              les adresses /api/…
middlewares/         auth, multer-config, errorHandler
utils/files.js       rangement et effacement des fichiers
scripts/             createAdminUser.js
uploads/             animations/<id>/… et assemblies/<id>/…
```

## Démarrer en local

Remplir `env/.env`, puis :

```bash
npm install
```

```bash
npm run create-admin -- <identifiant>
```

```bash
npm run dev-start
```

## Sur le serveur

Depuis la racine du dépôt, avec `backend/env/.env` rempli (`back` : l'API seule, `front` : le site seul, rien : les deux) :

```bash
./startbenjamingibert.sh back
```

```bash
docker exec -it midigen_backend node scripts/createAdminUser.js <identifiant>
```

L'API écoute sur `127.0.0.1:3009`. L'Apache du serveur la publie sur `https://api111085.benjamingibert.com` avec [vhost.conf](vhost.conf) (enregistrement DNS `A` vers le serveur au préalable) :

```bash
sudo cp backend/vhost.conf /etc/apache2/sites-available/api111085.benjamingibert.com.conf
sudo a2ensite api111085.benjamingibert.com
sudo apachectl configtest && sudo systemctl reload apache2
sudo certbot --apache -d api111085.benjamingibert.com
```

Sur MongoDB Atlas, autoriser l'adresse IP du serveur (Network Access).

Les fichiers sont dans `uploads/` à la racine du dépôt : ce dossier n'est pas dans git, il est à sauvegarder à part.

## Routes

Tout demande `Authorization: Bearer <jeton>`, sauf la connexion, `/api/health` et les fichiers.

| Adresse | Rôle |
|---|---|
| `GET /api/health` | l'API répond ; `database` dit si MongoDB est joint |
| `POST /api/users` | connexion `{ username, password }` → `{ userId, token }` (48 h) |
| `GET /api/users/check` | le jeton est-il encore valide |
| `GET /api/animations` · `GET /api/animations/:id` | liste (la plus récente d'abord), une animation |
| `POST /api/animations` · `PUT /api/animations/:id` · `DELETE /api/animations/:id` | créer, modifier, supprimer |
| `GET /api/assemblies` · `GET /api/assemblies/:id` | liste ; un montage avec ses animations complètes |
| `POST /api/assemblies` · `PUT /api/assemblies/:id` · `DELETE /api/assemblies/:id` | créer, modifier, supprimer |
| `POST /api/lyrics/access` | code d'accès `{ code }` → `{ token }` (30 jours), 10 essais ratés par 15 min |
| `GET /api/lyrics` | les paroles de l'album, dans l'ordre : jeton d'accès par code **ou** de connexion |
| `POST /api/lyrics` · `PUT /api/lyrics/:id` · `DELETE /api/lyrics/:id` | créer, modifier, supprimer : connexion seulement |
| `/uploads/…` | les fichiers (noms aléatoires : seul qui connaît l'adresse peut les lire) |

Supprimer une animation utilisée dans un montage est refusé (409).

## Paroles de l'album (page /34L4R)

Le code d'accès est enregistré haché dans la base, jamais dans le dépôt. Les paroles ne sont lisibles qu'avec ce code, et modifiables qu'avec le compte administrateur.

```bash
npm run set-salar-code    # demande le code au clavier (majuscules sans importance)
npm run seed-lyrics       # une seule fois : crée les 10 morceaux depuis scripts/seed/salar-lyrics.json (hors git)
```

Comme `create-admin`, ces commandes visent la base de `env/.env`. Les relancer ne duplique rien : `set-salar-code` remplace le code, `seed-lyrics` refuse s'il y a déjà des morceaux.

## Envoyer des fichiers

Requête `multipart/form-data` : le champ `data` porte le contenu en JSON, les fichiers vont dans leurs champs.

| Champ | Animation | Montage | Extensions |
|---|---|---|---|
| `midi` (1 à 16) | obligatoire à la création | | mid, midi |
| `shapes` (32 au plus) | oui | | svg |
| `audio` | oui | oui | wav, mp3, m4a, aac, ogg, flac, aif, aiff |
| `thumbnail` | oui | oui | jpg, jpeg, png, webp |
| `video` | oui | oui | mp4, webm, mov |
| `background` | oui | | jpg, jpeg, png, webp, mp4 |

À la modification : un champ envoyé remplace son contenu, `"remove": ["audio"]` dans `data` le vide, les autres ne bougent pas. 500 Mo par fichier au plus (`MAX_UPLOAD_MB`).

```js
const body = new FormData();
body.append('data', JSON.stringify({ title: 'Essai', model: 'bunch', format: 'carre', settings }));
body.append('midi', midiFile);
body.append('audio', audioFile);
await fetch(`${API_URL}/api/animations`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body });
```

## Données

**Animation** — `title`, `model` (notes, iris, snow, flute, pebbles, bunch, constellation, gemstones), `format` (portrait, carre, paysage), `settings` (réglages du modèle, forme libre), `playback` (palette, headPosition, offset, realBpm, volume, synthEnabled), `tracks` (`{ visible, color }` par piste), `duration`, et les fichiers.

**Montage** — `title`, `format`, `clips` et les fichiers. Un clip : `animation`, sa place (`x`, `y`, `size`, `format`, `layer`), son apparence (`blend`, `opacity`), son moment (`start`, `end`, `fadeIn`, `fadeOut`) et son `volume`. `trimStart` et `duration` sont réservés.

Le site n'envoie plus la photo ou la vidéo de fond (`background`) : seuls d'anciens visuels en ont une.
