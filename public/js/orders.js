import { apiRequest } from './api.js';
import {
  initShell,
  escapeHtml,
  formatMoney,
  formatDate,
  renderLoadingPanel,
} from './ui.js';

async function initOrdersPage() {
  const container = document.getElementById('orders-container');
  container.innerHTML = renderLoadingPanel('Loading your order history...');

  const { user } = await initShell('orders');

  if (!user) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" aria-hidden="true">!</div>
        <h2>Sign in to view your orders</h2>
        <p>Log in to see your past demo purchases and delivery status.</p>
        <a href="/login.html?redirect=%2Forders.html" class="btn btn-primary">Customer Login</a>
      </div>
    `;
    return;
  }

  try {
    const { orders } = await apiRequest('/api/orders');
    if (!orders || orders.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon" aria-hidden="true">0</div>
          <h2>No orders yet</h2>
          <p>When you place a demo order, your receipt and status updates will appear here.</p>
          <a href="/shop.html" class="btn btn-primary">Browse Shopio</a>
        </div>
      `;
      return;
    }

    container.innerHTML = orders
      .map((order) => {
        const currency = order.currency || 'INR';
        const paymentLabel =
          order.paymentMethod === 'demo_cod' ? 'Demo Cash on Delivery' : 'Demo Card Payment';
        return `
          <article class="card order-card">
            <div class="order-header">
              <div>
                <strong style="font-size:1.05rem;color:var(--navy-900);">
                  ${escapeHtml(order.orderNumber)}
                </strong>
                <span style="font-size:0.82rem;color:var(--text-muted);margin-left:0.4rem;">
                  (ID #${order.id})
                </span>
                <div style="font-size:0.85rem;color:var(--text-muted);">
                  Placed on ${formatDate(order.createdAt)} &bull; ${paymentLabel} &bull; Currency: ${escapeHtml(currency)}
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:0.9rem;">
                <span class="status-pill status-${escapeHtml(order.status)}">${escapeHtml(order.status)}</span>
                <strong style="font-size:1.1rem;color:var(--navy-900);">${formatMoney(order.totalCents, currency)}</strong>
              </div>
            </div>

            <div class="order-items-list">
              ${order.items
                .map(
                  (item) => `
                <div class="order-item-line">
                  <span>${escapeHtml(item.productName)} &times; ${item.quantity} (${formatMoney(item.unitPriceCents, currency)} each)</span>
                  <strong>${formatMoney(item.lineTotalCents, currency)}</strong>
                </div>
              `
                )
                .join('')}
            </div>

            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:0.75rem;margin-top:0.95rem;padding-top:0.8rem;border-top:1px solid var(--border-color);font-size:0.86rem;color:var(--text-secondary);">
              <span>
                <strong>Ship to:</strong> ${escapeHtml(order.shippingName)}, ${escapeHtml(order.shippingAddress)}, ${escapeHtml(order.shippingCity)} ${escapeHtml(order.shippingPostal)} (${escapeHtml(order.shippingPhone)})
              </span>
              <span>
                Subtotal: <strong>${formatMoney(order.subtotalCents, currency)}</strong> &bull;
                Shipping: <strong>${order.shippingCents === 0 ? 'FREE' : formatMoney(order.shippingCents, currency)}</strong>
              </span>
            </div>
          </article>
        `;
      })
      .join('');
  } catch (err) {
    container.innerHTML = `<div class="alert alert-error" role="alert">${escapeHtml(err.message)}</div>`;
  }
}

initOrdersPage();
