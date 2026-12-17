const { getDb } = require('../db/connection');
const { AppError } = require('./errorHandler');

/**
 * Verifies an active authenticated session and loads current user info.
 */
function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return next(new AppError(401, 'Authentication required. Please log in.'));
  }

  const db = getDb();
  const user = db
    .prepare('SELECT id, name, email, role, phone, address, created_at FROM users WHERE id = ?')
    .get(req.session.userId);

  if (!user) {
    req.session.destroy(() => {});
    return next(new AppError(401, 'Your session is no longer valid. Please log in again.'));
  }

  req.user = user;
  return next();
}

/**
 * Ensures the authenticated user has the 'admin' role.
 * Must be used after requireAuth.
 */
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(new AppError(403, 'Admin access required.'));
  }
  return next();
}

module.exports = { requireAuth, requireAdmin };

