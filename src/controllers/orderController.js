const crypto = require('node:crypto');
const { getDb } = require('../db/connection');
const { AppError } = require('../middleware/errorHandler');
const { validateString, validatePositiveInt } = require('../middleware/validate');
const { calculateShippingCents, STORE_CURRENCY } = require('./cartController');

const VALID_PAYMENT_METHODS = new Set(['demo_card', 'demo_cod']);

function formatOrder(orderRow, itemRows = []) {
  return {
    id: orderRow.id,
    orderNumber: orderRow.order_number,
    userId: orderRow.user_id,
    customerName: orderRow.customer_name || undefined,
    customerEmail: orderRow.customer_email || undefined,
    status: orderRow.status,
    currency: orderRow.currency || 'INR',
    subtotalCents: orderRow.subtotal_cents,
    subtotal: Number((orderRow.subtotal_cents / 100).toFixed(2)),
    shippingCents: orderRow.shipping_cents,
    shipping: Number((orderRow.shipping_cents / 100).toFixed(2)),
    totalCents: orderRow.total_cents,
    total: Number((orderRow.total_cents / 100).toFixed(2)),
    shippingName: orderRow.shipping_name,
    shippingAddress: orderRow.shipping_address,
    shippingCity: orderRow.shipping_city,
    shippingPostal: orderRow.shipping_postal,
    shippingPhone: orderRow.shipping_phone,
    paymentMethod: orderRow.payment_method,
    createdAt: orderRow.created_at,
    updatedAt: orderRow.updated_at,
    items: itemRows.map((item) => ({
      id: item.id,
      productId: item.product_id,
      productName: item.product_name,
      unitPriceCents: item.unit_price_cents,
      unitPrice: Number((item.unit_price_cents / 100).toFixed(2)),
      quantity: item.quantity,
      lineTotalCents: item.line_total_cents,
      lineTotal: Number((item.line_total_cents / 100).toFixed(2)),
      imageUrl: item.image_url || null,
      slug: item.slug || null,
    })),
  };
}

function attachOrderItems(db, orderRows) {
  if (orderRows.length === 0) return [];
  const orderIds = orderRows.map((o) => o.id);
  const placeholders = orderIds.map(() => '?').join(',');

  const items = db
    .prepare(`
      SELECT
        oi.*,
        p.image_url,
        p.slug
      FROM order_items oi
      LEFT JOIN products p ON p.id = oi.product_id
      WHERE oi.order_id IN (${placeholders})
      ORDER BY oi.id ASC
    `)
    .all(...orderIds);

  const byOrder = new Map();
  for (const item of items) {
    if (!byOrder.has(item.order_id)) {
      byOrder.set(item.order_id, []);
    }
    byOrder.get(item.order_id).push(item);
  }

  return orderRows.map((order) => formatOrder(order, byOrder.get(order.id) || []));
}

function generateOrderNumber() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SHP-${year}-${suffix}`;
}

function createOrder(req, res, next) {
  const db = getDb();
  let inTransaction = false;

  try {
    const shippingName = validateString(req.body.shippingName, 'Full name', { min: 2, max: 100 });
    const shippingAddress = validateString(req.body.shippingAddress, 'Street address', { min: 5, max: 250 });
    const shippingCity = validateString(req.body.shippingCity, 'City', { min: 2, max: 100 });
    const shippingPostal = validateString(req.body.shippingPostal, 'Postal code', { min: 3, max: 20 });
    const shippingPhone = validateString(req.body.shippingPhone, 'Phone number', { min: 6, max: 30 });
    const paymentMethod = String(req.body.paymentMethod || 'demo_card').trim();

    if (!VALID_PAYMENT_METHODS.has(paymentMethod)) {
      throw new AppError(400, 'Invalid payment method. Choose demo_card or demo_cod.');
    }

    db.exec('BEGIN IMMEDIATE');
    inTransaction = true;

    const cartRows = db
      .prepare(`
        SELECT
          ci.product_id,
          ci.quantity,
          p.name,
          p.price_cents,
          p.stock,
          p.is_active
        FROM cart_items ci
        JOIN products p ON p.id = ci.product_id
        WHERE ci.user_id = ?
      `)
      .all(req.user.id);

    if (cartRows.length === 0) {
      throw new AppError(400, 'Your shopping cart is empty.');
    }

    let subtotalCents = 0;
    for (const item of cartRows) {
      if (!item.is_active) {
        throw new AppError(409, `${item.name} is no longer available for purchase.`);
      }
      if (item.stock < item.quantity) {
        throw new AppError(
          409,
          `Insufficient stock for ${item.name}. Available: ${item.stock}, requested: ${item.quantity}.`
        );
      }
      subtotalCents += item.price_cents * item.quantity;
    }

    const shippingCents = calculateShippingCents(subtotalCents);
    const totalCents = subtotalCents + shippingCents;
    const orderNumber = generateOrderNumber();

    const orderInsert = db
      .prepare(`
        INSERT INTO orders (
          order_number, user_id, status, currency,
          subtotal_cents, shipping_cents, total_cents,
          shipping_name, shipping_address, shipping_city, shipping_postal, shipping_phone,
          payment_method
        )
        VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        orderNumber,
        req.user.id,
        STORE_CURRENCY,
        subtotalCents,
        shippingCents,
        totalCents,
        shippingName,
        shippingAddress,
        shippingCity,
        shippingPostal,
        shippingPhone,
        paymentMethod
      );

    const orderId = Number(orderInsert.lastInsertRowid);

    const insertOrderItem = db.prepare(`
      INSERT INTO order_items (
        order_id, product_id, product_name, unit_price_cents, quantity, line_total_cents
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const deductStock = db.prepare(`
      UPDATE products
      SET stock = stock - ?, updated_at = datetime('now')
      WHERE id = ? AND stock >= ?
    `);

    for (const item of cartRows) {
      const lineTotalCents = item.price_cents * item.quantity;
      insertOrderItem.run(
        orderId,
        item.product_id,
        item.name,
        item.price_cents,
        item.quantity,
        lineTotalCents
      );

      const stockResult = deductStock.run(item.quantity, item.product_id, item.quantity);
      if (stockResult.changes === 0) {
        throw new AppError(409, `Stock changed while checking out for ${item.name}. Please retry.`);
      }
    }

    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user.id);

    db.exec('COMMIT');
    inTransaction = false;

    const createdOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    const [formatted] = attachOrderItems(db, [createdOrder]);

    return res.status(201).json({ order: formatted });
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

function listMyOrders(req, res, next) {
  try {
    const db = getDb();
    const orderRows = db
      .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC')
      .all(req.user.id);

    return res.json({ orders: attachOrderItems(db, orderRows) });
  } catch (err) {
    return next(err);
  }
}

function getMyOrder(req, res, next) {
  try {
    const db = getDb();
    const orderId = validatePositiveInt(req.params.id, 'Order ID');
    const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);

    if (!orderRow) {
      throw new AppError(404, 'Order not found.');
    }
    if (orderRow.user_id !== req.user.id && req.user.role !== 'admin') {
      throw new AppError(403, 'You do not have permission to view this order.');
    }

    const [formatted] = attachOrderItems(db, [orderRow]);
    return res.json({ order: formatted });
  } catch (err) {
    return next(err);
  }
}

module.exports = { formatOrder, attachOrderItems, createOrder, listMyOrders, getMyOrder };

