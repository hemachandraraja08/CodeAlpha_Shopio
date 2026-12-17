const bcrypt = require('bcryptjs');
const { getEnvConfig } = require('../config/env');
const { initDb, closeDb } = require('./connection');
const { createSchema } = require('./schema');

const SAMPLE_CATEGORIES = [
  {
    name: 'Audio & Tech',
    slug: 'audio-tech',
    description: 'Wireless headphones, earbuds, and compact studio audio gear.',
  },
  {
    name: 'Workspace Gear',
    slug: 'workspace-gear',
    description: 'Mechanical keyboards, ergonomic mice, and modern desk essentials.',
  },
  {
    name: 'Apparel & Carry',
    slug: 'apparel-carry',
    description: 'Weather-resistant commuter packs, everyday apparel, and travel drinkware.',
  },
  {
    name: 'Smart Home',
    slug: 'smart-home',
    description: 'Intelligent lighting, fast GaN charging, and connected home sensors.',
  },
];

const SAMPLE_PRODUCTS = [
  {
    categorySlug: 'audio-tech',
    name: 'Shopio Pulse ANC Headphones',
    slug: 'pulse-anc-headphones',
    description:
      'Over-ear wireless headphones featuring hybrid active noise cancellation, 45-hour battery life, plush memory-foam cushions, and multipoint Bluetooth 5.4.',
    priceCents: 499900,
    stock: 24,
    imageUrl: '/images/products/pulse-anc-headphones.jpg',
    badge: 'Bestseller',
    rating: 4.9,
  },
  {
    categorySlug: 'audio-tech',
    name: 'Shopio Aero Wireless Earbuds',
    slug: 'aero-wireless-earbuds',
    description:
      'Featherweight true-wireless earbuds with adaptive transparency mode, IPX5 sweat resistance, and a pocket-sized USB-C charging case.',
    priceCents: 249900,
    stock: 40,
    imageUrl: '/images/products/aero-wireless-earbuds.svg',
    badge: 'New',
    rating: 4.7,
  },
  {
    categorySlug: 'audio-tech',
    name: 'Shopio SoundBar Mini Speaker',
    slug: 'soundbar-mini-speaker',
    description:
      'Compact anodized-aluminum desk speaker delivering rich stereo imaging, passive bass radiators, and zero-latency USB-C audio.',
    priceCents: 189900,
    stock: 18,
    imageUrl: '/images/products/soundbar-mini-speaker.svg',
    badge: null,
    rating: 4.6,
  },
  {
    categorySlug: 'workspace-gear',
    name: 'Shopio Tactile Mechanical Keyboard',
    slug: 'tactile-mechanical-keyboard',
    description:
      '75% wireless mechanical keyboard with hot-swappable tactile switches, double-shot PBT keycaps, gasket mount dampening, and subtle warm backlighting.',
    priceCents: 399900,
    stock: 15,
    imageUrl: '/images/products/tactile-mechanical-keyboard.svg',
    badge: 'Bestseller',
    rating: 4.8,
  },
  {
    categorySlug: 'workspace-gear',
    name: 'Shopio Precision Ergonomic Mouse',
    slug: 'precision-ergonomic-mouse',
    description:
      'Sculpted wireless productivity mouse with silent magnetic scroll wheel, 8000 DPI optical tracking on glass, and 70-day battery endurance.',
    priceCents: 199900,
    stock: 32,
    imageUrl: '/images/products/precision-ergonomic-mouse.jpg',
    badge: null,
    rating: 4.7,
  },
  {
    categorySlug: 'workspace-gear',
    name: 'Shopio Dual-Axis Laptop Stand',
    slug: 'dual-axis-laptop-stand',
    description:
      'Machined aluminum riser with dual-hinge height and tilt adjustment, silicone anti-slip pads, and open airflow channel for laptops up to 17 inches.',
    priceCents: 129900,
    stock: 27,
    imageUrl: '/images/products/dual-axis-laptop-stand.svg',
    badge: null,
    rating: 4.6,
  },
  {
    categorySlug: 'apparel-carry',
    name: 'Shopio Meridian Commuter Backpack',
    slug: 'meridian-commuter-backpack',
    description:
      '22L water-repellent ballistic nylon backpack with a suspended 16-inch laptop sleeve, hidden passport pocket, and breathable luggage pass-through.',
    priceCents: 299900,
    stock: 19,
    imageUrl: '/images/products/meridian-commuter-backpack.jpg',
    badge: 'Bestseller',
    rating: 4.8,
  },
  {
    categorySlug: 'apparel-carry',
    name: 'Shopio Navy Core Tech Hoodie',
    slug: 'navy-core-tech-hoodie',
    description:
      'Heavyweight 380gsm organic cotton-blend pullover in deep navy with structured hood, tonal orange bar-tack accents, and zippered pocket.',
    priceCents: 179900,
    stock: 35,
    imageUrl: '/images/products/navy-core-tech-hoodie.jpg',
    badge: 'New',
    rating: 4.7,
  },
  {
    categorySlug: 'apparel-carry',
    name: 'Shopio Insulated Steel Tumbler',
    slug: 'insulated-steel-tumbler',
    description:
      'Double-wall vacuum-insulated 20oz stainless steel tumbler with powder-coated navy finish, leakproof sip lid, and cup-holder tapered base.',
    priceCents: 79900,
    stock: 50,
    imageUrl: '/images/products/insulated-steel-tumbler.svg',
    badge: null,
    rating: 4.5,
  },
  {
    categorySlug: 'smart-home',
    name: 'Shopio Halo LED Desk Lamp',
    slug: 'halo-led-desk-lamp',
    description:
      'Flicker-free architectural task lamp with stepless dimming, 2700K-6500K color temperature dial, and integrated wireless phone charging pad.',
    priceCents: 159900,
    stock: 22,
    imageUrl: '/images/products/halo-led-desk-lamp.jpg',
    badge: 'New',
    rating: 4.8,
  },
  {
    categorySlug: 'smart-home',
    name: 'Shopio Nomad 65W GaN Charger',
    slug: 'nomad-65w-gan-charger',
    description:
      'Ultra-compact 3-port GaN fast charger (2x USB-C PD, 1x USB-A) with foldable prongs capable of powering a laptop, tablet, and phone simultaneously.',
    priceCents: 149900,
    stock: 45,
    imageUrl: '/images/products/nomad-65w-gan-charger.svg',
    badge: null,
    rating: 4.7,
  },
  {
    categorySlug: 'smart-home',
    name: 'Shopio Smart Air Quality Monitor',
    slug: 'smart-air-quality-monitor',
    description:
      'Minimalist desk sensor tracking CO2, PM2.5, temperature, and humidity in real time on a crisp high-contrast e-paper display.',
    priceCents: 269900,
    stock: 12,
    imageUrl: '/images/products/smart-air-quality-monitor.jpg',
    badge: null,
    rating: 4.6,
  },
];

