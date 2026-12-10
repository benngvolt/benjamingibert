const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/lyrics');
const auth = require('../middlewares/auth');
const salarAccess = require('../middlewares/salarAccess');

// Ouvert à tous, mais limité en tentatives (voir app.js) : le code donne un jeton de lecture.
router.post('/access', ctrl.access);

// Lire : le code d'accès suffit. Écrire : le compte administrateur seulement.
router.get('/', salarAccess, ctrl.list);
router.post('/', auth, ctrl.create);
router.put('/:id', auth, ctrl.update);
router.delete('/:id', auth, ctrl.remove);

module.exports = router;
