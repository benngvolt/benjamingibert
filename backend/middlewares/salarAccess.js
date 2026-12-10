const jwt = require('jsonwebtoken');

// Lecture des paroles : le jeton obtenu avec le code d'accès, ou celui de l'administrateur.
module.exports = (req, res, next) => {
  try {
    const token = req.headers.authorization.split(' ')[1];
    const { userId, scope } = jwt.verify(token, process.env.SECRET_TOKEN);
    if (!userId && scope !== 'salar') throw new Error('Jeton sans droit sur les paroles.');
    req.auth = { userId, scope };
    next();
  } catch {
    res.status(401).json({ error: 'Code d’accès requis.' });
  }
};
