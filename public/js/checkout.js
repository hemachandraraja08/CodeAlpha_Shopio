import { apiRequest } from './api.js';
import {
  initShell,
  escapeHtml,
  formatMoney,
  formatDate,
  updateCartBadge,
  renderLoadingPanel,
  showToast,
} from './ui.js';

function renderOrderConfirmation(order) {
  const currency = order.currency || 'INR';
  const paymentLabel =
    order.paymentMethod === 'demo_cod'
      ? 'Demo Cash on Delivery'
      : 'Demo Card Payment (Simulated)';

  const itemsRowsHtml = order.items
    .map(
      (item) => `
      <div class="order-item-line" style="padding:0.55rem 0;border-bottom:1px solid var(--border-color);">
        <div>
          <strong style="color:var(--navy-900);">${escapeHtml(item.productName)}</strong>
          <div style="font-size:0.82rem;color:var(--text-muted);">
            Qty: ${item.quantity} &times; ${formatMoney(item.unitPriceCents, currency)}
          </div>
        </div>
        <strong style="color:var(--navy-900);">${formatMoney(item.lineTotalCents, currency)}</strong>
      </div>
    `
    )
    .join('');

  return `
    <section class="card confirmation-card" aria-labelledby="confirm-heading">
      <div style="text-align:center;">
        <span class="status-pill status-delivered" style="margin-bottom:0.75rem;">Demo Order Confirmed</span>
        <h2 id="confirm-heading" style="margin:0 0 0.45rem;color:var(--navy-900);font-size:1.65rem;">
          Thank you, ${escapeHtml(order.shippingName)}!
        </h2>
        <p style="margin:0;color:var(--text-secondary);">
          Your demo order has been saved to SQLite and stock inventory has been updated.
        </p>
      </div>

      <div class="confirmation-meta-grid">
        <div>
          <div style="font-size:0.78rem;color:var(--text-muted);text-transform:uppercase;font-weight:700;">Order Number</div>
          <strong style="color:var(--navy-900);font-size:1.05rem;">${escapeHtml(order.orderNumber)}</strong>
        </div>
        <div>
          <div style="font-size:0.78rem;color:var(--text-muted);text-transform:uppercase;font-weight:700;">Order ID &amp; Date</div>
          <strong style="color:var(--navy-900);">#${order.id} &bull; ${formatDate(order.createdAt)}</strong>
        </div>
        <div>
          <div style="font-size:0.78rem;color:var(--text-muted);text-transform:uppercase;font-weight:700;">Payment Mode</div>
          <strong style="color:var(--navy-900);">${paymentLabel}</strong>
        </div>
        <div>
          <div style="font-size:0.78rem;color:var(--text-muted);text-transform:uppercase;font-weight:700;">Status</div>
          <span class="status-pill status-${escapeHtml(order.status)}">${escapeHtml(order.status)}</span>
        </div>
        <div style="grid-column:1 / -1;">
          <div style="font-size:0.78rem;color:var(--text-muted);text-transform:uppercase;font-weight:700;">Shipping Address</div>
          <span>
            ${escapeHtml(order.shippingName)}, ${escapeHtml(order.shippingAddress)},
            ${escapeHtml(order.shippingCity)} - ${escapeHtml(order.shippingPostal)} (${escapeHtml(order.shippingPhone)})
          </span>
        </div>
      </div>

      <h3 style="margin:0 0 0.5rem;color:var(--navy-900);font-size:1.05rem;">Order Summary</h3>
      <div>${itemsRowsHtml}</div>

      <div style="margin-top:0.9rem;">
        <div class="summary-line">
          <span>Subtotal</span>
          <strong>${formatMoney(order.subtotalCents, currency)}</strong>
        </div>
        <div class="summary-line">
          <span>Shipping</span>
          <strong>${order.shippingCents === 0 ? 'FREE' : formatMoney(order.shippingCents, currency)}</strong>
        </div>
        <div class="summary-total">
          <span>Total Paid (Demo)</span>
          <span>${formatMoney(order.totalCents, currency)}</span>
        </div>
      </div>

      <div class="alert alert-info" style="margin-top:1.15rem;font-size:0.86rem;">
        <strong>Demo Notice:</strong> This is a simulated order confirmation for educational demonstration. No real payment was processed.
      </div>

      <div style="display:flex;justify-content:center;gap:0.75rem;flex-wrap:wrap;margin-top:1.25rem;">
        <a href="/orders.html" class="btn btn-primary">View Order History</a>
        <a href="/shop.html" class="btn btn-outline">Continue Shopping</a>
        <button type="button" id="print-receipt-btn" class="btn btn-navy">Print Receipt</button>
      </div>
    </section>
  `;
}

