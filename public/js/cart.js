import { apiRequest } from './api.js';
import {
  initShell,
  escapeHtml,
  formatMoney,
  updateCartBadge,
  renderLoadingPanel,
  showToast,
} from './ui.js';

function renderCart(cart, user) {
  const container = document.getElementById('cart-container');
  const currency = cart.currency || 'INR';
  updateCartBadge(cart.itemCount);

  if (!cart.items || cart.items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" aria-hidden="true">0</div>
        <h2>Your cart is currently empty</h2>
        <p>Explore our latest audio gear, workspace accessories, and backpacks.</p>
        <a href="/shop.html" class="btn btn-primary">Start Shopping</a>
      </div>
    `;
    return;
  }

  const remainingForFreeShipping = Math.max(0, cart.freeShippingThresholdCents - cart.subtotalCents);
  const shippingMsg =
    remainingForFreeShipping === 0
      ? 'You qualify for <strong>FREE shipping</strong>!'
      : `Add <strong>${formatMoney(remainingForFreeShipping, currency)}</strong> more for free shipping (orders ₹1,999+).`;

  const itemsHtml = cart.items
    .map(
      (item) => `
      <div class="cart-item-row" data-product-id="${item.productId}">
        <img class="cart-item-img" src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" />
        <div class="cart-item-info">
          <div class="product-cat" style="margin-bottom:0.15rem;">${escapeHtml(item.categoryName)}</div>
          <a href="/product.html?id=${encodeURIComponent(item.slug)}" style="font-weight:700;color:var(--navy-900);display:inline-block;">
            ${escapeHtml(item.name)}
          </a>
          <div style="font-size:0.86rem;color:var(--text-muted);margin-top:0.2rem;">
            ${formatMoney(item.priceCents, currency)} each &bull; ${item.stock} available
          </div>
        </div>

        <div class="qty-control" aria-label="Quantity for ${escapeHtml(item.name)}">
          <button type="button" class="js-qty-dec" data-id="${item.productId}" data-qty="${item.quantity - 1}" aria-label="Decrease quantity">-</button>
          <span>${item.quantity}</span>
          <button type="button" class="js-qty-inc" data-id="${item.productId}" data-qty="${item.quantity + 1}" ${item.quantity >= item.stock ? 'disabled' : ''} aria-label="Increase quantity">+</button>
        </div>

        <div class="cart-item-actions">
          <div style="font-weight:800;color:var(--navy-900);margin-bottom:0.35rem;">
            ${formatMoney(item.lineTotalCents, currency)}
          </div>
          <button type="button" class="btn btn-danger btn-sm js-remove-item" data-id="${item.productId}">
            Remove
          </button>
        </div>
      </div>
    `
    )
    .join('');

  const checkoutHref = user ? '/checkout.html' : '/login.html?redirect=%2Fcheckout.html';
  const checkoutLabel = user ? 'Proceed to Demo Checkout' : 'Sign In to Checkout';

  container.innerHTML = `
    <div class="cart-layout">
      <section class="card" aria-label="Cart items">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.75rem;padding:1rem 1.25rem;border-bottom:1px solid var(--border-color);">
          <h2 style="margin:0;font-size:1.15rem;color:var(--navy-900);">Items (${cart.itemCount})</h2>
          <button type="button" id="clear-cart-btn" class="btn btn-outline btn-sm">Clear Cart</button>
        </div>
        ${itemsHtml}
      </section>

      <aside class="card summary-card" aria-label="Order summary">
        <h2 style="margin:0 0 1rem;font-size:1.2rem;color:var(--navy-900);">Order Summary</h2>
        <div class="alert alert-info" style="font-size:0.86rem;">${shippingMsg}</div>
        <div class="summary-line">
          <span>Subtotal</span>
          <strong>${formatMoney(cart.subtotalCents, currency)}</strong>
        </div>
        <div class="summary-line">
          <span>Estimated Shipping</span>
          <strong>${cart.shippingCents === 0 ? 'FREE' : formatMoney(cart.shippingCents, currency)}</strong>
        </div>
        <div class="summary-total">
          <span>Total</span>
          <span>${formatMoney(cart.totalCents, currency)}</span>
        </div>
        <p style="font-size:0.8rem;color:var(--text-muted);margin:0.75rem 0 0;">
          Demo store prices in INR (₹). No real payment is charged.
        </p>
        <a href="${checkoutHref}" class="btn btn-primary" style="width:100%;margin-top:1rem;">
          ${checkoutLabel}
        </a>
        <a href="/shop.html" class="btn btn-outline" style="width:100%;margin-top:0.65rem;">
          Continue Shopping
        </a>
      </aside>
    </div>
  `;
}

async function initCartPage() {
  const container = document.getElementById('cart-container');
  container.innerHTML = renderLoadingPanel('Loading your cart...');

  const { user, cart } = await initShell('cart');
  renderCart(cart, user);

  container.addEventListener('click', async (e) => {
    const decBtn = e.target.closest('.js-qty-dec');
    const incBtn = e.target.closest('.js-qty-inc');
    const removeBtn = e.target.closest('.js-remove-item');
    const clearBtn = e.target.closest('#clear-cart-btn');

    try {
      if (decBtn || incBtn) {
        const target = decBtn || incBtn;
        const productId = Number(target.dataset.id);
        const qty = Number(target.dataset.qty);
        const updated = await apiRequest(`/api/cart/items/${productId}`, {
          method: 'PATCH',
          body: { quantity: qty },
        });
        renderCart(updated, user);
      } else if (removeBtn) {
        const productId = Number(removeBtn.dataset.id);
        const updated = await apiRequest(`/api/cart/items/${productId}`, {
          method: 'DELETE',
        });
        showToast('Item removed from cart.', 'success');
        renderCart(updated, user);
      } else if (clearBtn) {
        const updated = await apiRequest('/api/cart', { method: 'DELETE' });
        showToast('Cart cleared.');
        renderCart(updated, user);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

initCartPage();
