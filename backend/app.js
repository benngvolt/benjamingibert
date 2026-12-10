const express = require('express');
const mongoose = require('mongoose');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const { UPLOADS_DIR } = require('./config/storage');
const usersRoutes = require('./routes/users');
const animationsRoutes = require('./routes/animations');
const assembliesRoutes = require('./routes/assemblies');
const lyricsRoutes = require('./routes/lyrics');
const { notFoundHandler, errorHandler } = require('./middlewares/errorHandler');

const app = express();

/*-----------------------------------------------------------
CONNEXION À MONGODB
-----------------------------------------------------------*/

const { SECRET_MONGODBKEY, SECRET_TOKEN } = process.env;

if (!SECRET_TOKEN) console.warn('SECRET_TOKEN est vide (env/.env) : la connexion à l’API est impossible.');

if (!SECRET_MONGODBKEY) {
  console.warn('SECRET_MONGODBKEY est vide (env/.env) : pas de connexion à MongoDB.');
} else {
  mongoose.connect(SECRET_MONGODBKEY)
    .then(() => console.log('Connexion à MongoDB réussie !'))
    .catch((error) => console.error('Connexion à MongoDB échouée :', error.message));
}

/*-----------------------------------------------------------
MIDDLEWARES
-----------------------------------------------------------*/

// Derrière l’Apache du serveur : req.ip est l'adresse du visiteur (nécessaire au limiteur de connexion).
app.set('trust proxy', 1);

// « cross-origin » : le site (autre domaine que l'API) doit pouvoir lire les audios, vidéos et images.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// Pas de cookies : chaque requête protégée porte son jeton, l'origine peut rester ouverte.
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Origin', 'X-Requested-With', 'Content', 'Accept', 'Content-Type', 'Authorization'],
}));

app.use((req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex');
  next();
});

app.use(express.json({ limit: '2mb' }));

if (process.env.NODE_ENV !== 'production') {
  app.use((req, res, next) => {
    console.log('[API]', req.method, req.originalUrl);
    next();
  });
}

// Fichiers des animations et montages : noms aléatoires, impossibles à deviner (une balise <audio> ou <video>
// ne peut pas envoyer de jeton). Un SVG ouvert directement ne doit pouvoir exécuter aucun script.
app.use('/uploads', express.static(UPLOADS_DIR, {
  maxAge: '30d',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.svg')) res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  },
}));

/*-----------------------------------------------------------
ROUTES
-----------------------------------------------------------*/

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', database: mongoose.connection.readyState === 1 });
});

// Sans base, on le dit tout de suite au lieu de laisser la requête attendre.
app.use('/api', (req, res, next) => {
  if (mongoose.connection.readyState !== 1) return res.status(503).json({ error: 'Base de données indisponible.' });
  next();
});

// Limite le brute-force sur le login (seules les tentatives ratées comptent)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.method !== 'POST',
  message: { error: 'Trop de tentatives, réessayez plus tard.' },
});

// Même protection pour le code d'accès aux paroles.
const accessLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.method !== 'POST',
  message: { error: 'Trop de tentatives, réessayez plus tard.' },
});

app.use('/api/users', loginLimiter, usersRoutes);
app.use('/api/animations', animationsRoutes);
app.use('/api/assemblies', assembliesRoutes);
app.use('/api/lyrics/access', accessLimiter);
app.use('/api/lyrics', lyricsRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
