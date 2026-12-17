import { apiRequest } from './api.js';
import { initShell } from './ui.js';

function getSafeRedirect(defaultPath) {
  const params = new URLSearchParams(window.location.search);
  const target = params.get('redirect');
  if (target && target.startsWith('/') && !target.startsWith('//')) {
    return target;
  }
  return defaultPath;
}

async function initAuthPage() {
  const form = document.getElementById('auth-form');
  const mode = form?.dataset.authMode || 'login';
  const navKey = mode === 'register' ? 'register' : mode === 'admin-login' ? 'admin' : 'login';

  const { user } = await initShell(navKey);

  // Redirect if already signed in
  if (user) {
    if (mode === 'admin-login' && user.role === 'admin') {
      window.location.href = '/admin.html';
      return;
    }
    if (mode !== 'admin-login') {
      window.location.href = getSafeRedirect('/index.html');
      return;
    }
  }

  const alertBox = document.getElementById('auth-alert');

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.style.display = 'none';
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Please wait...';

    const payload = {
      email: document.getElementById('auth-email').value.trim(),
      password: document.getElementById('auth-password').value,
    };

    if (mode === 'register') {
      payload.name = document.getElementById('auth-name').value.trim();
      payload.phone = document.getElementById('auth-phone').value.trim();
    }

    const endpoint =
      mode === 'register'
        ? '/api/auth/register'
        : mode === 'admin-login'
          ? '/api/auth/admin-login'
          : '/api/auth/login';

    try {
      await apiRequest(endpoint, { method: 'POST', body: payload });
      const fallback = mode === 'admin-login' ? '/admin.html' : '/index.html';
      window.location.href = getSafeRedirect(fallback);
    } catch (err) {
      alertBox.textContent = err.message;
      alertBox.style.display = 'block';
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
  });
}

initAuthPage();