async function initCheckoutPage() {
  const container = document.getElementById('checkout-container');
  container.innerHTML = renderLoadingPanel('Preparing demo checkout...');

  const { user, cart } = await initShell('cart');
  const currency = cart.currency || 'INR';

  if (!user) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" aria-hidden="true">!</div>
        <h2>Sign in to complete your order</h2>
        <p>Your cart items stay saved while you sign in or create an account.</p>
        <div style="display:flex;justify-content:center;gap:0.75rem;flex-wrap:wrap;">
          <a href="/login.html?redirect=%2Fcheckout.html" class="btn btn-primary">Customer Login</a>
          <a href="/register.html?redirect=%2Fcheckout.html" class="btn btn-outline">Create Account</a>
        </div>
      </div>
    `;
    return;
  }

  if (!cart.items || cart.items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" aria-hidden="true">0</div>
        <h2>Your cart is empty</h2>
        <p>Add items to your cart before proceeding to demo checkout.</p>
        <a href="/shop.html" class="btn btn-primary">Browse Catalog</a>
      </div>
    `;
    return;
  }

  const itemsSummaryHtml = cart.items
    .map(
      (item) => `
      <div class="summary-line" style="font-size:0.9rem;">
        <span>${escapeHtml(item.name)} &times; ${item.quantity}</span>
        <strong>${formatMoney(item.lineTotalCents, currency)}</strong>
      </div>
    `
    )
    .join('');

  container.innerHTML = `
    <div class="cart-layout">
      <section class="card" style="padding:1.6rem;">
        <h2 style="margin:0 0 1rem;color:var(--navy-900);">Shipping &amp; Demo Payment</h2>
        <div class="alert alert-info">
          <strong>Demo Checkout Notice:</strong> All transactions are simulated for project testing. No real bank card, UPI, or wallet payment is charged.
        </div>
        <div id="checkout-error" class="alert alert-error" style="display:none;" role="alert"></div>

        <form id="checkout-form">
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="ship-name">Recipient Full Name</label>
              <input class="form-control" id="ship-name" required value="${escapeHtml(user.name)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="ship-phone">Phone Number</label>
              <input class="form-control" id="ship-phone" required value="${escapeHtml(user.phone || '')}" placeholder="+91 98765 43210" />
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="ship-address">Street Address</label>
            <input class="form-control" id="ship-address" required value="${escapeHtml(user.address || '')}" placeholder="42 MG Road, Indiranagar" />
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="ship-city">City</label>
              <input class="form-control" id="ship-city" required placeholder="Bengaluru" />
            </div>
            <div class="form-group">
              <label class="form-label" for="ship-postal">PIN / Postal Code</label>
              <input class="form-control" id="ship-postal" required placeholder="560001" />
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="payment-method">Simulated Payment Method</label>
            <select class="form-control" id="payment-method">
              <option value="demo_card">Demo Card / UPI Simulation (Instant Confirmation)</option>
              <option value="demo_cod">Demo Cash on Delivery</option>
            </select>
          </div>

          <button type="submit" id="place-order-btn" class="btn btn-primary" style="width:100%;margin-top:0.5rem;">
            Place Demo Order (${formatMoney(cart.totalCents, currency)})
          </button>
        </form>
      </section>

      <aside class="card summary-card">
        <h2 style="margin:0 0 1rem;font-size:1.15rem;color:var(--navy-900);">Order Review</h2>
        ${itemsSummaryHtml}
        <hr style="border:none;border-top:1px solid var(--border-color);margin:0.85rem 0;" />
        <div class="summary-line">
          <span>Subtotal</span>
          <strong>${formatMoney(cart.subtotalCents, currency)}</strong>
        </div>
        <div class="summary-line">
          <span>Shipping</span>
          <strong>${cart.shippingCents === 0 ? 'FREE' : formatMoney(cart.shippingCents, currency)}</strong>
        </div>
        <div class="summary-total">
          <span>Order Total</span>
          <span>${formatMoney(cart.totalCents, currency)}</span>
        </div>
      </aside>
    </div>
  `;

  document.getElementById('checkout-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('checkout-error');
    const submitBtn = document.getElementById('place-order-btn');
    errBox.style.display = 'none';
    submitBtn.disabled = true;
    submitBtn.textContent = 'Processing Demo Order...';

    try {
      const { order } = await apiRequest('/api/orders', {
        method: 'POST',
        body: {
          shippingName: document.getElementById('ship-name').value.trim(),
          shippingPhone: document.getElementById('ship-phone').value.trim(),
          shippingAddress: document.getElementById('ship-address').value.trim(),
          shippingCity: document.getElementById('ship-city').value.trim(),
          shippingPostal: document.getElementById('ship-postal').value.trim(),
          paymentMethod: document.getElementById('payment-method').value,
        },
      });

      updateCartBadge(0);
      showToast(`Order ${order.orderNumber} confirmed!`, 'success');
      container.innerHTML = renderOrderConfirmation(order);
      document.getElementById('print-receipt-btn')?.addEventListener('click', () => {
        window.print();
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      errBox.textContent = err.message;
      errBox.style.display = 'block';
      submitBtn.disabled = false;
      submitBtn.textContent = `Place Demo Order (${formatMoney(cart.totalCents, currency)})`;
    }
  });
}

initCheckoutPage();
