const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/user');

const TOKEN_LIFETIME = '48h';

// Même message que l'identifiant soit inconnu ou le mot de passe faux : on ne révèle pas quels comptes existent.
const INVALID_CREDENTIALS = { error: 'Identifiant ou mot de passe incorrect' };

exports.logIn = async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
    return res.status(400).json({ error: 'Identifiant et mot de passe requis' });
  }

  const user = await User.findOne({ username });
  const valid = user ? await bcrypt.compare(password, user.password) : false;
  if (!valid) return res.status(401).json(INVALID_CREDENTIALS);

  const token = jwt.sign({ userId: user._id }, process.env.SECRET_TOKEN, { expiresIn: TOKEN_LIFETIME });
  res.status(200).json({ userId: user._id, token });
};

// Vérifie qu'un jeton est encore valide (le middleware auth répond 401 sinon).
exports.checkToken = (req, res) => {
  res.status(200).json({ userId: req.auth.userId });
};
