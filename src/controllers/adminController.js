const { getDb } = require('../db/connection');
const { AppError } = require('../middleware/errorHandler');
const {
  validateString,
  validatePositiveInt,
  validateNonNegativeInt,
  parsePriceToCents,
  slugify,
} = require('../middleware/validate');
const { formatProduct } = require('./productController');
const { attachOrderItems } = require('./orderController');

const VALID_ORDER_STATUSES = new Set(['pending', 'processing', 'shipped', 'delivered', 'cancelled']);
const VALID_BADGES = new Set(['New', 'Bestseller']);

function makeUniqueSlug(db, baseName, excludeProductId = null) {
  const base = slugify(baseName) || 'product';
  let candidate = base;
  let counter = 2;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const row = excludeProductId
      ? db.prepare('SELECT id FROM products WHERE slug = ? AND id != ?').get(candidate, excludeProductId)
      : db.prepare('SELECT id FROM products WHERE slug = ?').get(candidate);

    if (!row) return candidate;
    candidate = `${base}-${counter}`;
    counter += 1;
  }
}

function getDashboard(req, res, next) {
  try {
    const db = getDb();

    const revenueRow = db
      .prepare("SELECT COALESCE(SUM(total_cents), 0) AS total FROM orders WHERE status != 'cancelled' AND currency = 'INR'")
      .get();
    const legacyUsdRevenueRow = db
      .prepare("SELECT COUNT(*) AS count, COALESCE(SUM(total_cents), 0) AS total FROM orders WHERE status != 'cancelled' AND currency = 'USD'")
      .get();
    const orderStats = db
      .prepare(`
        SELECT
          COUNT(*) AS total_orders,
          SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_orders
        FROM orders
      `)
      .get();
    const productStats = db
      .prepare(`
        SELECT
          COUNT(*) AS total_products,
          SUM(CASE WHEN is_active = 1 AND stock <= 5 THEN 1 ELSE 0 END) AS low_stock_count
        FROM products
      `)
      .get();
    const customerRow = db
      .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'customer'")
      .get();

    const recentOrderRows = db
      .prepare(`
        SELECT o.*, u.name AS customer_name, u.email AS customer_email
        FROM orders o
        JOIN users u ON u.id = o.user_id
        ORDER BY o.created_at DESC, o.id DESC
        LIMIT 6
      `)
      .all();

    const lowStockRows = db
      .prepare(`
        SELECT p.*, c.name AS category_name, c.slug AS category_slug
        FROM products p
        JOIN categories c ON c.id = p.category_id
        WHERE p.is_active = 1 AND p.stock <= 5
        ORDER BY p.stock ASC, p.name ASC
      `)
      .all();

    return res.json({
      metrics: {
        currency: 'INR',
        totalRevenueCents: revenueRow.total,
        totalRevenue: Number((revenueRow.total / 100).toFixed(2)),
        legacyUsdOrdersCount: legacyUsdRevenueRow.count || 0,
        legacyUsdRevenueCents: legacyUsdRevenueRow.total || 0,
        totalOrders: orderStats.total_orders || 0,
        pendingOrders: orderStats.pending_orders || 0,
        totalProducts: productStats.total_products || 0,
        lowStockCount: productStats.low_stock_count || 0,
        totalCustomers: customerRow.count || 0,
      },
      recentOrders: attachOrderItems(db, recentOrderRows),
      lowStockProducts: lowStockRows.map(formatProduct),
    });
  } catch (err) {
    return next(err);
  }
}

