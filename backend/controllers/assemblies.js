const Animation = require('../models/animation');
const Assembly = require('../models/assembly');
const { saveWithFiles, readData, pick, removeFolder, discardReceived } = require('../utils/files');

const FILES = ['audio', 'thumbnail', 'video'];
const EDITABLE = ['title', 'format', 'clips'];

const notFound = (res) => res.status(404).json({ error: 'Montage introuvable.' });

// Chaque clip doit désigner une animation qui existe.
async function checkClips(assembly) {
  const ids = [...new Set(assembly.clips.map((clip) => String(clip.animation)))];
  if (ids.length && await Animation.countDocuments({ _id: { $in: ids } }) !== ids.length) {
    const error = new Error('Un clip désigne une animation qui n’existe pas.');
    error.status = 400;
    throw error;
  }
}

async function save(assembly, req, data) {
  await assembly.validate();
  await checkClips(assembly);
  return saveWithFiles(assembly, {
    fields: FILES,
    files: req.files,
    remove: Array.isArray(data.remove) ? data.remove : [],
    folder: `assemblies/${assembly._id}`,
  });
}

exports.list = async (req, res) => {
  res.status(200).json(await Assembly.find().sort({ updatedAt: -1 }));
};

// Avec les animations complètes : tout ce qu'il faut pour rejouer le montage.
exports.getOne = async (req, res) => {
  const assembly = await Assembly.findById(req.params.id).populate('clips.animation');
  if (!assembly) return notFound(res);
  res.status(200).json(assembly);
};

exports.create = async (req, res) => {
  try {
    const data = readData(req);
    const assembly = new Assembly(pick(data, EDITABLE));
    res.status(201).json(await save(assembly, req, data));
  } finally {
    await discardReceived(req.files);
  }
};

exports.update = async (req, res) => {
  try {
    const data = readData(req);
    const assembly = await Assembly.findById(req.params.id);
    if (!assembly) return notFound(res);
    assembly.set(pick(data, EDITABLE));
    res.status(200).json(await save(assembly, req, data));
  } finally {
    await discardReceived(req.files);
  }
};

exports.remove = async (req, res) => {
  const assembly = await Assembly.findByIdAndDelete(req.params.id);
  if (!assembly) return notFound(res);
  await removeFolder(`assemblies/${assembly._id}`);
  res.status(200).json({ message: 'Montage supprimé.' });
};
