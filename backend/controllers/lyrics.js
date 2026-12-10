const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const AccessCode = require('../models/accessCode');
const Lyric = require('../models/lyric');
const { pick } = require('../utils/files');

const ACCESS_LIFETIME = '30d';
const EDITABLE = ['order', 'title', 'text', 'comments'];

// Les majuscules et les espaces en trop ne comptent pas (un téléphone met une majuscule au premier mot).
const normalize = (code) => String(code).trim().toLowerCase();

const notFound = (res) => res.status(404).json({ error: 'Morceau introuvable.' });

// Les retours à la ligne de Windows ou de Word ne doivent pas s'enregistrer.
function clean(data) {
  const fields = pick(data, EDITABLE);
  for (const key of ['text', 'comments']) {
    if (typeof fields[key] === 'string') fields[key] = fields[key].replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/^\n+|\s+$/g, '');
  }
  return fields;
}

exports.access = async (req, res) => {
  const { code } = req.body || {};
  if (typeof code !== 'string' || !code.trim()) return res.status(400).json({ error: 'Code requis.' });

  const entry = await AccessCode.findOne({ name: 'salar' });
  if (!entry) return res.status(503).json({ error: 'Le code d’accès n’est pas encore défini sur le serveur.' });
  if (!await bcrypt.compare(normalize(code), entry.hash)) return res.status(401).json({ error: 'Code incorrect.' });

  res.status(200).json({ token: jwt.sign({ scope: 'salar' }, process.env.SECRET_TOKEN, { expiresIn: ACCESS_LIFETIME }) });
};

exports.list = async (req, res) => {
  res.status(200).json(await Lyric.find().sort({ order: 1, _id: 1 }));
};

exports.create = async (req, res) => {
  const fields = clean(req.body || {});
  if (fields.order === undefined) {
    const last = await Lyric.findOne().sort({ order: -1 });
    fields.order = last ? Math.floor(last.order) + 1 : 1;
  }
  res.status(201).json(await Lyric.create(fields));
};

exports.update = async (req, res) => {
  const lyric = await Lyric.findById(req.params.id);
  if (!lyric) return notFound(res);
  lyric.set(clean(req.body || {}));
  res.status(200).json(await lyric.save());
};

exports.remove = async (req, res) => {
  const lyric = await Lyric.findByIdAndDelete(req.params.id);
  if (!lyric) return notFound(res);
  res.status(200).json({ message: 'Morceau supprimé.' });
};
