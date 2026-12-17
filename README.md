# Shopio — Full-Stack E-Commerce Store

**Shopio** is a full-stack e-commerce web application built for the **CodeAlpha Full Stack Development Internship**. It combines a responsive Navy, White & Orange storefront in HTML5, CSS3, and Vanilla JavaScript with a Node.js, Express.js, and SQLite (`node:sqlite`) backend.

> **Demo Storefront Notice:** Shopio is an educational/internship project using simulated Indian Rupee (**INR / ₹**) checkout flows. No real payment cards, UPI gateways, or financial transactions are processed.

---

## Key Features

### Customer Storefront
- **Home Page (`/`):** Brand hero showcase, category cards, top-rated featured products, and shipping highlights.
- **Catalog (`/shop.html`):** Keyword search, category filter, INR min/max price filter, in-stock toggle, sorting, and pagination.
- **Product Detail (`/product.html`):** High-res product preview, stock indicator, rating, quantity selector, and related items.
- **Shopping Cart (`/cart.html`):** Persistent guest & user cart, quantity `+/-` controls, free shipping at **₹1,999+** (**₹99** standard shipping below ₹1,999), and automatic guest-cart merge on login/register.
- **Demo Checkout & Confirmation (`/checkout.html`):** Shipping validation, simulated Card/UPI or Cash on Delivery payment, atomic SQLite stock deduction, and an itemized Order Confirmation summary with Order ID & Print Receipt.
- **Order History & Profile (`/orders.html`, `/profile.html`):** Itemized receipts preserving each order's currency (`INR` / legacy `USD`), delivery status badges, profile editing, and password updates.

### Admin Portal
- **Role-Protected Admin Login (`/admin-login.html`) & Dashboard (`/admin.html`):** Requires an account with `role = 'admin'`.
- **KPI Metrics:** INR revenue summary, total & pending orders, low-stock alerts (`<= 5`), and customer/product counts.
- **Product & Inventory Management:** Add, edit, and safely delete products (products linked to past orders are archived via `is_active = 0` so order receipts stay intact).
- **Order Management:** Filter orders by status and advance fulfillment (`pending` -> `processing` -> `shipped` -> `delivered` / `cancelled`, automatically restoring stock if cancelled).

---

## Technology Stack

- **Frontend:** HTML5, CSS3 (`Plus Jakarta Sans` & `Inter`), Vanilla JavaScript (ES Modules)
- **Backend:** Node.js (`v26+`), Express.js (`^4.21.2`), `express-session`, `bcryptjs`, `dotenv`, `helmet`
- **Database:** SQLite via Node.js built-in `node:sqlite` (`DatabaseSync`) + custom persistent `SqliteSessionStore`
- **Testing:** Node.js built-in `node:test` and `node:assert/strict`

---

## Architecture Overview

Shopio follows a clean **3-tier MVC-inspired architecture** where the frontend, REST API, and database layers each have clear responsibilities:

1. **Frontend Layer (`public/`):**
   - Pure HTML5, CSS3, and ES-module Vanilla JavaScript (`public/js/`).
   - Shared UI shell (`public/js/ui.js`) renders navigation, live search, cart badge count, toast alerts, and INR/USD formatting (`Intl.NumberFormat`).
   - Centralized API wrapper (`public/js/api.js`) communicates with Express endpoints using session cookies (`credentials: 'same-origin'`).
2. **Backend API & Security Layer (`src/`):**
   - **Routing (`src/routes/`):** Maps REST endpoints (`/api/auth`, `/api/products`, `/api/cart`, `/api/orders`, `/api/profile`, `/api/admin`) to controllers.
   - **Middleware (`src/middleware/`):** Enforces `requireAuth` (logged-in session), `requireAdmin` (role check), input validation (`validate.js`), HTTP security headers (`helmet`), and centralized JSON error formatting (`errorHandler.js`).
   - **Controllers (`src/controllers/`):** Executes business rules, password hashing (`bcryptjs`), guest-to-user cart merging, and atomic SQLite checkout transactions (`BEGIN IMMEDIATE ... COMMIT`).
3. **Persistence Layer (`src/db/`):**
   - Uses Node.js built-in `node:sqlite` (`DatabaseSync`) with foreign keys and WAL mode enabled.
   - `express-session` persists login sessions and guest cart IDs in the SQLite `sessions` table via `SqliteSessionStore`.

---

## Folder Structure

```text
CodeAlpha_Shopio/
├── .env.example                 # Template for environment variables (no secrets)
├── .gitignore                   # Excludes node_modules/, .env, and SQLite DB files
├── package.json                 # Scripts (start, dev, seed, test) and dependencies
├── README.md                    # Documentation
├── data/                        # Created automatically at runtime; stores shopio.db
├── src/
│   ├── app.js                   # Express app setup (Helmet, sessions, static, API, errors)
│   ├── server.js                # Entry point & graceful shutdown
│   ├── config/
│   │   └── env.js               # Validates required environment variables
│   ├── db/
│   │   ├── connection.js        # SQLite DatabaseSync connection (FKs + WAL enabled)
│   │   ├── schema.js            # Creates tables & safely migrates legacy currency columns
│   │   ├── seed.js              # Seeds 4 categories, 12 INR products, and initial admin
│   │   └── sessionStore.js      # Custom SQLite session store for express-session
│   ├── middleware/
│   │   ├── auth.js              # requireAuth and requireAdmin middleware
│   │   ├── validate.js          # Input validation & slug helpers
│   │   └── errorHandler.js      # AppError, 404, and JSON error middleware
│   ├── routes/                  # Express routers
│   └── controllers/             # Business logic & SQLite transactions
├── public/                      # Static frontend (HTML5, CSS3, Vanilla JS, SVG/JPG assets)
│   ├── css/                     # variables.css, base.css, pages.css, responsive.css
│   ├── js/                      # api.js, ui.js, and page modules
│   ├── images/                  # logo.svg, logo-light.svg, favicon.svg, products/
│   └── *.html                   # Customer and Admin pages
└── tests/
    ├── testHelper.js            # Isolated temporary SQLite test server + cookie client
    └── api.test.js              # Full-stack API & database integration tests
```

