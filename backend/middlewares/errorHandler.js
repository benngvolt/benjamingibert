const multer = require('multer');
const { discardReceived } = require('../utils/files');

function notFoundHandler(req, res) {
  res.status(404).json({ error: 'Route introuvable' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  discardReceived(req.files).catch(() => {});
  if (res.headersSent) return;

  if (error.name === 'CastError' && error.path === '_id') return res.status(404).json({ error: 'Élément introuvable.' });
  if (error instanceof multer.MulterError || error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ error: error.message });
  }
  if (error.code === 'ENOSPC') {
    console.error(error);
    return res.status(507).json({ error: 'Plus de place sur le disque du serveur.' });
  }
  if (error.status && error.status < 500) return res.status(error.status).json({ error: error.message });

  console.error(error);
  res.status(500).json({ error: 'Une erreur interne est survenue.' });
}

module.exports = { notFoundHandler, errorHandler };
