/*
Crée les morceaux de l'album depuis scripts/seed/salar-lyrics.json (un tableau de { order, title, text }).
Ce fichier n'est pas dans git : les paroles ne doivent pas devenir publiques avant la sortie.
Ne fait rien s'il y a déjà des morceaux en base (pour ne jamais écraser un texte retouché dans l'éditeur).

En local, depuis backend/ :           npm run seed-lyrics
*/
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Lyric = require('../models/lyric');

const FILE = path.join(__dirname, 'seed', 'salar-lyrics.json');

if (!process.env.SECRET_MONGODBKEY) {
  console.error('SECRET_MONGODBKEY (adresse de la base MongoDB) n’est pas défini.');
  process.exit(1);
}
if (!fs.existsSync(FILE)) {
  console.error(`Fichier introuvable : ${FILE}`);
  process.exit(1);
}

async function main() {
  const lyrics = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  await mongoose.connect(process.env.SECRET_MONGODBKEY);
  console.log('Base ciblée :', mongoose.connection.name);

  const existing = await Lyric.countDocuments();
  if (existing) throw new Error(`${existing} morceau(x) déjà en base : rien n'a été créé.`);

  await Lyric.insertMany(lyrics);
  console.log(`${lyrics.length} morceaux créés.`);
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
