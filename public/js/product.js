import { apiRequest } from './api.js';
import {
  initShell,
  escapeHtml,
  formatMoney,
  addToCart,
  showToast,
  renderLoadingPanel,
  renderProductCard,
  bindAddToCartButtons,
} from './ui.js';

async function initProductPage() {
  const container = document.getElementById('product-detail-container');
  container.innerHTML = renderLoadingPanel('Loading product details...');

  await initShell('shop');

  const params = new URLSearchParams(window.location.search);
  const idOrSlug = params.get('id');
  const breadcrumbEl = document.getElementById('product-breadcrumb');
  const relatedSection = document.getElementById('related-section');
  const relatedGrid = document.getElementById('related-products-grid');

  if (!idOrSlug) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" aria-hidden="true">!</div>
        <h2>No product specified</h2>
        <p>Browse our catalog to choose a product.</p>
        <a href="/shop.html" class="btn btn-primary">Go to Catalog</a>
      </div>
    `;
    return;
  }

  try {
    const { product, relatedProducts } = await apiRequest(
      `/api/products/${encodeURIComponent(idOrSlug)}`
    );

    document.title = `${product.name} — Shopio`;
    breadcrumbEl.innerHTML = `
      <a href="/index.html">Home</a> <span>/</span>
      <a href="/shop.html?category=${encodeURIComponent(product.categorySlug)}">${escapeHtml(product.categoryName)}</a> <span>/</span>
      <strong style="color:var(--navy-900);">${escapeHtml(product.name)}</strong>
    `;

    const inStock = product.stock > 0;
    const stockBadge = inStock
      ? `<span class="status-pill status-delivered">${product.stock} in stock</span>`
      : '<span class="status-pill status-cancelled">Out of stock</span>';

    container.innerHTML = `
      <section class="card product-detail-grid">
        <div class="detail-image-box">
          <img src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.name)}" />
        </div>
        <div class="detail-info">
          <div style="display:flex;align-items:center;gap:0.6rem;flex-wrap:wrap;">
            <span class="product-cat" style="margin:0;">${escapeHtml(product.categoryName)}</span>
            ${product.badge ? `<span class="badge badge-orange">${escapeHtml(product.badge)}</span>` : ''}
            ${stockBadge}
          </div>
          <h1>${escapeHtml(product.name)}</h1>
          <div style="color:var(--text-muted);font-weight:600;font-size:0.92rem;">
            ★ ${Number(product.rating).toFixed(1)} Customer Rating
          </div>
          <div class="detail-price">${formatMoney(product.priceCents, product.currency)}</div>
          <p style="color:var(--text-secondary);font-size:1rem;margin-bottom:1.75rem;">
            ${escapeHtml(product.description)}
          </p>

          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:1rem;margin-bottom:1.5rem;">
            <div class="qty-control" aria-label="Quantity selector">
              <button type="button" id="qty-minus" aria-label="Decrease quantity" ${inStock ? '' : 'disabled'}>-</button>
              <span id="qty-value">1</span>
              <button type="button" id="qty-plus" aria-label="Increase quantity" ${inStock ? '' : 'disabled'}>+</button>
            </div>
            <button type="button" id="detail-add-btn" class="btn btn-primary" ${inStock ? '' : 'disabled'}>
              ${inStock ? 'Add to Cart' : 'Currently Unavailable'}
            </button>
          </div>

          <div class="alert alert-info" style="margin:0;">
            Free shipping automatically applies on orders of <strong>₹1,999+</strong> (standard shipping ₹99).
          </div>
        </div>
      </section>
    `;

    let selectedQty = 1;
    const qtyValueEl = document.getElementById('qty-value');
    document.getElementById('qty-minus')?.addEventListener('click', () => {
      if (selectedQty > 1) {
        selectedQty -= 1;
        qtyValueEl.textContent = String(selectedQty);
      }
    });
    document.getElementById('qty-plus')?.addEventListener('click', () => {
      if (selectedQty < product.stock) {
        selectedQty += 1;
        qtyValueEl.textContent = String(selectedQty);
      }
    });

    document.getElementById('detail-add-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const original = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Adding...';
      try {
        await addToCart(product.id, selectedQty);
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = original;
      }
    });

    if (relatedProducts && relatedProducts.length > 0) {
      relatedSection.style.display = 'block';
      relatedGrid.innerHTML = relatedProducts.map(renderProductCard).join('');
      bindAddToCartButtons(relatedGrid);
    }
  } catch (err) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" aria-hidden="true">!</div>
        <h2>Product not found</h2>
        <p>${escapeHtml(err.message)}</p>
        <a href="/shop.html" class="btn btn-primary">Return to Catalog</a>
      </div>
    `;
  }
}

initProductPage();
