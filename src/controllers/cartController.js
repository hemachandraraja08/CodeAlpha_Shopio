const { getDb } = require('../db/connection');
const { AppError } = require('../middleware/errorHandler');
const { validatePositiveInt, validateNonNegativeInt } = require('../middleware/validate');

const FREE_SHIPPING_THRESHOLD_CENTS = 199900; // ₹1,999
const STANDARD_SHIPPING_CENTS = 9900; // ₹99
const STORE_CURRENCY = 'INR';

function getCartOwner(req) {
  if (req.session && req.session.userId) {
    return { type: 'user', userId: req.session.userId, sessionId: null };
  }
  return { type: 'session', userId: null, sessionId: req.sessionID };
}

function queryCartItems(db, owner) {
  if (owner.type === 'user') {
    return db
      .prepare(`
        SELECT
          ci.product_id,
          ci.quantity,
          p.name,
          p.slug,
          p.price_cents,
          p.stock,
          p.image_url,
          p.is_active,
          c.name AS category_name
        FROM cart_items ci
        JOIN products p ON p.id = ci.product_id
        JOIN categories c ON c.id = p.category_id
        WHERE ci.user_id = ? AND p.is_active = 1
        ORDER BY ci.id ASC
      `)
      .all(owner.userId);
  }

  if (!owner.sessionId) {
    return [];
  }

  return db
    .prepare(`
      SELECT
        ci.product_id,
        ci.quantity,
        p.name,
        p.slug,
        p.price_cents,
        p.stock,
        p.image_url,
        p.is_active,
        c.name AS category_name
      FROM cart_items ci
      JOIN products p ON p.id = ci.product_id
      JOIN categories c ON c.id = p.category_id
      WHERE ci.user_id IS NULL AND ci.session_id = ? AND p.is_active = 1
      ORDER BY ci.id ASC
    `)
    .all(owner.sessionId);
}

function calculateShippingCents(subtotalCents) {
  if (subtotalCents === 0) return 0;
  return subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS ? 0 : STANDARD_SHIPPING_CENTS;
}

function buildCartResponse(db, owner) {
  const rows = queryCartItems(db, owner);
  let subtotalCents = 0;
  let itemCount = 0;

  const items = rows.map((row) => {
    const lineTotalCents = row.price_cents * row.quantity;
    subtotalCents += lineTotalCents;
    itemCount += row.quantity;
    return {
      productId: row.product_id,
      name: row.name,
      slug: row.slug,
      categoryName: row.category_name,
      priceCents: row.price_cents,
      price: Number((row.price_cents / 100).toFixed(2)),
      stock: row.stock,
      imageUrl: row.image_url,
      quantity: row.quantity,
      lineTotalCents,
      lineTotal: Number((lineTotalCents / 100).toFixed(2)),
    };
  });

  const shippingCents = calculateShippingCents(subtotalCents);
  const totalCents = subtotalCents + shippingCents;

  return {
    currency: STORE_CURRENCY,
    items,
    itemCount,
    subtotalCents,
    subtotal: Number((subtotalCents / 100).toFixed(2)),
    shippingCents,
    shipping: Number((shippingCents / 100).toFixed(2)),
    freeShippingThresholdCents: FREE_SHIPPING_THRESHOLD_CENTS,
    totalCents,
    total: Number((totalCents / 100).toFixed(2)),
  };
}

/**
 * Merges guest cart items (by session_id) into a logged-in user's cart,
 * respecting product stock ceilings.
 */
