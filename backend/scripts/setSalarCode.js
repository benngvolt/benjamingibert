/*
Définit (ou remplace) le code qui ouvre la page /34L4R. Il est demandé au clavier (il ne s'affiche pas et ne reste pas
dans l'historique du terminal), puis haché avant d'être enregistré. Majuscules et espaces ne comptent pas.

En local, depuis backend/ :           npm run set-salar-code
Sur le serveur, conteneur lancé :     docker exec -it midigen_backend node scripts/setSalarCode.js
*/
const readline = require('readline');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const AccessCode = require('../models/accessCode');

if (!process.env.SECRET_MONGODBKEY) {
  console.error('SECRET_MONGODBKEY (adresse de la base MongoDB) n’est pas défini.');
  process.exit(1);
}

function askCode() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
  return new Promise((resolve) => {
    rl.question('Code d’accès : ', (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
    rl._writeToOutput = () => {};
  });
}

async function main() {
  const code = (await askCode()).trim().toLowerCase();
  if (code.length < 4) throw new Error('Code trop court.');

  await mongoose.connect(process.env.SECRET_MONGODBKEY);
  console.log('Base ciblée :', mongoose.connection.name);

  await AccessCode.updateOne({ name: 'salar' }, { hash: await bcrypt.hash(code, 12) }, { upsert: true });
  console.log('Code d’accès enregistré.');
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
