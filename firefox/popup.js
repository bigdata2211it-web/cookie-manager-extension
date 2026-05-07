let currentCookies = [];
let editingCookie = null;
let currentDomain = '';
let currentUrl = '';

document.addEventListener('DOMContentLoaded', async () => {
  try {
    await loadCookies();
  } catch (e) {
    console.error('loadCookies error:', e);
    const list = document.getElementById('cookiesList');
    list.innerHTML = `<div class="empty">Error loading cookies: ${escapeHtml(e.message || String(e))}</div>`;
  }
  setupEventListeners();
});

function cookieUrl(cookie) {
  const proto = cookie.secure ? 'https' : 'http';
  return `${proto}://${cookie.domain.replace(/^\./, '')}${cookie.path}`;
}

async function getAllCookies(url, domain) {
  let all = [];
  try {
    all = all.concat(await browser.cookies.getAll({ url }));
  } catch (_) {}
  try {
    all = all.concat(await browser.cookies.getAll({ domain }));
  } catch (_) {}
  try {
    all = all.concat(await browser.cookies.getAll({ domain: '.' + domain }));
  } catch (_) {}
  try {
    all = all.concat(await browser.cookies.getAll({ url, firstPartyDomain: null }));
  } catch (_) {}
  try {
    all = all.concat(await browser.cookies.getAll({ domain, firstPartyDomain: null }));
  } catch (_) {}
  try {
    all = all.concat(await browser.cookies.getAll({ domain: '.' + domain, firstPartyDomain: null }));
  } catch (_) {}
  const seen = new Set();
  return all.filter(c => {
    const key = c.name + '|' + c.domain + '|' + c.path + '|' + (c.firstPartyDomain ?? '');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function removeCookie(cookie) {
  const url = cookieUrl(cookie);
  const params = { url, name: cookie.name };
  try {
    await browser.cookies.remove(params);
  } catch (_) {}
  try {
    await browser.cookies.remove({ ...params, firstPartyDomain: cookie.firstPartyDomain || null });
  } catch (_) {}
}

async function loadCookies() {
  const tabs = await browser.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab?.url) {
    document.getElementById('cookiesList').innerHTML = '<div class="empty">Cannot access this page</div>';
    return;
  }

  currentUrl = tab.url;
  const url = new URL(tab.url);
  currentDomain = url.hostname;

  currentCookies = await getAllCookies(tab.url, currentDomain);
  currentCookies.sort((a, b) => a.name.localeCompare(b.name));
  renderCookies();
}

function renderCookies(filter = '') {
  const list = document.getElementById('cookiesList');
  const filtered = filter
    ? currentCookies.filter(c => c.name.toLowerCase().includes(filter.toLowerCase()) || c.value.toLowerCase().includes(filter.toLowerCase()))
    : currentCookies;

  if (filtered.length === 0) {
    list.innerHTML = '<div class="empty">No cookies found</div>';
    return;
  }

  list.innerHTML = filtered.map(cookie => `
    <div class="cookie-item" data-idx="${currentCookies.indexOf(cookie)}">
      <div class="cookie-name">${escapeHtml(cookie.name)}</div>
      <div class="cookie-value">${escapeHtml(cookie.value)}</div>
      <div class="cookie-meta">
        <span>Domain: ${escapeHtml(cookie.domain)}</span>
        <span>Path: ${escapeHtml(cookie.path)}</span>
        ${cookie.secure ? '<span>🔒 Secure</span>' : ''}
        ${cookie.httpOnly ? '<span>🛡 HttpOnly</span>' : ''}
        ${cookie.firstPartyDomain ? '<span>🏠 FPD</span>' : ''}
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.cookie-item').forEach(item => {
    item.addEventListener('click', () => {
      const idx = parseInt(item.dataset.idx, 10);
      openEditModal(currentCookies[idx]);
    });
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function setupEventListeners() {
  document.getElementById('searchInput').addEventListener('input', (e) => {
    renderCookies(e.target.value);
  });

  document.getElementById('addBtn').addEventListener('click', () => openEditModal(null));
  document.getElementById('exportBtn').addEventListener('click', openExportModal);
  document.getElementById('importBtn').addEventListener('click', openImportModal);
  document.getElementById('deleteAllBtn').addEventListener('click', deleteAllCookies);

  document.getElementById('cancelBtn').addEventListener('click', closeEditModal);
  document.getElementById('saveBtn').addEventListener('click', saveCookie);

  document.getElementById('cancelImportBtn').addEventListener('click', closeImportModal);
  document.getElementById('doImportBtn').addEventListener('click', importCookies);

  document.getElementById('closeExportBtn').addEventListener('click', closeExportModal);
  document.getElementById('copyExportBtn').addEventListener('click', copyExport);
}

function openEditModal(cookie = null) {
  const modal = document.getElementById('editModal');
  const title = document.getElementById('modalTitle');

  if (cookie) {
    editingCookie = cookie;
    title.textContent = 'Edit Cookie';
    document.getElementById('editName').value = cookie.name;
    document.getElementById('editValue').value = cookie.value;
    document.getElementById('editDomain').value = cookie.domain;
    document.getElementById('editPath').value = cookie.path;
    document.getElementById('editSecure').value = cookie.secure ? 'true' : 'false';
    document.getElementById('editHttpOnly').value = cookie.httpOnly ? 'true' : 'false';

    if (cookie.expirationDate) {
      const days = Math.max(1, Math.round((cookie.expirationDate - Date.now() / 1000) / 86400));
      document.getElementById('editExpiration').value = days;
    } else {
      document.getElementById('editExpiration').value = 0;
    }
  } else {
    editingCookie = null;
    title.textContent = 'Add Cookie';
    document.getElementById('editName').value = '';
    document.getElementById('editValue').value = '';
    document.getElementById('editDomain').value = currentDomain.startsWith('.') ? currentDomain : '.' + currentDomain;
    document.getElementById('editPath').value = '/';
    document.getElementById('editExpiration').value = 30;
    document.getElementById('editSecure').value = 'false';
    document.getElementById('editHttpOnly').value = 'false';
  }

  modal.classList.add('active');
}

function closeEditModal() {
  document.getElementById('editModal').classList.remove('active');
  editingCookie = null;
}

async function saveCookie() {
  const name = document.getElementById('editName').value.trim();
  const value = document.getElementById('editValue').value;
  const domain = document.getElementById('editDomain').value.trim();
  const path = document.getElementById('editPath').value.trim() || '/';
  const expirationDays = parseInt(document.getElementById('editExpiration').value) || 0;
  const secure = document.getElementById('editSecure').value === 'true';
  const httpOnly = document.getElementById('editHttpOnly').value === 'true';

  if (!name) {
    alert('Name is required');
    return;
  }

  const url = `https://${domain.replace(/^\./, '')}${path}`;
  const cookieDetails = {
    url,
    name,
    value,
    domain,
    path,
    secure,
    httpOnly
  };

  if (expirationDays > 0) {
    cookieDetails.expirationDate = Math.floor(Date.now() / 1000) + expirationDays * 86400;
  }

  if (editingCookie) {
    if (editingCookie.name !== name || editingCookie.domain !== domain) {
      await removeCookie(editingCookie);
    } else {
      await removeCookie(editingCookie);
    }
  }

  try {
    await browser.cookies.set(cookieDetails);
  } catch (e) {
    try {
      await browser.cookies.set({ ...cookieDetails, firstPartyDomain: null });
    } catch (e2) {
      alert('Failed to set cookie: ' + (e2.message || e2));
    }
  }

  closeEditModal();
  await loadCookies();
}

async function deleteAllCookies() {
  if (!confirm(`Delete all ${currentCookies.length} cookies for ${currentDomain}?`)) return;

  for (const cookie of currentCookies) {
    await removeCookie(cookie);
  }

  await loadCookies();
}

function openExportModal() {
  const exportData = currentCookies.map(c => ({
    name: c.name,
    value: c.value,
    domain: c.domain,
    path: c.path,
    secure: c.secure,
    httpOnly: c.httpOnly,
    expirationDate: c.expirationDate,
    firstPartyDomain: c.firstPartyDomain || undefined
  }));

  document.getElementById('exportData').value = JSON.stringify(exportData, null, 2);
  document.getElementById('exportModal').classList.add('active');
}

function closeExportModal() {
  document.getElementById('exportModal').classList.remove('active');
}

async function copyExport() {
  const textarea = document.getElementById('exportData');
  try {
    await navigator.clipboard.writeText(textarea.value);
    const btn = document.getElementById('copyExportBtn');
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
  } catch (_) {
    textarea.select();
    document.execCommand('copy');
    const btn = document.getElementById('copyExportBtn');
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
  }
}

function openImportModal() {
  document.getElementById('importData').value = '';
  document.getElementById('importModal').classList.add('active');
}

function closeImportModal() {
  document.getElementById('importModal').classList.remove('active');
}

async function importCookies() {
  const data = document.getElementById('importData').value.trim();
  if (!data) return;

  let cookies;
  try {
    cookies = JSON.parse(data);
  } catch (_) {
    alert('Invalid JSON format');
    return;
  }

  for (const c of cookies) {
    if (!c.name || !c.domain) continue;

    const cookieDetails = {
      url: `https://${c.domain.replace(/^\./, '')}${c.path || '/'}`,
      name: c.name,
      value: c.value || '',
      domain: c.domain,
      path: c.path || '/',
      secure: c.secure || false,
      httpOnly: c.httpOnly || false
    };

    if (c.expirationDate) {
      cookieDetails.expirationDate = c.expirationDate;
    }

    try {
      await browser.cookies.set(cookieDetails);
    } catch (_) {
      try {
        await browser.cookies.set({ ...cookieDetails, firstPartyDomain: c.firstPartyDomain || null });
      } catch (__) {}
    }
  }

  closeImportModal();
  await loadCookies();
}