const session = require('express-session');

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Persistent express-session store backed by Node's built-in node:sqlite.
 */
class SqliteSessionStore extends session.Store {
  constructor(db, options = {}) {
    super();
    this.db = db;
    this.ttlMs = options.ttlMs || ONE_DAY_MS * 7;

    this.stmtGet = this.db.prepare(
      'SELECT sess, expired_at FROM sessions WHERE sid = ?'
    );
    this.stmtSet = this.db.prepare(`
      INSERT INTO sessions (sid, sess, expired_at)
      VALUES (?, ?, ?)
      ON CONFLICT(sid) DO UPDATE SET
        sess = excluded.sess,
        expired_at = excluded.expired_at
    `);
    this.stmtDestroy = this.db.prepare('DELETE FROM sessions WHERE sid = ?');
    this.stmtTouch = this.db.prepare(
      'UPDATE sessions SET expired_at = ? WHERE sid = ?'
    );
    this.stmtPrune = this.db.prepare(
      'DELETE FROM sessions WHERE expired_at <= ?'
    );

    const pruneMs = options.pruneIntervalMs || 15 * 60 * 1000;
    this.pruneTimer = setInterval(() => {
      try {
        this.stmtPrune.run(Date.now());
      } catch {
        // Ignore cleanup errors if DB is closed during shutdown
      }
    }, pruneMs);
    // Allow Node.js / test runner to exit without waiting for this interval
    if (typeof this.pruneTimer.unref === 'function') {
      this.pruneTimer.unref();
    }
  }

  _computeExpiry(sess) {
    const maxAge = sess && sess.cookie && typeof sess.cookie.maxAge === 'number'
      ? sess.cookie.maxAge
      : this.ttlMs;
    return Date.now() + maxAge;
  }

  get(sid, callback) {
    try {
      const row = this.stmtGet.get(sid);
      if (!row) {
        return callback(null, null);
      }
      if (row.expired_at <= Date.now()) {
        this.stmtDestroy.run(sid);
        return callback(null, null);
      }
      const parsed = JSON.parse(row.sess);
      return callback(null, parsed);
    } catch (err) {
      return callback(err);
    }
  }

  set(sid, sess, callback) {
    try {
      const serialized = JSON.stringify(sess);
      const expiredAt = this._computeExpiry(sess);
      this.stmtSet.run(sid, serialized, expiredAt);
      if (callback) callback(null);
    } catch (err) {
      if (callback) callback(err);
    }
  }

  destroy(sid, callback) {
    try {
      this.stmtDestroy.run(sid);
      if (callback) callback(null);
    } catch (err) {
      if (callback) callback(err);
    }
  }

  touch(sid, sess, callback) {
    try {
      const expiredAt = this._computeExpiry(sess);
      this.stmtTouch.run(expiredAt, sid);
      if (callback) callback(null);
    } catch (err) {
      if (callback) callback(err);
    }
  }

  close() {
    if (this.pruneTimer) {
      clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
  }
}

module.exports = { SqliteSessionStore };

