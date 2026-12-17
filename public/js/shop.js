import { apiRequest } from './api.js';
import {
  initShell,
  escapeHtml,
  renderProductCard,
  renderProductSkeletons,
  bindAddToCartButtons,
} from './ui.js';

let currentPage = 1;

function readFiltersFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return {
    search: params.get('search') || '',
    category: params.get('category') || '',
    minPrice: params.get('minPrice') || '',
    maxPrice: params.get('maxPrice') || '',
    inStock: params.get('inStock') === 'true',
    badge: params.get('badge') || '',
    sort: params.get('sort') || 'newest',
    page: Math.max(1, Number.parseInt(params.get('page') || '1', 10) || 1),
  };
}

function syncFormWithFilters(filters) {
  document.getElementById('filter-search').value = filters.search;
  document.getElementById('filter-category').value = filters.category;
  document.getElementById('filter-min-price').value = filters.minPrice;
  document.getElementById('filter-max-price').value = filters.maxPrice;
  document.getElementById('filter-in-stock').checked = filters.inStock;
  document.getElementById('sort-select').value = filters.sort;
}

function collectFiltersFromForm() {
  return {
    search: document.getElementById('filter-search').value.trim(),
    category: document.getElementById('filter-category').value,
    minPrice: document.getElementById('filter-min-price').value.trim(),
    maxPrice: document.getElementById('filter-max-price').value.trim(),
    inStock: document.getElementById('filter-in-stock').checked,
    sort: document.getElementById('sort-select').value,
    page: currentPage,
  };
}

function pushFiltersToUrl(filters) {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.category) params.set('category', filters.category);
  if (filters.minPrice) params.set('minPrice', filters.minPrice);
  if (filters.maxPrice) params.set('maxPrice', filters.maxPrice);
  if (filters.inStock) params.set('inStock', 'true');
  if (filters.badge) params.set('badge', filters.badge);
  if (filters.sort && filters.sort !== 'newest') params.set('sort', filters.sort);
  if (filters.page > 1) params.set('page', String(filters.page));

  const qs = params.toString();
  const nextUrl = qs ? `/shop.html?${qs}` : '/shop.html';
  window.history.replaceState({}, '', nextUrl);
}

async function fetchAndRenderProducts(filters) {
  const grid = document.getElementById('catalog-grid');
  const countEl = document.getElementById('results-count');
  const paginationEl = document.getElementById('catalog-pagination');

  grid.innerHTML = renderProductSkeletons(8);
  countEl.textContent = 'Loading catalog...';

  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.category) params.set('category', filters.category);
  if (filters.minPrice) params.set('minPrice', filters.minPrice);
  if (filters.maxPrice) params.set('maxPrice', filters.maxPrice);
  if (filters.inStock) params.set('inStock', 'true');
  if (filters.badge) params.set('badge', filters.badge);
  if (filters.sort) params.set('sort', filters.sort);
  params.set('page', String(filters.page));
  params.set('limit', '8');

  try {
    const data = await apiRequest(`/api/products?${params.toString()}`);
    const { products, pagination } = data;

    countEl.textContent = `Showing ${products.length} of ${pagination.total} product(s)`;

    if (products.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1 / -1;">
          <div class="empty-state-icon" aria-hidden="true">?</div>
          <h2>No products matched your filters</h2>
          <p>Try clearing your search keyword or adjusting your ₹ price range.</p>
          <button type="button" id="empty-reset-btn" class="btn btn-primary btn-sm">Clear All Filters</button>
        </div>
      `;
      document.getElementById('empty-reset-btn')?.addEventListener('click', () => {
        document.getElementById('filter-reset-btn').click();
      });
    } else {
      grid.innerHTML = products.map(renderProductCard).join('');
    }

    if (pagination.totalPages > 1) {
      let buttonsHtml = '';
      for (let p = 1; p <= pagination.totalPages; p += 1) {
        buttonsHtml += `
          <button
            type="button"
            class="btn btn-sm ${p === pagination.page ? 'btn-navy' : 'btn-outline'} js-page-btn"
            data-page="${p}"
          >
            ${p}
          </button>
        `;
      }
      paginationEl.innerHTML = buttonsHtml;
    } else {
      paginationEl.innerHTML = '';
    }
  } catch (err) {
    countEl.textContent = 'Could not load catalog';
    grid.innerHTML = `<div class="alert alert-error" style="grid-column:1/-1;" role="alert">${escapeHtml(err.message)}</div>`;
  }
}

async function initShopPage() {
  await initShell('shop');

  const categorySelect = document.getElementById('filter-category');
  try {
    const catRes = await apiRequest('/api/categories');
    for (const cat of catRes.categories || []) {
      const opt = document.createElement('option');
      opt.value = cat.slug;
      opt.textContent = `${cat.name} (${cat.productCount})`;
      categorySelect.appendChild(opt);
    }
  } catch {
    // Categories dropdown falls back to All Categories
  }

  const initialFilters = readFiltersFromUrl();
  currentPage = initialFilters.page;
  syncFormWithFilters(initialFilters);
  await fetchAndRenderProducts(initialFilters);

  const grid = document.getElementById('catalog-grid');
  bindAddToCartButtons(grid);

  document.getElementById('filter-form').addEventListener('submit', (e) => {
    e.preventDefault();
    currentPage = 1;
    const filters = collectFiltersFromForm();
    pushFiltersToUrl(filters);
    fetchAndRenderProducts(filters);
  });

  document.getElementById('sort-select').addEventListener('change', () => {
    currentPage = 1;
    const filters = collectFiltersFromForm();
    pushFiltersToUrl(filters);
    fetchAndRenderProducts(filters);
  });

  document.getElementById('filter-reset-btn').addEventListener('click', () => {
    currentPage = 1;
    const resetFilters = {
      search: '',
      category: '',
      minPrice: '',
      maxPrice: '',
      inStock: false,
      badge: '',
      sort: 'newest',
      page: 1,
    };
    syncFormWithFilters(resetFilters);
    pushFiltersToUrl(resetFilters);
    fetchAndRenderProducts(resetFilters);
  });

  document.getElementById('catalog-pagination').addEventListener('click', (e) => {
    const btn = e.target.closest('.js-page-btn');
    if (!btn) return;
    currentPage = Number(btn.dataset.page) || 1;
    const filters = collectFiltersFromForm();
    pushFiltersToUrl(filters);
    fetchAndRenderProducts(filters);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

initShopPage();