---

## Installation & Setup (Windows)

Use Command Prompt or `npm.cmd` in PowerShell (without modifying PowerShell execution policies):

1. **Install dependencies:**
   ```cmd
   npm.cmd install
   ```

2. **Create `.env` from `.env.example`:**
   ```cmd
   copy .env.example .env
   ```
   Open `.env` and set strong values for `SESSION_SECRET` (at least 16 characters) and `ADMIN_PASSWORD`. Never commit `.env`.

3. **Initialize & seed the database:**
   ```cmd
   npm.cmd run seed
   ```
   *(Fresh installations also auto-create tables and seed the 12 INR demo products + admin account on first server startup if the catalog is empty.)*

4. **Start the application:**
   ```cmd
   npm.cmd run dev
   ```
   Visit **http://localhost:3000** for the storefront and **http://localhost:3000/admin-login.html** for the Admin portal.

---

## Database Setup & Currency Model

- Monetary values are stored as integers in minor units (`price_cents`: paise for `INR` where `₹4,999` = `499900`, or cents for legacy `USD` orders).
- `orders.currency` and `products.currency` track each record's currency explicitly (`INR` for all new products and orders; pre-existing legacy orders default to `USD` during schema migration so historical totals never lose meaning).
- Free shipping threshold: **₹1,999+** (`199900` paise); standard shipping below ₹1,999: **₹99** (`9900` paise).

---

## REST API Documentation

### Authentication (`/api/auth`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Registers a customer (`name`, `email`, `password`, optional `phone`, `address`), merges guest cart. |
| `POST` | `/api/auth/login` | Public | Logs in customer (`email`, `password`), regenerates session, merges guest cart. |
| `POST` | `/api/auth/admin-login` | Public | Logs in administrator (enforces `role === 'admin'`). |
| `POST` | `/api/auth/logout` | Authenticated | Destroys session and clears cookie. |
| `GET` | `/api/auth/me` | Public | Returns current logged-in user or `{ user: null }`. |

### Catalog (`/api/categories`, `/api/products`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/categories` | Public | Lists categories with active product counts. |
| `GET` | `/api/products` | Public | Query params: `search`, `category`, `minPrice`, `maxPrice`, `inStock`, `badge`, `sort` (`newest`, `price_asc`, `price_desc`, `rating`), `page`, `limit`. |
| `GET` | `/api/products/:id` | Public | Returns one product by numeric ID or slug, plus `relatedProducts`. |

### Shopping Cart (`/api/cart`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/cart` | Public / User | Returns cart items, `itemCount`, `subtotalCents`, `shippingCents`, `totalCents`, `currency`. |
| `POST` | `/api/cart/items` | Public / User | Adds `{ productId, quantity }` while validating stock. |
| `PATCH` | `/api/cart/items/:productId` | Public / User | Updates item `{ quantity }` (removes if `0`). |
| `DELETE` | `/api/cart/items/:productId` | Public / User | Removes item from cart. |
| `DELETE` | `/api/cart` | Public / User | Empties the cart. |

### Orders & Profile (`/api/orders`, `/api/profile`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/orders` | Customer/User | Atomic demo checkout (`shippingName`, `shippingAddress`, `shippingCity`, `shippingPostal`, `shippingPhone`, `paymentMethod`). |
| `GET` | `/api/orders` | Customer/User | Lists authenticated user's order history. |
| `GET` | `/api/orders/:id` | Customer/User | Returns one order owned by the authenticated user. |
| `GET` | `/api/profile` | Authenticated | Returns user profile. |
| `PUT` | `/api/profile` | Authenticated | Updates `name`, `phone`, `address`. |
| `PUT` | `/api/profile/password` | Authenticated | Changes password after verifying `currentPassword`. |

### Admin (`/api/admin`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/dashboard` | Admin | Returns INR KPI metrics, low-stock items, and recent orders. |
| `GET` | `/api/admin/products` | Admin | Lists all active and archived products. |
| `POST` | `/api/admin/products` | Admin | Creates a product (`name`, `categoryId`, `description`, `price`/`priceCents`, `stock`, `imageUrl`, `badge`). |
| `PUT` | `/api/admin/products/:id` | Admin | Updates product fields and `isActive`. |
| `DELETE` | `/api/admin/products/:id` | Admin | Hard-deletes unused products or archives ordered products (`is_active = 0`). |
| `GET` | `/api/admin/orders` | Admin | Lists all orders (optional `?status=` filter). |
| `PATCH` | `/api/admin/orders/:id/status` | Admin | Updates order status; restores stock if set to `cancelled`. |

---

## Running Regression Tests

```cmd
npm.cmd test
```

Tests run against an isolated temporary SQLite database in the OS temp folder so your `data/shopio.db` records are never modified by tests.
