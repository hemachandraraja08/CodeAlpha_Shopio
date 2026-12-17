const { getDb } = require('../db/connection');
const { AppError } = require('../middleware/errorHandler');

function formatProduct(row) {
  return {
    id: row.id,
    categoryId: row.category_id,
    categoryName: row.category_name,
    categorySlug: row.category_slug,
    name: row.name,
    slug: row.slug,
    description: row.description,
    priceCents: row.price_cents,
    price: Number((row.price_cents / 100).toFixed(2)),
    currency: row.currency || 'INR',
    stock: row.stock,
    imageUrl: row.image_url,
    badge: row.badge,
    rating: row.rating,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function listCategories(req, res, next) {
  try {
    const db = getDb();
    const categories = db
      .prepare(`
        SELECT
          c.id,
          c.name,
          c.slug,
          c.description,
          COUNT(p.id) AS product_count
        FROM categories c
        LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
        GROUP BY c.id
        ORDER BY c.name ASC
      `)
      .all()
      .map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        description: row.description,
        productCount: row.product_count,
      }));

    return res.json({ categories });
  } catch (err) {
    return next(err);
  }
}

function listProducts(req, res, next) {
  try {
    const db = getDb();
    const conditions = ['p.is_active = 1'];
    const params = [];

    if (req.query.search && String(req.query.search).trim()) {
      const term = `%${String(req.query.search).trim()}%`;
      conditions.push('(p.name LIKE ? OR p.description LIKE ? OR c.name LIKE ?)');
      params.push(term, term, term);
    }

    if (req.query.category && String(req.query.category).trim()) {
      const catVal = String(req.query.category).trim();
      if (/^\d+$/.test(catVal)) {
        conditions.push('p.category_id = ?');
        params.push(Number.parseInt(catVal, 10));
      } else {
        conditions.push('c.slug = ?');
        params.push(catVal);
      }
    }

    if (req.query.minPrice !== undefined && req.query.minPrice !== '') {
      const minNum = Number(req.query.minPrice);
      if (Number.isFinite(minNum) && minNum >= 0) {
        conditions.push('p.price_cents >= ?');
        params.push(Math.round(minNum * 100));
      }
    }

    if (req.query.maxPrice !== undefined && req.query.maxPrice !== '') {
      const maxNum = Number(req.query.maxPrice);
      if (Number.isFinite(maxNum) && maxNum >= 0) {
        conditions.push('p.price_cents <= ?');
        params.push(Math.round(maxNum * 100));
      }
    }

    if (req.query.inStock === 'true') {
      conditions.push('p.stock > 0');
    }

    if (req.query.badge && String(req.query.badge).trim()) {
      conditions.push('p.badge = ?');
      params.push(String(req.query.badge).trim());
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const sortMap = {
      newest: 'p.created_at DESC, p.id DESC',
      price_asc: 'p.price_cents ASC, p.id ASC',
      price_desc: 'p.price_cents DESC, p.id DESC',
      rating: 'p.rating DESC, p.id DESC',
    };
    const orderBy = sortMap[req.query.sort] || 'p.id ASC';

    const page = Math.max(1, Number.parseInt(req.query.page || '1', 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit || '12', 10) || 12));
    const offset = (page - 1) * limit;

    const countRow = db
      .prepare(`
        SELECT COUNT(*) AS total
        FROM products p
        JOIN categories c ON c.id = p.category_id
        ${whereClause}
      `)
      .get(...params);

    const rows = db
      .prepare(`
        SELECT p.*, c.name AS category_name, c.slug AS category_slug
        FROM products p
        JOIN categories c ON c.id = p.category_id
        ${whereClause}
        ORDER BY ${orderBy}
        LIMIT ? OFFSET ?
      `)
      .all(...params, limit, offset);

    return res.json({
      products: rows.map(formatProduct),
      pagination: {
        page,
        limit,
        total: countRow.total,
        totalPages: Math.max(1, Math.ceil(countRow.total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
}

function getProduct(req, res, next) {
  try {
    const db = getDb();
    const idOrSlug = String(req.params.id).trim();
    const isNumeric = /^\d+$/.test(idOrSlug);

    const row = db
      .prepare(`
        SELECT p.*, c.name AS category_name, c.slug AS category_slug
        FROM products p
        JOIN categories c ON c.id = p.category_id
        WHERE p.is_active = 1 AND ${isNumeric ? 'p.id = ?' : 'p.slug = ?'}
      `)
      .get(isNumeric ? Number.parseInt(idOrSlug, 10) : idOrSlug);

    if (!row) {
      throw new AppError(404, 'Product not found.');
    }

    const relatedRows = db
      .prepare(`
        SELECT p.*, c.name AS category_name, c.slug AS category_slug
        FROM products p
        JOIN categories c ON c.id = p.category_id
        WHERE p.is_active = 1 AND p.category_id = ? AND p.id != ?
        ORDER BY p.rating DESC, p.id ASC
        LIMIT 4
      `)
      .all(row.category_id, row.id);

    return res.json({
      product: formatProduct(row),
      relatedProducts: relatedRows.map(formatProduct),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { formatProduct, listCategories, listProducts, getProduct };

