/*
Crée (ou met à jour) le compte de connexion. Le mot de passe est demandé au clavier (il ne s'affiche pas et ne reste
pas dans l'historique du terminal), puis haché avant d'être enregistré.

En local, depuis backend/ :           npm run create-admin -- <identifiant>
Sur le serveur, conteneur lancé :     docker exec -it midigen_backend node scripts/createAdminUser.js <identifiant>

Relancer le script avec le même identifiant remplace le mot de passe.
*/
const readline = require('readline');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const User = require('../models/user');

const [username] = process.argv.slice(2);

if (!username) {
  console.error('Utilisation : node scripts/createAdminUser.js <identifiant>');
  process.exit(1);
}
if (!process.env.SECRET_MONGODBKEY) {
  console.error('SECRET_MONGODBKEY (adresse de la base MongoDB) n’est pas défini.');
  process.exit(1);
}

function askPassword() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
  return new Promise((resolve) => {
    rl.question('Mot de passe (12 caractères au moins) : ', (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
    rl._writeToOutput = () => {}; // la saisie ne s'affiche pas
  });
}

async function main() {
  const password = await askPassword();
  if (password.length < 12) throw new Error('Mot de passe trop court.');

  await mongoose.connect(process.env.SECRET_MONGODBKEY);
  console.log('Base ciblée :', mongoose.connection.name);

  const hash = await bcrypt.hash(password, 12);
  await User.updateOne({ username }, { password: hash }, { upsert: true });
  console.log(`Compte « ${username} » enregistré.`);
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
