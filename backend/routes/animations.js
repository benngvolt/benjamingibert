const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/animations');
const auth = require('../middlewares/auth');
const upload = require('../middlewares/multer-config')(['midi', 'shapes', 'audio', 'thumbnail', 'video', 'background']);

// Espace privé : tout demande un jeton, lecture comprise.
router.use(auth);

router.get('/', ctrl.list);
router.get('/:id', ctrl.getOne);
router.post('/', upload, ctrl.create);
router.put('/:id', upload, ctrl.update);
router.delete('/:id', ctrl.remove);

module.exports = router;
