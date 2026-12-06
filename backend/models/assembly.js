const mongoose = require('mongoose');
const fileSchema = require('./file');
const { FORMATS } = require('./animation');

// Une animation posée sur la ligne de temps. Mêmes couches ou non, bout à bout ou superposées : `start` et `layer`.
const clipSchema = new mongoose.Schema({
  animation: { type: mongoose.Schema.Types.ObjectId, ref: 'Animation', required: true },
  start: { type: Number, default: 0, min: 0 },       // position dans le montage, en secondes
  trimStart: { type: Number, default: 0, min: 0 },   // début pris dans l'animation
  duration: { type: Number, default: null, min: 0 }, // null : jusqu'à la fin de l'animation
  layer: { type: Number, default: 0 },               // la plus haute est devant
  opacity: { type: Number, default: 1, min: 0, max: 1 },
  volume: { type: Number, default: 1, min: 0, max: 1 },
  fadeIn: { type: Number, default: 0, min: 0 },
  fadeOut: { type: Number, default: 0, min: 0 },
});

const assemblySchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  format: { type: String, enum: FORMATS, default: 'portrait' },
  clips: [clipSchema],
  audio: { type: fileSchema, default: null },      // bande-son propre au montage
  thumbnail: { type: fileSchema, default: null },
  video: { type: fileSchema, default: null },      // montage exporté
}, { timestamps: true });

module.exports = mongoose.model('Assembly', assemblySchema);
