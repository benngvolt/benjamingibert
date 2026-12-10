const mongoose = require('mongoose');

// Les paroles d'un morceau de l'album Salar. Un morceau sans paroles garde sa fiche avec un texte vide.
const lyricSchema = new mongoose.Schema({
  order: { type: Number, default: 0 },                         // place dans l'album (1, 2, 3…)
  title: { type: String, required: true, trim: true, maxlength: 200 },
  text: { type: String, default: '', maxlength: 20000 },       // retours à la ligne et retraits conservés
  comments: { type: String, default: '', maxlength: 20000 },   // notes, affichées sous les paroles
}, { timestamps: true });

module.exports = mongoose.model('Lyric', lyricSchema);
