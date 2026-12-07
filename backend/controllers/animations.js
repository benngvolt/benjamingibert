const Animation = require('../models/animation');
const Assembly = require('../models/assembly');
const { saveWithFiles, readData, pick, removeFolder, discardReceived } = require('../utils/files');

const FILES = ['midi', 'shapes', 'audio', 'thumbnail', 'video', 'background'];
const EDITABLE = ['title', 'model', 'format', 'settings', 'playback', 'tracks', 'duration'];

const notFound = (res) => res.status(404).json({ error: 'Animation introuvable.' });

const save = (animation, req, data) => saveWithFiles(animation, {
  fields: FILES,
  files: req.files,
  remove: Array.isArray(data.remove) ? data.remove : [],
  folder: `animations/${animation._id}`,
});

exports.list = async (req, res) => {
  res.status(200).json(await Animation.find().sort({ updatedAt: -1 }));
};

exports.getOne = async (req, res) => {
  const animation = await Animation.findById(req.params.id);
  if (!animation) return notFound(res);
  res.status(200).json(animation);
};

exports.create = async (req, res) => {
  try {
    const data = readData(req);
    if (!req.files?.midi?.length) return res.status(400).json({ error: 'Au moins un fichier MIDI est requis.' });
    const animation = new Animation(pick(data, EDITABLE));
    res.status(201).json(await save(animation, req, data));
  } finally {
    await discardReceived(req.files);
  }
};

exports.update = async (req, res) => {
  try {
    const data = readData(req);
    const animation = await Animation.findById(req.params.id);
    if (!animation) return notFound(res);
    if (data.remove?.includes('midi') && !req.files?.midi?.length) {
      return res.status(400).json({ error: 'Une animation garde au moins un fichier MIDI.' });
    }
    animation.set(pick(data, EDITABLE));
    res.status(200).json(await save(animation, req, data));
  } finally {
    await discardReceived(req.files);
  }
};

exports.remove = async (req, res) => {
  const animation = await Animation.findById(req.params.id);
  if (!animation) return notFound(res);

  // Une animation placée dans un montage n'est pas supprimée en douce.
  const used = await Assembly.find({ 'clips.animation': animation._id }, 'title');
  if (used.length) {
    return res.status(409).json({
      error: `Animation utilisée dans : ${used.map((a) => a.title).join(', ')}.`,
      assemblies: used.map((a) => ({ _id: a._id, title: a.title })),
    });
  }

  await animation.deleteOne();
  await removeFolder(`animations/${animation._id}`);
  res.status(200).json({ message: 'Animation supprimée.' });
};
