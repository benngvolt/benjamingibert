const crypto = require('crypto');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { UPLOADS_DIR, TMP_DIR, FILE_FIELDS } = require('../config/storage');

function resetTmpDir() {
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
  fs.mkdirSync(TMP_DIR, { recursive: true });
}

// Chemin sur le disque d'une adresse « /uploads/… », ou null si elle sort du dossier uploads.
function diskPath(url) {
  if (typeof url !== 'string' || !url.startsWith('/uploads/')) return null;
  const target = path.join(UPLOADS_DIR, url.slice('/uploads/'.length));
  return target.startsWith(UPLOADS_DIR + path.sep) ? target : null;
}

async function removeFiles(urls) {
  await Promise.all(urls.map((url) => {
    const target = diskPath(url);
    return target ? fsp.rm(target, { force: true }).catch((error) => console.error(error.message)) : null;
  }));
}

async function removeFolder(folder) {
  const target = diskPath(`/uploads/${folder}`);
  if (target) await fsp.rm(target, { recursive: true, force: true });
}

// Efface les fichiers reçus qui n'ont pas été rangés (erreur, élément introuvable…).
async function discardReceived(files = {}) {
  await Promise.all(Object.values(files).flat().map((file) => fsp.rm(file.path, { force: true })));
}

async function storeFile(file, folder) {
  const name = crypto.randomUUID() + path.extname(file.originalname).toLowerCase();
  await fsp.mkdir(path.join(UPLOADS_DIR, folder), { recursive: true });
  await fsp.rename(file.path, path.join(UPLOADS_DIR, folder, name));
  return { url: `/uploads/${folder}/${name}`, name: file.originalname, size: file.size };
}

/*
Range les fichiers reçus dans le document puis l'enregistre.
- un champ envoyé remplace son contenu (toute la liste pour midi et shapes) ;
- un champ nommé dans `remove` est vidé ;
- les autres ne changent pas.
Les anciens fichiers ne sont effacés qu'une fois la base à jour ; si l'enregistrement échoue, ce sont les nouveaux.
*/
async function saveWithFiles(doc, { fields, files = {}, remove = [], folder }) {
  const stored = [];
  const replaced = [];
  try {
    await doc.validate(); // refuse un contenu incorrect avant de toucher aux fichiers
    for (const field of fields) {
      const received = files[field] || [];
      if (!received.length && !remove.includes(field)) continue;

      replaced.push(...[doc[field]].flat().map((file) => file && file.url).filter(Boolean));
      const saved = [];
      for (const file of received) {
        const item = await storeFile(file, folder);
        stored.push(item.url);
        saved.push(item);
      }
      doc[field] = FILE_FIELDS[field].list ? saved : (saved[0] || null);
    }
    await doc.save();
  } catch (error) {
    await removeFiles(stored);
    throw error;
  }
  await removeFiles(replaced);
  return doc;
}

// Le contenu arrive en JSON simple, ou dans le champ « data » quand la requête porte aussi des fichiers.
function readData(req) {
  const body = req.body || {};
  if (typeof body.data !== 'string') return body;
  try {
    return JSON.parse(body.data);
  } catch {
    const error = new Error('Le champ « data » n’est pas du JSON valide.');
    error.status = 400;
    throw error;
  }
}

// Ne garde que les champs modifiables.
function pick(data, keys) {
  return Object.fromEntries(keys.filter((key) => data[key] !== undefined).map((key) => [key, data[key]]));
}

module.exports = { resetTmpDir, removeFolder, discardReceived, saveWithFiles, readData, pick };
