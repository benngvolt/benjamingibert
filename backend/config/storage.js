// Les fichiers sont rangés sur le serveur : uploads/<animations|assemblies>/<identifiant>/<nom aléatoire>.
const path = require('path');

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
const TMP_DIR = path.join(UPLOADS_DIR, '.tmp'); // en cours de réception (jamais servi : dossier caché)

const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB) || 500;

// Champs de fichiers acceptés, avec leurs extensions. `list` : plusieurs fichiers, dans l'ordre d'envoi.
// On filtre sur l'extension : les navigateurs annoncent des types MIME très variables pour le MIDI.
const FILE_FIELDS = {
  midi: { extensions: ['.mid', '.midi'], list: true, max: 16 },
  shapes: { extensions: ['.svg'], list: true, max: 32 },
  audio: { extensions: ['.wav', '.mp3', '.m4a', '.aac', '.ogg', '.flac', '.aif', '.aiff'] },
  thumbnail: { extensions: ['.jpg', '.jpeg', '.png', '.webp'] },
  video: { extensions: ['.mp4', '.webm', '.mov'] },
  background: { extensions: ['.jpg', '.jpeg', '.png', '.webp', '.mp4'] }, // photo ou vidéo de fond
};

module.exports = { UPLOADS_DIR, TMP_DIR, MAX_UPLOAD_MB, FILE_FIELDS };
