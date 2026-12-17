import { apiRequest } from './api.js';
import {
  initShell,
  escapeHtml,
  formatMoney,
  renderProductCard,
  renderProductSkeletons,
  bindAddToCartButtons,
} from './ui.js';

async function loadHomePage() {
  const heroShowcaseEl = document.getElementById('hero-showcase');
  const categoriesEl = document.getElementById('home-categories');
  const featuredEl = document.getElementById('home-featured-products');

  if (featuredEl) {
    featuredEl.innerHTML = renderProductSkeletons(8);
  }

  await initShell('home');

  try {
    const [catData, prodData] = await Promise.all([
      apiRequest('/api/categories'),
      apiRequest('/api/products?sort=rating&limit=8'),
    ]);

    const products = prodData.products || [];
    const heroItems = products.slice(0, 4);

    if (heroShowcaseEl) {
      heroShowcaseEl.innerHTML = heroItems
        .map(
          (item) => `
          <a href="/product.html?id=${encodeURIComponent(item.slug)}" class="hero-mini-card">
            <img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" />
            <div class="name">${escapeHtml(item.name)}</div>
            <div class="price">${formatMoney(item.priceCents, item.currency)}</div>
          </a>
        `
        )
        .join('');
    }

    if (categoriesEl) {
      categoriesEl.innerHTML = (catData.categories || [])
        .map(
          (cat) => `
          <a class="category-card" href="/shop.html?category=${encodeURIComponent(cat.slug)}">
            <h3>${escapeHtml(cat.name)}</h3>
            <p>${escapeHtml(cat.description)}</p>
            <span class="category-count">${cat.productCount} products &rarr;</span>
          </a>
        `
        )
        .join('');
    }

    if (featuredEl) {
      featuredEl.innerHTML = products.map(renderProductCard).join('');
      bindAddToCartButtons(featuredEl);
    }
  } catch (err) {
    if (featuredEl) {
      featuredEl.innerHTML = `
        <div class="alert alert-error" style="grid-column:1 / -1;" role="alert">
          Unable to load featured products: ${escapeHtml(err.message)}
        </div>
      `;
    }
  }
}

loadHomePage();
