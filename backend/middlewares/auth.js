const jwt = require('jsonwebtoken');

// Réservé au compte administrateur (jeton de connexion, qui porte un userId).
module.exports = (req, res, next) => {
  try {
    const token = req.headers.authorization.split(' ')[1];
    const { userId } = jwt.verify(token, process.env.SECRET_TOKEN);
    if (!userId) throw new Error('Pas un jeton de connexion.'); // un jeton d'accès par code ne suffit pas
    req.auth = { userId };
    next();
  } catch {
    res.status(401).json({ error: 'Authentification requise.' });
  }
};
