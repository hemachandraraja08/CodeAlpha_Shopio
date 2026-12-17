import { apiRequest } from './api.js';
import { initShell, escapeHtml, formatMoney, formatDate, showToast } from './ui.js';

let allProducts = [];
let categories = [];

function renderKpis(metrics) {
  const legacyNote =
    metrics.legacyUsdOrdersCount > 0
      ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:0.25rem;">+ ${metrics.legacyUsdOrdersCount} legacy USD order (${formatMoney(metrics.legacyUsdRevenueCents, 'USD')})</div>`
      : '';

  document.getElementById('admin-kpis').innerHTML = `
    <div class="card kpi-card accent">
      <div class="kpi-label">INR Revenue</div>
      <div class="kpi-value">${formatMoney(metrics.totalRevenueCents, 'INR')}</div>
      ${legacyNote}
    </div>
    <div class="card kpi-card">
      <div class="kpi-label">Total Orders (${metrics.pendingOrders} pending)</div>
      <div class="kpi-value">${metrics.totalOrders}</div>
    </div>
    <div class="card kpi-card accent">
      <div class="kpi-label">Low Stock Alerts (&le; 5)</div>
      <div class="kpi-value">${metrics.lowStockCount}</div>
    </div>
    <div class="card kpi-card">
      <div class="kpi-label">Customers / Products</div>
      <div class="kpi-value">${metrics.totalCustomers} / ${metrics.totalProducts}</div>
    </div>
  `;
}

function renderProductsTable(filterText = '') {
  const tbody = document.getElementById('admin-products-tbody');
  const q = filterText.trim().toLowerCase();
  const filtered = q
    ? allProducts.filter((p) => p.name.toLowerCase().includes(q) || p.categoryName.toLowerCase().includes(q))
    : allProducts;

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">No matching products.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map(
      (prod) => `
      <tr>
        <td>
          <div style="display:flex;align-items:center;gap:0.75rem;">
            <img src="${escapeHtml(prod.imageUrl)}" alt="" style="width:44px;height:44px;border-radius:8px;object-fit:cover;background:#f4f6fa;flex-shrink:0;" />
            <div>
              <strong style="color:var(--navy-900);">${escapeHtml(prod.name)}</strong>
              ${prod.badge ? `<div><span class="badge badge-orange" style="font-size:0.68rem;">${escapeHtml(prod.badge)}</span></div>` : ''}
            </div>
          </div>
        </td>
        <td>${escapeHtml(prod.categoryName)}</td>
        <td><strong>${formatMoney(prod.priceCents, prod.currency || 'INR')}</strong></td>
        <td>
          <span style="font-weight:700;color:${prod.stock <= 5 ? 'var(--danger-text)' : 'var(--navy-900)'};">
            ${prod.stock}
          </span>
        </td>
        <td>
          <span class="status-pill ${prod.isActive ? 'status-delivered' : 'status-cancelled'}">
            ${prod.isActive ? 'Active' : 'Archived'}
          </span>
        </td>
        <td>
          <div style="display:flex;gap:0.4rem;">
            <button type="button" class="btn btn-outline btn-sm js-edit-prod" data-id="${prod.id}">Edit</button>
            <button type="button" class="btn btn-danger btn-sm js-delete-prod" data-id="${prod.id}">Delete</button>
          </div>
        </td>
      </tr>
    `
    )
    .join('');
}

function renderOrdersTable(orders) {
  const tbody = document.getElementById('admin-orders-tbody');
  if (!orders || orders.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">No orders found.</td></tr>';
    return;
  }

  const statuses = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];
  tbody.innerHTML = orders
    .map((order) => {
      const currency = order.currency || 'INR';
      return `
        <tr>
          <td>
            <strong>${escapeHtml(order.orderNumber)}</strong>
            <div style="font-size:0.78rem;color:var(--text-muted);">#${order.id} &bull; ${escapeHtml(currency)}</div>
          </td>
          <td>
            <div>${escapeHtml(order.customerName || order.shippingName)}</div>
            <div style="font-size:0.8rem;color:var(--text-muted);">${escapeHtml(order.customerEmail || '')}</div>
          </td>
          <td>${formatDate(order.createdAt)}</td>
          <td>${order.items.reduce((sum, item) => sum + item.quantity, 0)} item(s)</td>
          <td><strong>${formatMoney(order.totalCents, currency)}</strong></td>
          <td>
            <select
              class="form-control js-order-status"
              data-order-id="${order.id}"
              style="padding:0.35rem 0.6rem;width:auto;"
              ${order.status === 'cancelled' ? 'disabled' : ''}
            >
              ${statuses
                .map(
                  (st) =>
                    `<option value="${st}" ${order.status === st ? 'selected' : ''}>${st.charAt(0).toUpperCase() + st.slice(1)}</option>`
                )
                .join('')}
            </select>
          </td>
        </tr>
      `;
    })
    .join('');
}

async function refreshDashboardAndInventory() {
  const [dashRes, prodRes] = await Promise.all([
    apiRequest('/api/admin/dashboard'),
    apiRequest('/api/admin/products'),
  ]);
  allProducts = prodRes.products || [];
  renderKpis(dashRes.metrics);
  renderProductsTable(document.getElementById('admin-product-search').value);
}