function listAllProducts(req, res, next) {
  try {
    const db = getDb();
    const conditions = [];
    const params = [];

    if (req.query.search && String(req.query.search).trim()) {
      const term = `%${String(req.query.search).trim()}%`;
      conditions.push('(p.name LIKE ? OR p.description LIKE ?)');
      params.push(term, term);
    }

    if (req.query.category && String(req.query.category).trim()) {
      const cat = String(req.query.category).trim();
      if (/^\d+$/.test(cat)) {
        conditions.push('p.category_id = ?');
        params.push(Number.parseInt(cat, 10));
      } else {
        conditions.push('c.slug = ?');
        params.push(cat);
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        SELECT p.*, c.name AS category_name, c.slug AS category_slug
        FROM products p
        JOIN categories c ON c.id = p.category_id
        ${whereClause}
        ORDER BY p.is_active DESC, p.id DESC
      `)
      .all(...params);

    return res.json({ products: rows.map(formatProduct) });
  } catch (err) {
    return next(err);
  }
}

function validateProductPayload(db, body, { isUpdate = false, existingProduct = null } = {}) {
  const name = validateString(body.name, 'Product name', { min: 2, max: 140 });
  const categoryId = validatePositiveInt(body.categoryId, 'Category');
  const description = validateString(body.description, 'Description', { min: 10, max: 2000 });
  const priceCents = parsePriceToCents(body);
  const stock = validateNonNegativeInt(body.stock, 'Stock');

  const catExists = db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryId);
  if (!catExists) {
    throw new AppError(400, 'Selected category does not exist.');
  }

  let imageUrl = body.imageUrl ? String(body.imageUrl).trim() : '';
  if (!imageUrl) {
    imageUrl = existingProduct ? existingProduct.image_url : '/images/products/default-product.svg';
  }
  if (!imageUrl.startsWith('/') && !imageUrl.startsWith('https://') && !imageUrl.startsWith('http://')) {
    throw new AppError(400, 'Image URL must be a valid local path (starting with /) or HTTP(S) URL.');
  }

  let badge = null;
  if (body.badge !== undefined && body.badge !== null && String(body.badge).trim() !== '') {
    const cleanedBadge = String(body.badge).trim();
    if (!VALID_BADGES.has(cleanedBadge)) {
      throw new AppError(400, 'Badge must be either "New", "Bestseller", or empty.');
    }
    badge = cleanedBadge;
  }

  let rating = existingProduct ? existingProduct.rating : 4.5;
  if (body.rating !== undefined && body.rating !== null && body.rating !== '') {
    const parsedRating = Number(body.rating);
    if (!Number.isFinite(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      throw new AppError(400, 'Rating must be between 1.0 and 5.0.');
    }
    rating = Number(parsedRating.toFixed(1));
  }

  const isActive = isUpdate && body.isActive !== undefined ? (body.isActive ? 1 : 0) : 1;

  return {
    name,
    categoryId,
    description,
    priceCents,
    stock,
    imageUrl,
    badge,
    rating,
    isActive,
  };
}

function createProduct(req, res, next) {
  try {
    const db = getDb();
    const data = validateProductPayload(db, req.body);
    const slug = makeUniqueSlug(db, data.name);

    const result = db
      .prepare(`
        INSERT INTO products
          (category_id, name, slug, description, price_cents, currency, stock, image_url, badge, rating, is_active)
        VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, 1)
      `)
      .run(
        data.categoryId,
        data.name,
        slug,
        data.description,
        data.priceCents,
        data.stock,
        data.imageUrl,
        data.badge,
        data.rating
      );

    const created = db
      .prepare(`
        SELECT p.*, c.name AS category_name, c.slug AS category_slug
        FROM products p
        JOIN categories c ON c.id = p.category_id
        WHERE p.id = ?
      `)
      .get(Number(result.lastInsertRowid));

    return res.status(201).json({ product: formatProduct(created) });
  } catch (err) {
    return next(err);
  }
}

function updateProduct(req, res, next) {
  try {
    const db = getDb();
    const productId = validatePositiveInt(req.params.id, 'Product ID');
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
    if (!existing) {
      throw new AppError(404, 'Product not found.');
    }

    const data = validateProductPayload(db, req.body, {
      isUpdate: true,
      existingProduct: existing,
    });
    const slug =
      data.name.toLowerCase() === existing.name.toLowerCase()
        ? existing.slug
        : makeUniqueSlug(db, data.name, productId);

    db.prepare(`
      UPDATE products
      SET
        category_id = ?,
        name = ?,
        slug = ?,
        description = ?,
        price_cents = ?,
        stock = ?,
        image_url = ?,
        badge = ?,
        rating = ?,
        is_active = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      data.categoryId,
      data.name,
      slug,
      data.description,
      data.priceCents,
      data.stock,
      data.imageUrl,
      data.badge,
      data.rating,
      data.isActive,
      productId
    );

    const updated = db
      .prepare(`
        SELECT p.*, c.name AS category_name, c.slug AS category_slug
        FROM products p
        JOIN categories c ON c.id = p.category_id
        WHERE p.id = ?
      `)
      .get(productId);

    return res.json({ product: formatProduct(updated) });
  } catch (err) {
    return next(err);
  }
}

