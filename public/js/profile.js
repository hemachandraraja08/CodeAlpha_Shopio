import { apiRequest } from './api.js';
import {
  initShell,
  escapeHtml,
  formatDate,
  renderLoadingPanel,
  showToast,
} from './ui.js';

async function initProfilePage() {
  const container = document.getElementById('profile-container');
  container.innerHTML = renderLoadingPanel('Loading your profile...');

  const { user } = await initShell('profile');

  if (!user) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" aria-hidden="true">!</div>
        <h2>Sign in to view your profile</h2>
        <p>Log in to manage your account details and password.</p>
        <a href="/login.html?redirect=%2Fprofile.html" class="btn btn-primary">Customer Login</a>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="profile-grid">
      <section class="card" style="padding:1.6rem;">
        <h2 style="margin:0 0 0.35rem;color:var(--navy-900);">Account Details</h2>
        <p style="margin:0 0 1.25rem;color:var(--text-muted);font-size:0.88rem;">
          Member since ${formatDate(user.createdAt)} &bull; Role: <strong>${escapeHtml(user.role)}</strong>
        </p>

        <div id="profile-alert" class="alert" style="display:none;" role="status"></div>

        <form id="profile-form">
          <div class="form-group">
            <label class="form-label" for="prof-email">Email Address</label>
            <input class="form-control" id="prof-email" value="${escapeHtml(user.email)}" disabled />
          </div>
          <div class="form-group">
            <label class="form-label" for="prof-name">Full Name</label>
            <input class="form-control" id="prof-name" required minlength="2" value="${escapeHtml(user.name)}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="prof-phone">Phone Number</label>
            <input class="form-control" id="prof-phone" value="${escapeHtml(user.phone || '')}" placeholder="+91 98765 43210" />
          </div>
          <div class="form-group">
            <label class="form-label" for="prof-address">Default Shipping Address</label>
            <textarea class="form-control" id="prof-address" placeholder="Flat / Street, Area, City">${escapeHtml(user.address || '')}</textarea>
          </div>
          <button type="submit" class="btn btn-primary">Save Profile</button>
        </form>
      </section>

      <section class="card" style="padding:1.6rem;">
        <h2 style="margin:0 0 0.35rem;color:var(--navy-900);">Change Password</h2>
        <p style="margin:0 0 1.25rem;color:var(--text-muted);font-size:0.88rem;">
          Use at least 8 characters for strong account security.
        </p>

        <div id="password-alert" class="alert" style="display:none;" role="status"></div>

        <form id="password-form">
          <div class="form-group">
            <label class="form-label" for="pw-current">Current Password</label>
            <input class="form-control" id="pw-current" type="password" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="pw-new">New Password</label>
            <input class="form-control" id="pw-new" type="password" required minlength="8" />
          </div>
          <button type="submit" class="btn btn-navy">Update Password</button>
        </form>
      </section>
    </div>
  `;

  document.getElementById('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById('profile-alert');
    alertEl.style.display = 'none';
    try {
      await apiRequest('/api/profile', {
        method: 'PUT',
        body: {
          name: document.getElementById('prof-name').value.trim(),
          phone: document.getElementById('prof-phone').value.trim(),
          address: document.getElementById('prof-address').value.trim(),
        },
      });
      alertEl.className = 'alert alert-success';
      alertEl.textContent = 'Your profile details have been saved.';
      alertEl.style.display = 'block';
      showToast('Profile updated successfully.', 'success');
    } catch (err) {
      alertEl.className = 'alert alert-error';
      alertEl.textContent = err.message;
      alertEl.style.display = 'block';
      showToast(err.message, 'error');
    }
  });

  document.getElementById('password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById('password-alert');
    alertEl.style.display = 'none';
    try {
      await apiRequest('/api/profile/password', {
        method: 'PUT',
        body: {
          currentPassword: document.getElementById('pw-current').value,
          newPassword: document.getElementById('pw-new').value,
        },
      });
      e.target.reset();
      alertEl.className = 'alert alert-success';
      alertEl.textContent = 'Password changed successfully.';
      alertEl.style.display = 'block';
      showToast('Password updated.', 'success');
    } catch (err) {
      alertEl.className = 'alert alert-error';
      alertEl.textContent = err.message;
      alertEl.style.display = 'block';
      showToast(err.message, 'error');
    }
  });
}

initProfilePage();
