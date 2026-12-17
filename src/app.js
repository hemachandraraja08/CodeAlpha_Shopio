const path = require('node:path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const { initDb } = require('./db/connection');
const { createSchema } = require('./db/schema');
const { seedDatabase } = require('./db/seed');
const { SqliteSessionStore } = require('./db/sessionStore');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const productController = require('./controllers/productController');
const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes');
const userRoutes = require('./routes/userRoutes');
const adminRoutes = require('./routes/adminRoutes');

function createApp(config) {
  const db = initDb(config.dbPath);
  createSchema(db);

  // Auto-seed sample catalog and initial admin if catalog is empty
  const catCount = db.prepare('SELECT COUNT(*) AS count FROM categories').get().count;
  if (catCount === 0) {
    seedDatabase(db, config.adminSeed);
  }

  const app = express();
  const sessionStore = new SqliteSessionStore(db);

  if (config.isProduction) {
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:'],
          scriptSrc: ["'self'"],
        },
      },
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));

  app.use(
    session({
      name: 'shopio.sid',
      secret: config.sessionSecret,
      store: sessionStore,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.isProduction,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      },
    })
  );

  app.use(express.static(path.join(process.cwd(), 'public')));

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'shopio' });
  });

  // REST API routes
  app.use('/api/auth', authRoutes);
  app.get('/api/categories', productController.listCategories);
  app.use('/api/products', productRoutes);
  app.use('/api/cart', cartRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/profile', userRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  app.locals.sessionStore = sessionStore;
  return app;
}

module.exports = { createApp };

