const jwt = require('jsonwebtoken');

module.exports = (req, res, next) => {
  try {
    const token = req.headers.authorization.split(' ')[1];
    const { userId } = jwt.verify(token, process.env.SECRET_TOKEN);
    req.auth = { userId };
    next();
  } catch {
    res.status(401).json({ error: 'Authentification requise.' });
  }
};
