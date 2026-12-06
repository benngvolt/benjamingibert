const mongoose = require('mongoose');

// Un fichier rangé dans uploads/ : `url` est relative à l'API, `name` est le nom d'origine.
module.exports = new mongoose.Schema({
  url: { type: String, required: true },
  name: { type: String, default: '' },
  size: { type: Number, default: 0 },
}, { _id: false });
