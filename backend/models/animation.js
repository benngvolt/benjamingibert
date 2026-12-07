const mongoose = require('mongoose');
const fileSchema = require('./file');

// Les identifiants sont ceux de frontend/src/pages/Midigen/models.js
const MODELS = ['notes', 'iris', 'snow', 'flute', 'pebbles', 'bunch', 'constellation', 'gemstones'];
const FORMATS = ['portrait', 'carre', 'paysage'];

// Tout ce qu'il faut pour rouvrir un visuel dans Midigen et le retrouver à l'identique.
const animationSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  model: { type: String, required: true, enum: MODELS },
  format: { type: String, enum: FORMATS, default: 'portrait' },

  // Réglages propres au modèle : forme libre, pour qu'un nouveau réglage ne demande rien à l'API.
  settings: { type: mongoose.Schema.Types.Mixed, default: {} },

  // Réglages communs à tous les modèles
  playback: {
    palette: { type: String, default: 'aube' },
    headPosition: { type: Number, default: 0.45 },
    offset: { type: Number, default: 0 },       // décalage de l'audio, en secondes
    realBpm: { type: Number, default: null },   // null : tempo du MIDI
    volume: { type: Number, default: 0.7 },
    synthEnabled: { type: Boolean, default: true },
  },
  // Une entrée par piste, dans l'ordre. visible null : choix par défaut du modèle.
  tracks: [new mongoose.Schema({
    visible: { type: Boolean, default: null },
    color: String,
  }, { _id: false })],
  duration: { type: Number, default: 0, min: 0 },

  midi: [fileSchema],
  shapes: [fileSchema],                          // formes SVG importées (modèle Flow)
  audio: { type: fileSchema, default: null },
  thumbnail: { type: fileSchema, default: null },
  video: { type: fileSchema, default: null },    // vidéo exportée
  background: { type: fileSchema, default: null }, // photo ou vidéo de fond (Constellation)
}, { timestamps: true, minimize: false });

module.exports = mongoose.model('Animation', animationSchema);
module.exports.FORMATS = FORMATS;
