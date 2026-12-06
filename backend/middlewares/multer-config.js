const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { TMP_DIR, MAX_UPLOAD_MB, FILE_FIELDS } = require('../config/storage');

// Les fichiers sont écrits directement sur le disque : une vidéo ne doit pas rester en mémoire.
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, callback) => fs.mkdir(TMP_DIR, { recursive: true }, (error) => callback(error, TMP_DIR)),
  }),
  defParamCharset: 'utf8', // noms de fichiers accentués
  limits: {
    fileSize: MAX_UPLOAD_MB * 1024 * 1024,
    fieldSize: 2 * 1024 * 1024, // champ « data »
  },
  fileFilter: (req, file, callback) => {
    const rule = FILE_FIELDS[file.fieldname];
    const extension = path.extname(file.originalname).toLowerCase();
    if (rule && rule.extensions.includes(extension)) return callback(null, true);
    const error = new Error(`Fichier non autorisé pour « ${file.fieldname} » : ${file.originalname}`);
    error.status = 400;
    callback(error);
  },
});

// À placer APRÈS auth : une personne non connectée ne doit rien pouvoir écrire sur le disque.
module.exports = (fields) => upload.fields(fields.map((name) => ({ name, maxCount: FILE_FIELDS[name].max || 1 })));