/**
 * Populates categories, sample products, and the initial admin user (if configured in env).
 * Safe to run multiple times (idempotent).
 */
function seedDatabase(db, adminSeed = {}) {
  const insertCategory = db.prepare(`
    INSERT OR IGNORE INTO categories (name, slug, description)
    VALUES (?, ?, ?)
  `);
  const selectCategoryBySlug = db.prepare('SELECT id FROM categories WHERE slug = ?');
  const insertProduct = db.prepare(`
    INSERT OR IGNORE INTO products
      (category_id, name, slug, description, price_cents, currency, stock, image_url, badge, rating, is_active)
    VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, 1)
  `);

  db.exec('BEGIN');
  try {
    for (const cat of SAMPLE_CATEGORIES) {
      insertCategory.run(cat.name, cat.slug, cat.description);
    }

    for (const prod of SAMPLE_PRODUCTS) {
      const catRow = selectCategoryBySlug.get(prod.categorySlug);
      if (catRow) {
        insertProduct.run(
          catRow.id,
          prod.name,
          prod.slug,
          prod.description,
          prod.priceCents,
          prod.stock,
          prod.imageUrl,
          prod.badge,
          prod.rating
        );
      }
    }

    // Seed initial admin only if none exists and env credentials were provided
    const adminCountRow = db
      .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'")
      .get();

    if (adminCountRow.count === 0 && adminSeed.email && adminSeed.password) {
      const existingUser = db
        .prepare('SELECT id FROM users WHERE email = ?')
        .get(adminSeed.email.toLowerCase());

      if (!existingUser) {
        const passwordHash = bcrypt.hashSync(adminSeed.password, 10);
        db.prepare(`
          INSERT INTO users (name, email, password_hash, role)
          VALUES (?, ?, ?, 'admin')
        `).run(adminSeed.name || 'Shopio Admin', adminSeed.email.toLowerCase(), passwordHash);
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Allow running directly via `npm.cmd run seed`
if (require.main === module) {
  const config = getEnvConfig();
  const db = initDb(config.dbPath);
  createSchema(db);
  seedDatabase(db, config.adminSeed);
  console.log('Shopio database schema and seed data applied successfully.');
  closeDb();
}

module.exports = { seedDatabase, SAMPLE_CATEGORIES, SAMPLE_PRODUCTS };
