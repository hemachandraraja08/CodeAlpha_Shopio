import { apiRequest } from './api.js';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Formats integer minor units (paise for INR, cents for USD) accurately.
 */
export function formatMoney(minorUnits, currency = 'INR') {
  const amount = Number(minorUnits || 0) / 100;
  const code = currency === 'USD' ? 'USD' : 'INR';
  const locale = code === 'USD' ? 'en-US' : 'en-IN';
  const hasFraction = Math.round(Number(minorUnits || 0)) % 100 !== 0;

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: code,
    minimumFractionDigits: code === 'USD' ? 2 : hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(isoStr) {
  if (!isoStr) return '';
  const date = new Date(isoStr.includes('T') ? isoStr : `${isoStr}Z`);
  if (Number.isNaN(date.getTime())) return isoStr;
  return date.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function renderLoadingPanel(label = 'Loading...') {
  return `
    <div class="loading-panel" role="status" aria-live="polite">
      <div class="loading-spinner" aria-hidden="true"></div>
      <span>${escapeHtml(label)}</span>
    </div>
  `;
}

export function renderProductSkeletons(count = 4) {
  return Array.from({ length: count })
    .map(
      () => `
      <div class="skeleton-card" aria-hidden="true">
        <div class="skeleton-box" style="aspect-ratio:1/1;"></div>
        <div style="padding:1rem;">
          <div class="skeleton-box" style="height:12px;width:42%;border-radius:6px;margin-bottom:0.6rem;"></div>
          <div class="skeleton-box" style="height:18px;width:85%;border-radius:6px;margin-bottom:0.75rem;"></div>
          <div class="skeleton-box" style="height:32px;width:100%;border-radius:8px;"></div>
        </div>
      </div>
    `
    )
    .join('');
}

function ensureToastContainer() {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    container.setAttribute('aria-live', 'polite');
    container.setAttribute('role', 'status');
    document.body.appendChild(container);
  }
  return container;
}

export function showToast(message, type = 'info') {
  const container = ensureToastContainer();
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'toast-error' : type === 'success' ? 'toast-success' : ''}`;

  const textSpan = document.createElement('span');
  textSpan.textContent = message;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'toast-close';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.innerHTML = '&times;';
  closeBtn.addEventListener('click', () => toast.remove());

  toast.append(textSpan, closeBtn);
  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3800);
}

export function updateCartBadge(count) {
  const badge = document.getElementById('nav-cart-count');
  if (badge) {
    badge.textContent = String(count || 0);
  }
}

export async function refreshCartBadge() {
  try {
    const cart = await apiRequest('/api/cart');
    updateCartBadge(cart.itemCount);
    return cart;
  } catch {
    return null;
  }
}

export async function addToCart(productId, quantity = 1) {
  const cart = await apiRequest('/api/cart/items', {
    method: 'POST',
    body: { productId, quantity },
  });
  updateCartBadge(cart.itemCount);
  showToast('Added to your Shopio cart.', 'success');
  return cart;
}

export function renderProductCard(product) {
  const inStock = product.stock > 0;
  const currency = product.currency || 'INR';
  const badgeHtml = product.badge
    ? `<span class="badge ${product.badge === 'Bestseller' ? 'badge-navy' : 'badge-orange'}">${escapeHtml(product.badge)}</span>`
    : '';
  const stockLabel = inStock
    ? product.stock <= 5
      ? `<span style="color:var(--warning-text);font-weight:700;">Only ${product.stock} left</span>`
      : '<span>In stock</span>'
    : '<span style="color:var(--danger-text);font-weight:700;">Out of stock</span>';

  return `
    <article class="product-card" data-product-id="${product.id}">
      <a class="product-thumb" href="/product.html?id=${encodeURIComponent(product.slug)}">
        <img src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.name)}" loading="lazy" />
        <div class="product-badge-wrap">${badgeHtml}</div>
      </a>
      <div class="product-body">
        <div class="product-cat">${escapeHtml(product.categoryName)}</div>
        <h3 class="product-title">
          <a href="/product.html?id=${encodeURIComponent(product.slug)}">${escapeHtml(product.name)}</a>
        </h3>
        <div class="product-meta">
          <span>★ ${Number(product.rating).toFixed(1)}</span>
          ${stockLabel}
        </div>
        <div class="product-footer">
          <span class="product-price">${formatMoney(product.priceCents, currency)}</span>
          <button
            type="button"
            class="btn btn-primary btn-sm js-add-to-cart"
            data-product-id="${product.id}"
            ${inStock ? '' : 'disabled'}
          >
            ${inStock ? 'Add to Cart' : 'Sold Out'}
          </button>
        </div>
      </div>
    </article>
  `;
}

export function bindAddToCartButtons(rootEl) {
  if (!rootEl) return;
  rootEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('.js-add-to-cart');
    if (!btn) return;
    const productId = Number(btn.dataset.productId);
    if (!productId) return;

    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Adding...';
    try {
      await addToCart(productId, 1);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = originalText;
    }
  });
}

/**
 * Renders shared header, footer, search bar, auth links, and live cart badge.
 * Returns { user, cart }.
 */
export async function initShell(activeNav = '') {
  const headerEl = document.getElementById('site-header');
  const footerEl = document.getElementById('site-footer');

  let user = null;
  let cart = { itemCount: 0 };

  try {
    const [meRes, cartRes] = await Promise.all([
      apiRequest('/api/auth/me'),
      apiRequest('/api/cart'),
    ]);
    user = meRes.user;
    cart = cartRes;
  } catch {
    // Keep defaults if offline or first load
  }

  if (headerEl) {
    const params = new URLSearchParams(window.location.search);
    const currentSearch = params.get('search') || '';

    const authLinksHtml = user
      ? `
        <li><a class="nav-link ${activeNav === 'orders' ? 'active' : ''}" href="/orders.html">Orders</a></li>
        <li><a class="nav-link ${activeNav === 'profile' ? 'active' : ''}" href="/profile.html">${escapeHtml(user.name.split(' ')[0])}</a></li>
        ${user.role === 'admin' ? `<li><a class="nav-link ${activeNav === 'admin' ? 'active' : ''}" href="/admin.html">Admin</a></li>` : ''}
        <li><button type="button" id="nav-logout-btn" class="nav-link" style="background:none;border:none;cursor:pointer;text-align:left;">Logout</button></li>
      `
      : `
        <li><a class="nav-link ${activeNav === 'login' ? 'active' : ''}" href="/login.html">Login</a></li>
        <li><a class="nav-link ${activeNav === 'register' ? 'active' : ''}" href="/register.html">Register</a></li>
      `;

    headerEl.innerHTML = `
      <a class="skip-link" href="#main-content">Skip to main content</a>
      <div class="promo-strip">
        Free shipping across India on orders over <strong>₹1,999</strong> &bull; Demo Checkout (No Real Payments)
      </div>
      <header class="site-header">
        <div class="container nav-bar">
          <a class="brand-link" href="/index.html" aria-label="Shopio Home">
            <img class="brand-logo" src="/images/logo.svg" alt="Shopio" />
          </a>

          <form class="nav-search" id="nav-search-form" role="search">
            <label for="nav-search-input" class="sr-only">Search products</label>
            <input
              id="nav-search-input"
              type="search"
              placeholder="Search headphones, keyboards, backpacks..."
              value="${escapeHtml(currentSearch)}"
            />
            <button type="submit">Search</button>
          </form>

          <nav aria-label="Primary navigation">
            <ul class="nav-links" id="nav-links-menu">
              <li><a class="nav-link ${activeNav === 'home' ? 'active' : ''}" href="/index.html">Home</a></li>
              <li><a class="nav-link ${activeNav === 'shop' ? 'active' : ''}" href="/shop.html">Shop</a></li>
              ${authLinksHtml}
            </ul>
          </nav>

          <div class="nav-actions">
            <a class="cart-pill" href="/cart.html" aria-label="Shopping cart">
              <span>Cart</span>
              <span class="cart-badge" id="nav-cart-count">${cart.itemCount || 0}</span>
            </a>
            <button
              type="button"
              class="mobile-menu-btn"
              id="mobile-menu-toggle"
              aria-expanded="false"
              aria-controls="nav-links-menu"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
              </svg>
              <span>Menu</span>
            </button>
          </div>
        </div>
      </header>
    `;

    const searchForm = document.getElementById('nav-search-form');
    searchForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = document.getElementById('nav-search-input').value.trim();
      window.location.href = q ? `/shop.html?search=${encodeURIComponent(q)}` : '/shop.html';
    });

    const mobileBtn = document.getElementById('mobile-menu-toggle');
    const navMenu = document.getElementById('nav-links-menu');
    mobileBtn?.addEventListener('click', () => {
      const isOpen = navMenu.classList.toggle('open');
      mobileBtn.setAttribute('aria-expanded', String(isOpen));
      const labelSpan = mobileBtn.querySelector('span');
      if (labelSpan) labelSpan.textContent = isOpen ? 'Close' : 'Menu';
    });

    const logoutBtn = document.getElementById('nav-logout-btn');
    logoutBtn?.addEventListener('click', async () => {
      try {
        await apiRequest('/api/auth/logout', { method: 'POST' });
        window.location.href = '/index.html';
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  if (footerEl) {
    footerEl.innerHTML = `
      <footer class="site-footer">
        <div class="container">
          <div class="footer-grid">
            <div>
              <img src="/images/logo-light.svg" alt="Shopio" style="height:34px;width:auto;margin-bottom:0.75rem;" />
              <p style="max-width:340px;font-size:0.9rem;color:#94a3b8;margin:0;">
                Thoughtfully engineered audio, workspace gear, and everyday carry designed for modern creators.
              </p>
              <span class="footer-demo-pill">Demo Storefront &bull; No Real Payments Charged</span>
            </div>
            <div class="footer-col">
              <h3>Storefront</h3>
              <ul>
                <li><a href="/shop.html">All Products</a></li>
                <li><a href="/shop.html?category=audio-tech">Audio &amp; Tech</a></li>
                <li><a href="/shop.html?category=workspace-gear">Workspace Gear</a></li>
                <li><a href="/shop.html?category=apparel-carry">Apparel &amp; Carry</a></li>
                <li><a href="/shop.html?category=smart-home">Smart Home</a></li>
              </ul>
            </div>
            <div class="footer-col">
              <h3>Account</h3>
              <ul>
                <li><a href="/login.html">Customer Login</a></li>
                <li><a href="/register.html">Create Account</a></li>
                <li><a href="/orders.html">Order History</a></li>
                <li><a href="/profile.html">My Profile</a></li>
              </ul>
            </div>
            <div class="footer-col">
              <h3>Store &amp; Admin</h3>
              <ul>
                <li><a href="/cart.html">Shopping Cart</a></li>
                <li><a href="/checkout.html">Demo Checkout</a></li>
                <li><a href="/admin-login.html">Admin Portal</a></li>
              </ul>
            </div>
          </div>
          <div class="footer-bottom">
            <span>&copy; ${new Date().getFullYear()} Shopio. Built for the CodeAlpha Full Stack Development Internship.</span>
            <span>INR (₹) Store &bull; Express + SQLite + Vanilla JS</span>
          </div>
        </div>
      </footer>
    `;
  }

  return { user, cart };
}
