const bcrypt = require('bcryptjs');
const { getDb } = require('../db/connection');
const { AppError } = require('../middleware/errorHandler');
const { validateString, validatePassword } = require('../middleware/validate');
const { sanitizeUser } = require('./authController');

function getProfile(req, res) {
  return res.json({ user: sanitizeUser(req.user) });
}

function updateProfile(req, res, next) {
  try {
    const db = getDb();
    const name = validateString(req.body.name, 'Full name', { min: 2, max: 100 });
    const phone = validateString(req.body.phone, 'Phone', { min: 0, max: 30, required: false });
    const address = validateString(req.body.address, 'Address', { min: 0, max: 250, required: false });

    db.prepare('UPDATE users SET name = ?, phone = ?, address = ? WHERE id = ?').run(
      name,
      phone,
      address,
      req.user.id
    );

    const updated = db
      .prepare('SELECT id, name, email, role, phone, address, created_at FROM users WHERE id = ?')
      .get(req.user.id);

    return res.json({ user: sanitizeUser(updated) });
  } catch (err) {
    return next(err);
  }
}

function updatePassword(req, res, next) {
  try {
    const db = getDb();
    const currentPassword = validateString(req.body.currentPassword, 'Current password', {
      min: 1,
      max: 128,
    });
    const newPassword = validatePassword(req.body.newPassword, 'New password');

    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
    if (!row || !bcrypt.compareSync(currentPassword, row.password_hash)) {
      throw new AppError(401, 'Current password is incorrect.');
    }

    const newHash = bcrypt.hashSync(newPassword, 10);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, req.user.id);

    return res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getProfile, updateProfile, updatePassword };

