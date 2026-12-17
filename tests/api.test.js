const test = require('node:test');
const assert = require('node:assert/strict');
const { createTestContext, createHttpClient } = require('./testHelper');

test('Shopio full-stack API & database integration suite', async (t) => {
  const ctx = createTestContext();
  const { server, baseUrl } = await ctx.start();

  t.after(async () => {
    await ctx.cleanup(server);
  });

  const guest = createHttpClient(baseUrl);
  const customer = createHttpClient(baseUrl);
  const admin = createHttpClient(baseUrl);

  let sampleProductId;
  let sampleProductStock;
  let createdOrderId;
  let createdProductId;

  await t.test('Health, categories, and seeded product catalog work', async () => {
    const health = await guest.request('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');

    const cats = await guest.request('/api/categories');
    assert.equal(cats.status, 200);
    assert.equal(cats.data.categories.length, 4);

    const prods = await guest.request('/api/products?sort=price_desc&limit=12');
    assert.equal(prods.status, 200);
    assert.equal(prods.data.products.length, 12);
    assert.ok(prods.data.products[0].priceCents >= prods.data.products[1].priceCents);

    const searchRes = await guest.request('/api/products?search=Headphones');
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.data.products.length, 1);
    assert.equal(searchRes.data.products[0].currency, 'INR');
    assert.equal(searchRes.data.products[0].priceCents, 499900);
    sampleProductId = searchRes.data.products[0].id;
    sampleProductStock = searchRes.data.products[0].stock;

    const detail = await guest.request(`/api/products/${sampleProductId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.product.id, sampleProductId);
    assert.ok(Array.isArray(detail.data.relatedProducts));
  });

  await t.test('Guest cart adds items, enforces stock, and merges on registration', async () => {
    const addRes = await customer.request('/api/cart/items', {
      method: 'POST',
      body: { productId: sampleProductId, quantity: 2 },
    });
    assert.equal(addRes.status, 201);
    assert.equal(addRes.data.itemCount, 2);

    const overStock = await customer.request('/api/cart/items', {
      method: 'POST',
      body: { productId: sampleProductId, quantity: sampleProductStock + 5 },
    });
    assert.equal(overStock.status, 409);

    const regRes = await customer.request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Alex Customer',
        email: 'alex@example.com',
        password: 'StrongPassword123!',
        phone: '555-0101',
      },
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.data.user.role, 'customer');

    // Duplicate email rejected
    const dupRes = await guest.request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Duplicate',
        email: 'alex@example.com',
        password: 'StrongPassword123!',
      },
    });
    assert.equal(dupRes.status, 409);

    // Merged cart persists after registration with INR currency & free shipping (>= ₹1,999)
    const cartAfter = await customer.request('/api/cart');
    assert.equal(cartAfter.status, 200);
    assert.equal(cartAfter.data.currency, 'INR');
    assert.equal(cartAfter.data.itemCount, 2);
    assert.equal(cartAfter.data.shippingCents, 0);

    // Check ₹99 shipping below ₹1,999 on a ₹799 tumbler in guest cart
    const tumblerRes = await guest.request('/api/products/insulated-steel-tumbler');
    assert.equal(tumblerRes.status, 200);
    const guestCart = await guest.request('/api/cart/items', {
      method: 'POST',
      body: { productId: tumblerRes.data.product.id, quantity: 1 },
    });
    assert.equal(guestCart.status, 201);
    assert.equal(guestCart.data.subtotalCents, 79900);
    assert.equal(guestCart.data.shippingCents, 9900);
    assert.equal(guestCart.data.totalCents, 89800);
  });

  await t.test('Profile update & password change work securely', async () => {
    const updateProf = await customer.request('/api/profile', {
      method: 'PUT',
      body: { name: 'Alex Updated', phone: '555-9999', address: '123 Main St' },
    });
    assert.equal(updateProf.status, 200);
    assert.equal(updateProf.data.user.name, 'Alex Updated');

    const badPw = await customer.request('/api/profile/password', {
      method: 'PUT',
      body: { currentPassword: 'WrongPassword', newPassword: 'NewStrongPassword1!' },
    });
    assert.equal(badPw.status, 401);
  });

  await t.test('Demo checkout creates order atomically, deducts stock, and clears cart', async () => {
    const orderRes = await customer.request('/api/orders', {
      method: 'POST',
      body: {
        shippingName: 'Alex Updated',
        shippingAddress: '123 Main St',
        shippingCity: 'Austin',
        shippingPostal: '78701',
        shippingPhone: '555-9999',
        paymentMethod: 'demo_card',
      },
    });
    assert.equal(orderRes.status, 201);
    assert.equal(orderRes.data.order.currency, 'INR');
    assert.match(orderRes.data.order.orderNumber, /^SHP-\d{4}-[A-F0-9]{6}$/);
    assert.equal(orderRes.data.order.items[0].quantity, 2);
    createdOrderId = orderRes.data.order.id;

    // Cart should now be empty
    const cartAfter = await customer.request('/api/cart');
    assert.equal(cartAfter.data.itemCount, 0);

    // Product stock should have decreased by 2
    const prodAfter = await guest.request(`/api/products/${sampleProductId}`);
    assert.equal(prodAfter.data.product.stock, sampleProductStock - 2);

    // Order history lists the created order
    const ordersList = await customer.request('/api/orders');
    assert.equal(ordersList.status, 200);
    assert.equal(ordersList.data.orders.length, 1);
  });

  await t.test('Role-based authorization blocks unauthenticated and customer access to admin APIs', async () => {
    const unauthDash = await guest.request('/api/admin/dashboard');
    assert.equal(unauthDash.status, 401);

    const custDash = await customer.request('/api/admin/dashboard');
    assert.equal(custDash.status, 403);

    const custAdminLogin = await guest.request('/api/auth/admin-login', {
      method: 'POST',
      body: { email: 'alex@example.com', password: 'StrongPassword123!' },
    });
    assert.equal(custAdminLogin.status, 403);
  });

  await t.test('Admin login, product CRUD, safe archiving, and order cancellation stock restore work', async () => {
    const loginRes = await admin.request('/api/auth/admin-login', {
      method: 'POST',
      body: {
        email: ctx.config.adminSeed.email,
        password: ctx.adminPassword,
      },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.user.role, 'admin');

    const dash = await admin.request('/api/admin/dashboard');
    assert.equal(dash.status, 200);
    assert.equal(dash.data.metrics.totalOrders, 1);

    // Create product
    const createProd = await admin.request('/api/admin/products', {
      method: 'POST',
      body: {
        name: 'Shopio Mechanical Wrist Rest',
        categoryId: 2,
        description: 'Walnut ergonomic wrist rest sized for 75% mechanical keyboards.',
        price: 1299,
        stock: 10,
        badge: 'New',
      },
    });
    assert.equal(createProd.status, 201);
    createdProductId = createProd.data.product.id;
    assert.equal(createProd.data.product.priceCents, 129900);
    assert.equal(createProd.data.product.currency, 'INR');

    // Update product
    const updateProd = await admin.request(`/api/admin/products/${createdProductId}`, {
      method: 'PUT',
      body: {
        name: 'Shopio Walnut Wrist Rest',
        categoryId: 2,
        description: 'Updated ergonomic walnut wrist rest with non-slip silicone feet.',
        price: 39.0,
        stock: 14,
        badge: 'Bestseller',
        isActive: true,
      },
    });
    assert.equal(updateProd.status, 200);
    assert.equal(updateProd.data.product.stock, 14);

    // Delete unused product -> hard delete
    const delUnused = await admin.request(`/api/admin/products/${createdProductId}`, {
      method: 'DELETE',
    });
    assert.equal(delUnused.status, 200);
    assert.equal(delUnused.data.deleted, true);

    // Delete ordered product -> safely archived instead of breaking order history
    const delOrdered = await admin.request(`/api/admin/products/${sampleProductId}`, {
      method: 'DELETE',
    });
    assert.equal(delOrdered.status, 200);
    assert.equal(delOrdered.data.archived, true);

    // Cancel order -> restores stock
    const cancelRes = await admin.request(`/api/admin/orders/${createdOrderId}/status`, {
      method: 'PATCH',
      body: { status: 'cancelled' },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.data.order.status, 'cancelled');

    const prodListAdmin = await admin.request('/api/admin/products');
    const restoredProd = prodListAdmin.data.products.find((p) => p.id === sampleProductId);
    assert.equal(restoredProd.stock, sampleProductStock);
  });

  await t.test('Legacy SQLite schema migration preserves pre-existing USD orders', async () => {
    const { DatabaseSync } = require('node:sqlite');
    const { createSchema } = require('../src/db/schema');
    const legacyDb = new DatabaseSync(':memory:');
    legacyDb.exec(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'customer',
        phone TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        slug TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL,
        price_cents INTEGER NOT NULL,
        stock INTEGER NOT NULL DEFAULT 0,
        image_url TEXT NOT NULL,
        badge TEXT DEFAULT NULL,
        rating REAL NOT NULL DEFAULT 4.5,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_number TEXT NOT NULL UNIQUE,
        user_id INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        subtotal_cents INTEGER NOT NULL,
        shipping_cents INTEGER NOT NULL,
        total_cents INTEGER NOT NULL,
        shipping_name TEXT NOT NULL,
        shipping_address TEXT NOT NULL,
        shipping_city TEXT NOT NULL,
        shipping_postal TEXT NOT NULL,
        shipping_phone TEXT NOT NULL,
        payment_method TEXT NOT NULL DEFAULT 'demo_card',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO users (name, email, password_hash) VALUES ('Legacy User', 'legacy@test.com', 'hash');
      INSERT INTO orders (
        order_number, user_id, status, subtotal_cents, shipping_cents, total_cents,
        shipping_name, shipping_address, shipping_city, shipping_postal, shipping_phone
      ) VALUES ('SHP-2026-OLD001', 1, 'pending', 5999, 699, 6698, 'Legacy', 'Addr', 'City', '12345', '5550000');
    `);

    createSchema(legacyDb);
    const migratedOrder = legacyDb.prepare('SELECT order_number, currency, total_cents FROM orders').get();
    assert.equal(migratedOrder.currency, 'USD');
    assert.equal(migratedOrder.total_cents, 6698);
    legacyDb.close();
  });
});

