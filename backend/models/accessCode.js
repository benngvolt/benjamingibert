const mongoose = require('mongoose');

// Un code d'accès (haché) qui ouvre une partie privée du site, ex. « salar » pour les paroles de l'album.
// Il se définit avec scripts/setSalarCode.js : il n'est ni dans le dépôt ni dans env/.env.
const accessCodeSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  hash: { type: String, required: true },
}, { timestamps: true });

module.exports = mongoose.model('AccessCode', accessCodeSchema);