function deleteProduct(req, res, next) {
  try {
    const db = getDb();
    const productId = validatePositiveInt(req.params.id, 'Product ID');
    const existing = db.prepare('SELECT id, name FROM products WHERE id = ?').get(productId);

    if (!existing) {
      throw new AppError(404, 'Product not found.');
    }

    const orderRef = db
      .prepare('SELECT COUNT(*) AS count FROM order_items WHERE product_id = ?')
      .get(productId);

    if (orderRef.count > 0) {
      db.prepare("UPDATE products SET is_active = 0, updated_at = datetime('now') WHERE id = ?")
        .run(productId);
      return res.json({
        deleted: false,
        archived: true,
        message: `${existing.name} was archived because it appears in past customer orders.`,
      });
    }

    db.prepare('DELETE FROM products WHERE id = ?').run(productId);
    return res.json({
      deleted: true,
      archived: false,
      message: `${existing.name} was deleted permanently.`,
    });
  } catch (err) {
    return next(err);
  }
}

function listAllOrders(req, res, next) {
  try {
    const db = getDb();
    const conditions = [];
    const params = [];

    if (req.query.status && String(req.query.status).trim()) {
      const status = String(req.query.status).trim();
      if (!VALID_ORDER_STATUSES.has(status)) {
        throw new AppError(400, 'Invalid order status filter.');
      }
      conditions.push('o.status = ?');
      params.push(status);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        SELECT o.*, u.name AS customer_name, u.email AS customer_email
        FROM orders o
        JOIN users u ON u.id = o.user_id
        ${whereClause}
        ORDER BY o.created_at DESC, o.id DESC
      `)
      .all(...params);

    return res.json({ orders: attachOrderItems(db, rows) });
  } catch (err) {
    return next(err);
  }
}

function updateOrderStatus(req, res, next) {
  const db = getDb();
  let inTransaction = false;

  try {
    const orderId = validatePositiveInt(req.params.id, 'Order ID');
    const newStatus = String(req.body.status || '').trim();

    if (!VALID_ORDER_STATUSES.has(newStatus)) {
      throw new AppError(
        400,
        'Invalid status. Must be pending, processing, shipped, delivered, or cancelled.'
      );
    }

    db.exec('BEGIN IMMEDIATE');
    inTransaction = true;

    const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!orderRow) {
      throw new AppError(404, 'Order not found.');
    }

    if (orderRow.status === 'cancelled' && newStatus !== 'cancelled') {
      throw new AppError(400, 'Cancelled orders cannot be reopened.');
    }

    if (orderRow.status !== 'cancelled' && newStatus === 'cancelled') {
      // Restore stock when an active order is cancelled
      const items = db
        .prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?')
        .all(orderId);
      const restoreStock = db.prepare(
        "UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?"
      );
      for (const item of items) {
        restoreStock.run(item.quantity, item.product_id);
      }
    }

    db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
      newStatus,
      orderId
    );

    db.exec('COMMIT');
    inTransaction = false;

    const updatedOrder = db
      .prepare(`
        SELECT o.*, u.name AS customer_name, u.email AS customer_email
        FROM orders o
        JOIN users u ON u.id = o.user_id
        WHERE o.id = ?
      `)
      .get(orderId);

    const [formatted] = attachOrderItems(db, [updatedOrder]);
    return res.json({ order: formatted });
  } catch (err) {
    if (inTransaction) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Ignore rollback failure
      }
    }
    return next(err);
  }
}

module.exports = {
  getDashboard,
  listAllProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  listAllOrders,
  updateOrderStatus,
};

