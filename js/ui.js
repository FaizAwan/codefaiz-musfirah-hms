/**
 * ui.js — Shared Sidebar/Topbar Shell, Mode Tabs, Notifications & Formatters
 *
 * Beginner Note:
 * Every HTML page calls UI.initPage('page-file.html', 'Page Title') to:
 *   1. Check that the user is logged in and allowed to view that page.
 *   2. Build the left Maroon sidebar containing ONLY the screens for that role.
 *   3. Wire up the mobile menu toggle, Logout button, and toast alerts.
 */

const UI = (() => {
  const NAV_ITEMS = [
    { section: 'Overview',       page: 'dashboard.html',  label: 'Dashboard',           patientLabel: 'My Dashboard',     icon: '📊' },
    { section: 'Directory',      page: 'patients.html',   label: 'Patients',            patientLabel: 'My Profile',       icon: '🧑‍🤝‍🧑' },
    { section: 'Directory',      page: 'doctors.html',    label: 'Doctors',             patientLabel: 'Doctors',          icon: '🩺' },
    { section: 'Clinical Care',  page: 'opd.html',        label: 'OPD Consultations',   patientLabel: 'My OPD Visits',    icon: '📋' },
    { section: 'Clinical Care',  page: 'wards-beds.html', label: 'Wards & Beds',        patientLabel: 'Wards & Beds',     icon: '🛏️' },
    { section: 'Clinical Care',  page: 'admissions.html', label: 'Admissions & Discharge', patientLabel: 'My Admissions', icon: '🏥' },
    { section: 'Services',       page: 'lab.html',        label: 'Lab Tests',           patientLabel: 'My Lab Reports',   icon: '🧪' },
    { section: 'Services',       page: 'pharmacy.html',   label: 'Pharmacy & Medicines', patientLabel: 'My Medicines',    icon: '💊' },
    { section: 'Finance',        page: 'billing.html',    label: 'Final Bills',         patientLabel: 'My Final Bills',   icon: '🧾' },
    { section: 'Reports & Admin', page: 'report.html',    label: 'Printable Reports',   patientLabel: 'My Printable Report', icon: '🖨️' },
    { section: 'Reports & Admin', page: 'users.html',     label: 'Users & Passwords',   patientLabel: 'Users',            icon: '🔐' }
  ];

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(value) {
    const num = Number(value) || 0;
    return `$${num.toFixed(2)}`;
  }

  function statusBadge(status) {
    const map = {
      Available: 'badge-success',
      Active: 'badge-success',
      Completed: 'badge-success',
      Paid: 'badge-success',
      Discharged: 'badge-info',
      Occupied: 'badge-peach',
      Admitted: 'badge-warning',
      Pending: 'badge-warning',
      Partial: 'badge-warning',
      Unpaid: 'badge-danger',
      Cancelled: 'badge-danger',
      Inactive: 'badge-danger'
    };
    const cls = map[status] || 'badge-peach';
    return `<span class="badge ${cls}">${escapeHtml(status)}</span>`;
  }

  function ensureToastContainer() {
    let el = document.getElementById('toastContainer');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toastContainer';
      el.className = 'toast-container';
      document.body.appendChild(el);
    }
    return el;
  }

  function toast(message, isError = false) {
    const container = ensureToastContainer();
    const t = document.createElement('div');
    t.className = `toast ${isError ? 'error' : ''}`;
    t.textContent = message;
    container.appendChild(t);
    setTimeout(() => t.remove(), 3600);
  }

  function initPage(pageName, pageTitle) {
    Store.seedIfNeeded();
    const session = Auth.requireAuth(pageName);
    if (!session) return null;

    const roleCfg = Auth.getRoleConfig(session.role);
    const allowedLinks = NAV_ITEMS.filter((item) => Auth.canAccessPage(item.page, session));

    let navHtml = '';
    let lastSection = '';
    allowedLinks.forEach((item) => {
      if (item.section !== lastSection) {
        navHtml += `<div class="nav-section-label">${escapeHtml(item.section)}</div>`;
        lastSection = item.section;
      }
      const label = session.role === 'patient' ? item.patientLabel : item.label;
      const active = item.page === pageName ? 'active' : '';
      navHtml += `
        <a href="${item.page}" class="nav-link ${active}">
          <span>${item.icon}</span>
          <span>${escapeHtml(label)}</span>
        </a>
      `;
    });

    const logoSvg = `
      <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Health Care Logo">
        <path d="M24 4L40 10V22C40 32.5 33.1 41.1 24 44C14.9 41.1 8 32.5 8 22V10L24 4Z" fill="#6a1b2e"/>
        <path d="M24 7.5L36.5 12.2V22C36.5 30.6 31 37.8 24 40.3C17 37.8 11.5 30.6 11.5 22V12.2L24 7.5Z" stroke="#fde1cc" stroke-width="1.5" stroke-opacity="0.45"/>
        <rect x="21" y="14" width="6" height="18" rx="1.8" fill="#fff1e6"/>
        <rect x="15" y="20" width="18" height="6" rx="1.8" fill="#fff1e6"/>
        <path d="M12.5 24H17.5L19.8 19.5L23.2 28.5L26 21.5L28 24H35.5" stroke="#f2aa7e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;

    const sidebar = document.getElementById('sidebarMount');
    if (sidebar) {
      sidebar.className = 'sidebar';
      sidebar.innerHTML = `
        <div class="sidebar-header">
          <div class="brand-icon">${logoSvg}</div>
          <div>
            <div class="sidebar-title">Health Care</div>
            <span class="sidebar-role-pill">${escapeHtml(roleCfg?.label || session.role)}</span>
          </div>
        </div>
        <nav class="sidebar-nav">${navHtml}</nav>
        <div class="sidebar-footer">
          <div style="opacity:0.85;margin-bottom:8px;">Signed in as <strong>${escapeHtml(session.username)}</strong></div>
          <button type="button" id="logoutBtn" class="btn btn-peach btn-sm" style="width:100%;">Sign Out</button>
        </div>
      `;
    }

    const topbar = document.getElementById('topbarMount');
    if (topbar) {
      topbar.className = 'topbar';
      topbar.innerHTML = `
        <div class="topbar-left">
          <button type="button" id="mobileMenuBtn" class="mobile-menu-btn">Menu</button>
          <h1 class="page-heading">${escapeHtml(pageTitle)}</h1>
        </div>
        <div class="topbar-right">
          <span class="user-badge">${escapeHtml(session.fullName)}</span>
          <a href="report.html" class="btn btn-outline btn-sm no-print">Printable Report</a>
        </div>
      `;
    }

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', Auth.logout);

    const mobileBtn = document.getElementById('mobileMenuBtn');
    if (mobileBtn && sidebar) {
      mobileBtn.addEventListener('click', () => sidebar.classList.toggle('open'));
    }

    return session;
  }

  // Switches between Search / Add / Edit / Delete panels cleanly
  function activateTab(tabName) {
    document.querySelectorAll('.mode-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.mode-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.dataset.panel === tabName);
    });
  }

  function setupModeTabs(defaultTab = 'search') {
    document.querySelectorAll('.mode-tab').forEach((btn) => {
      btn.addEventListener('click', () => activateTab(btn.dataset.tab));
    });
    activateTab(defaultTab);
  }

  function populateSelect(selectEl, items, valueKey, labelFn, placeholder = '-- Select --') {
    if (!selectEl) return;
    const prev = selectEl.value;
    selectEl.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>` +
      items.map((item) => `<option value="${escapeHtml(item[valueKey])}">${escapeHtml(labelFn(item))}</option>`).join('');
    if (prev && items.some((i) => i[valueKey] === prev)) {
      selectEl.value = prev;
    }
  }

  return {
    escapeHtml,
    formatMoney,
    statusBadge,
    toast,
    initPage,
    activateTab,
    setupModeTabs,
    populateSelect
  };
})();