function mergeGuestCart(db, guestSessionId, userId) {
  if (!guestSessionId || !userId) return;

  const guestItems = db
    .prepare(`
      SELECT ci.id, ci.product_id, ci.quantity, p.stock
      FROM cart_items ci
      JOIN products p ON p.id = ci.product_id
      WHERE ci.user_id IS NULL AND ci.session_id = ? AND p.is_active = 1
    `)
    .all(guestSessionId);

  if (guestItems.length === 0) return;

  const selectUserItem = db.prepare(
    'SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ?'
  );
  const updateUserItem = db.prepare(
    "UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE id = ?"
  );
  const insertUserItem = db.prepare(
    'INSERT INTO cart_items (user_id, session_id, product_id, quantity) VALUES (?, NULL, ?, ?)'
  );
  const deleteGuestItems = db.prepare(
    'DELETE FROM cart_items WHERE user_id IS NULL AND session_id = ?'
  );

  db.exec('BEGIN');
  try {
    for (const item of guestItems) {
      if (item.stock <= 0) continue;
      const existing = selectUserItem.get(userId, item.product_id);
      if (existing) {
        const mergedQty = Math.min(item.stock, existing.quantity + item.quantity);
        updateUserItem.run(mergedQty, existing.id);
      } else {
        const clampedQty = Math.min(item.stock, item.quantity);
        insertUserItem.run(userId, item.product_id, clampedQty);
      }
    }
    deleteGuestItems.run(guestSessionId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function getCart(req, res, next) {
  try {
    const db = getDb();
    const owner = getCartOwner(req);
    return res.json(buildCartResponse(db, owner));
  } catch (err) {
    return next(err);
  }
}

function addCartItem(req, res, next) {
  try {
    const db = getDb();
    const productId = validatePositiveInt(req.body.productId, 'Product ID');
    const quantity = req.body.quantity === undefined
      ? 1
      : validatePositiveInt(req.body.quantity, 'Quantity');

    const product = db
      .prepare('SELECT id, name, stock, is_active FROM products WHERE id = ? AND is_active = 1')
      .get(productId);

    if (!product) {
      throw new AppError(404, 'Product not found.');
    }
    if (product.stock <= 0) {
      throw new AppError(409, `${product.name} is currently out of stock.`);
    }

    const owner = getCartOwner(req);
    if (owner.type === 'session') {
      // Mark session modified so express-session persists and sends the cookie
      req.session.hasCart = true;
    }

    const existing = owner.type === 'user'
      ? db.prepare('SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ?').get(owner.userId, productId)
      : db.prepare('SELECT id, quantity FROM cart_items WHERE user_id IS NULL AND session_id = ? AND product_id = ?').get(owner.sessionId, productId);

    const newQuantity = (existing ? existing.quantity : 0) + quantity;
    if (newQuantity > product.stock) {
      throw new AppError(
        409,
        `Only ${product.stock} unit(s) of ${product.name} available in stock.`
      );
    }

    if (existing) {
      db.prepare("UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE id = ?")
        .run(newQuantity, existing.id);
    } else {
      db.prepare('INSERT INTO cart_items (user_id, session_id, product_id, quantity) VALUES (?, ?, ?, ?)')
        .run(owner.userId, owner.sessionId, productId, quantity);
    }

    return res.status(201).json(buildCartResponse(db, owner));
  } catch (err) {
    return next(err);
  }
}

function updateCartItem(req, res, next) {
  try {
    const db = getDb();
    const productId = validatePositiveInt(req.params.productId, 'Product ID');
    const quantity = validateNonNegativeInt(req.body.quantity, 'Quantity');
    const owner = getCartOwner(req);

    if (quantity === 0) {
      if (owner.type === 'user') {
        db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(owner.userId, productId);
      } else {
        db.prepare('DELETE FROM cart_items WHERE user_id IS NULL AND session_id = ? AND product_id = ?').run(owner.sessionId, productId);
      }
      return res.json(buildCartResponse(db, owner));
    }

    const product = db
      .prepare('SELECT id, name, stock, is_active FROM products WHERE id = ? AND is_active = 1')
      .get(productId);

    if (!product) {
      throw new AppError(404, 'Product not found.');
    }
    if (quantity > product.stock) {
      throw new AppError(
        409,
        `Only ${product.stock} unit(s) of ${product.name} available in stock.`
      );
    }

    const result = owner.type === 'user'
      ? db.prepare("UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE user_id = ? AND product_id = ?").run(quantity, owner.userId, productId)
      : db.prepare("UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE user_id IS NULL AND session_id = ? AND product_id = ?").run(quantity, owner.sessionId, productId);

    if (result.changes === 0) {
      throw new AppError(404, 'Item not found in cart.');
    }

    return res.json(buildCartResponse(db, owner));
  } catch (err) {
    return next(err);
  }
}

function removeCartItem(req, res, next) {
  try {
    const db = getDb();
    const productId = validatePositiveInt(req.params.productId, 'Product ID');
    const owner = getCartOwner(req);

    if (owner.type === 'user') {
      db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(owner.userId, productId);
    } else {
      db.prepare('DELETE FROM cart_items WHERE user_id IS NULL AND session_id = ? AND product_id = ?').run(owner.sessionId, productId);
    }

    return res.json(buildCartResponse(db, owner));
  } catch (err) {
    return next(err);
  }
}

function clearCart(req, res, next) {
  try {
    const db = getDb();
    const owner = getCartOwner(req);

    if (owner.type === 'user') {
      db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(owner.userId);
    } else if (owner.sessionId) {
      db.prepare('DELETE FROM cart_items WHERE user_id IS NULL AND session_id = ?').run(owner.sessionId);
    }

    return res.json(buildCartResponse(db, owner));
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  FREE_SHIPPING_THRESHOLD_CENTS,
  STANDARD_SHIPPING_CENTS,
  STORE_CURRENCY,
  calculateShippingCents,
  mergeGuestCart,
  buildCartResponse,
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
};

