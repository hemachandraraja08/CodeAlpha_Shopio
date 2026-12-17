const express = require('express');
const authController = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/admin-login', authController.adminLogin);
router.post('/logout', authController.logout);
router.get('/me', authController.me);

// Explicit check endpoint for protected pages
router.get('/session', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;

