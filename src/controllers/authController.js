const bcrypt = require('bcryptjs');
const { getDb } = require('../db/connection');
const { AppError } = require('../middleware/errorHandler');
const { validateEmail, validateString, validatePassword } = require('../middleware/validate');
const { mergeGuestCart } = require('./cartController');

function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    phone: row.phone || '',
    address: row.address || '',
    createdAt: row.created_at,
  };
}

function establishSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((regenErr) => {
      if (regenErr) return reject(regenErr);
      req.session.userId = userId;
      req.session.save((saveErr) => {
        if (saveErr) return reject(saveErr);
        resolve();
      });
    });
  });
}

async function register(req, res, next) {
  try {
    const db = getDb();
    const name = validateString(req.body.name, 'Full name', { min: 2, max: 100 });
    const email = validateEmail(req.body.email);
    const password = validatePassword(req.body.password);
    const phone = validateString(req.body.phone, 'Phone', { min: 0, max: 30, required: false });
    const address = validateString(req.body.address, 'Address', { min: 0, max: 250, required: false });

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      throw new AppError(409, 'An account with this email already exists.');
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    const result = db
      .prepare(`
        INSERT INTO users (name, email, password_hash, role, phone, address)
        VALUES (?, ?, ?, 'customer', ?, ?)
      `)
      .run(name, email, passwordHash, phone, address);

    const newUserId = Number(result.lastInsertRowid);
    const guestSessionId = req.session ? req.sessionID : null;

    await establishSession(req, newUserId);
    if (guestSessionId) {
      mergeGuestCart(db, guestSessionId, newUserId);
    }

    const user = db
      .prepare('SELECT id, name, email, role, phone, address, created_at FROM users WHERE id = ?')
      .get(newUserId);

    return res.status(201).json({ user: sanitizeUser(user) });
  } catch (err) {
    return next(err);
  }
}

async function handleLogin(req, res, next, { requireAdminRole = false } = {}) {
  try {
    const db = getDb();
    const email = validateEmail(req.body.email);
    const password = validateString(req.body.password, 'Password', { min: 1, max: 128 });

    const userRow = db
      .prepare('SELECT id, name, email, password_hash, role, phone, address, created_at FROM users WHERE email = ?')
      .get(email);

    if (!userRow || !bcrypt.compareSync(password, userRow.password_hash)) {
      throw new AppError(401, 'Invalid email or password.');
    }

    if (requireAdminRole && userRow.role !== 'admin') {
      throw new AppError(403, 'Access denied. Administrator privileges are required.');
    }

    const guestSessionId = req.session ? req.sessionID : null;
    await establishSession(req, userRow.id);

    if (!requireAdminRole && guestSessionId) {
      mergeGuestCart(db, guestSessionId, userRow.id);
    }

    return res.json({ user: sanitizeUser(userRow) });
  } catch (err) {
    return next(err);
  }
}

function login(req, res, next) {
  return handleLogin(req, res, next, { requireAdminRole: false });
}

function adminLogin(req, res, next) {
  return handleLogin(req, res, next, { requireAdminRole: true });
}

function logout(req, res, next) {
  if (!req.session) {
    res.clearCookie('shopio.sid');
    return res.json({ message: 'Logged out.' });
  }
  return req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('shopio.sid');
    return res.json({ message: 'Logged out successfully.' });
  });
}

function me(req, res, next) {
  try {
    if (!req.session || !req.session.userId) {
      return res.json({ user: null });
    }
    const db = getDb();
    const userRow = db
      .prepare('SELECT id, name, email, role, phone, address, created_at FROM users WHERE id = ?')
      .get(req.session.userId);

    if (!userRow) {
      return res.json({ user: null });
    }
    return res.json({ user: sanitizeUser(userRow) });
  } catch (err) {
    return next(err);
  }
}

module.exports = { register, login, adminLogin, logout, me, sanitizeUser };

