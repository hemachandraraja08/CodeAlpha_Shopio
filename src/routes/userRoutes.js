const express = require('express');
const userController = require('../controllers/userController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);
router.get('/', userController.getProfile);
router.put('/', userController.updateProfile);
router.put('/password', userController.updatePassword);

module.exports = router;

