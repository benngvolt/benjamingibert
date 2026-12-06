const express = require('express');
const router = express.Router();
const usersCtrl = require('../controllers/users');
const auth = require('../middlewares/auth');

// Pas d'inscription par l'API : le compte est créé en base avec scripts/createAdminUser.js.
router.post('/', usersCtrl.logIn);
router.get('/check', auth, usersCtrl.checkToken);

module.exports = router;