async function refreshOrders() {
  const statusFilter = document.getElementById('admin-order-status-filter').value;
  const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
  const data = await apiRequest(`/api/admin/orders${qs}`);
  renderOrdersTable(data.orders || []);
}

function openModal(product = null) {
  const modal = document.getElementById('product-modal');
  const titleEl = document.getElementById('modal-title');
  const alertEl = document.getElementById('modal-alert');
  const activeWrap = document.getElementById('prod-active-wrap');
  alertEl.style.display = 'none';

  if (product) {
    titleEl.textContent = 'Edit Product';
    document.getElementById('prod-id').value = String(product.id);
    document.getElementById('prod-name').value = product.name;
    document.getElementById('prod-category').value = String(product.categoryId);
    document.getElementById('prod-badge').value = product.badge || '';
    document.getElementById('prod-price').value = Number(product.price).toFixed(2);
    document.getElementById('prod-stock').value = String(product.stock);
    document.getElementById('prod-image').value = product.imageUrl;
    document.getElementById('prod-description').value = product.description;
    document.getElementById('prod-active').checked = Boolean(product.isActive);
    activeWrap.style.display = 'block';
  } else {
    titleEl.textContent = 'Add New Product';
    document.getElementById('product-form').reset();
    document.getElementById('prod-id').value = '';
    document.getElementById('prod-image').value = '/images/products/default-product.svg';
    activeWrap.style.display = 'none';
  }

  modal.classList.add('open');
}

function closeModal() {
  document.getElementById('product-modal').classList.remove('open');
}

async function initAdminPage() {
  const { user } = await initShell('admin');
  if (!user || user.role !== 'admin') {
    window.location.href = '/admin-login.html?redirect=%2Fadmin.html';
    return;
  }

  try {
    const catRes = await apiRequest('/api/categories');
    categories = catRes.categories || [];
    const catSelect = document.getElementById('prod-category');
    catSelect.innerHTML = categories
      .map((cat) => `<option value="${cat.id}">${escapeHtml(cat.name)}</option>`)
      .join('');

    await Promise.all([refreshDashboardAndInventory(), refreshOrders()]);
  } catch (err) {
    showToast(err.message, 'error');
  }

  // Tab switching
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');

      const tab = btn.dataset.tab;
      document.getElementById('tab-products').style.display = tab === 'products' ? 'block' : 'none';
      document.getElementById('tab-orders').style.display = tab === 'orders' ? 'block' : 'none';
    });
  });

  document.getElementById('admin-product-search').addEventListener('input', (e) => {
    renderProductsTable(e.target.value);
  });

  document.getElementById('admin-order-status-filter').addEventListener('change', () => {
    refreshOrders().catch((err) => showToast(err.message, 'error'));
  });

  document.getElementById('open-add-product-btn').addEventListener('click', () => openModal(null));
  document.getElementById('close-modal-btn').addEventListener('click', closeModal);
  document.getElementById('cancel-modal-btn').addEventListener('click', closeModal);

  document.getElementById('product-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById('modal-alert');
    alertEl.style.display = 'none';

    const id = document.getElementById('prod-id').value;
    const payload = {
      name: document.getElementById('prod-name').value.trim(),
      categoryId: Number(document.getElementById('prod-category').value),
      badge: document.getElementById('prod-badge').value || null,
      price: Number(document.getElementById('prod-price').value),
      stock: Number(document.getElementById('prod-stock').value),
      imageUrl: document.getElementById('prod-image').value.trim(),
      description: document.getElementById('prod-description').value.trim(),
      isActive: document.getElementById('prod-active').checked,
    };

    try {
      if (id) {
        await apiRequest(`/api/admin/products/${id}`, { method: 'PUT', body: payload });
        showToast('Product updated.', 'success');
      } else {
        await apiRequest('/api/admin/products', { method: 'POST', body: payload });
        showToast('Product created.', 'success');
      }
      closeModal();
      await refreshDashboardAndInventory();
    } catch (err) {
      alertEl.textContent = err.message;
      alertEl.style.display = 'block';
    }
  });

  document.getElementById('admin-products-tbody').addEventListener('click', async (e) => {
    const editBtn = e.target.closest('.js-edit-prod');
    const delBtn = e.target.closest('.js-delete-prod');

    if (editBtn) {
      const prod = allProducts.find((p) => p.id === Number(editBtn.dataset.id));
      if (prod) openModal(prod);
    } else if (delBtn) {
      const prodId = Number(delBtn.dataset.id);
      const prod = allProducts.find((p) => p.id === prodId);
      if (!prod) return;
      if (!window.confirm(`Delete "${prod.name}"? Products linked to past orders will be archived safely.`)) {
        return;
      }
      try {
        const res = await apiRequest(`/api/admin/products/${prodId}`, { method: 'DELETE' });
        showToast(res.message, 'success');
        await refreshDashboardAndInventory();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  });

  document.getElementById('admin-orders-tbody').addEventListener('change', async (e) => {
    const selectEl = e.target.closest('.js-order-status');
    if (!selectEl) return;
    const orderId = Number(selectEl.dataset.orderId);
    const newStatus = selectEl.value;
    try {
      await apiRequest(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status: newStatus },
      });
      showToast(`Order updated to "${newStatus}".`, 'success');
      await Promise.all([refreshDashboardAndInventory(), refreshOrders()]);
    } catch (err) {
      showToast(err.message, 'error');
      await refreshOrders();
    }
  });
}

initAdminPage();
