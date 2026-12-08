const mongoose = require('mongoose');
const fileSchema = require('./file');
const { FORMATS } = require('./animation');

// Une animation posée dans le cadre (x, y, size) et sur la ligne de temps (start, layer) : côte à côte, superposées
// ou bout à bout.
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
  x: { type: Number, default: 0.5 },                 // centre, de 0 à 1
  y: { type: Number, default: 0.5 },
  size: { type: Number, default: 1, min: 0.05, max: 4 }, // 1 : le visuel entier tient dans le cadre
  format: { type: String, enum: [...FORMATS, null], default: null }, // null : celui de l'animation
  blend: { type: String, enum: ['screen', 'normal'], default: 'screen' }, // screen : le noir est transparent
  end: { type: String, enum: ['stay', 'hide', 'loop'], default: 'stay' }, // quand l'animation a fini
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
