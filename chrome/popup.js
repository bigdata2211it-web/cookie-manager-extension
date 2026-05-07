let currentCookies = [];
let editingCookie = null;
let currentDomain = '';

document.addEventListener('DOMContentLoaded', async () => {
  await loadCookies();
  setupEventListeners();
});

async function loadCookies() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) return;
  
  const url = new URL(tab.url);
  currentDomain = url.hostname;
  
  // Получаем все cookies для этого URL
  currentCookies = await chrome.cookies.getAll({ url: tab.url });
  
  // Также пробуем домен с точкой
  const cookiesWithDot = await chrome.cookies.getAll({ domain: '.' + currentDomain });
  
  // Объединяем и убираем дубликаты
  const seen = new Set();
  currentCookies = [...currentCookies, ...cookiesWithDot].filter(c => {
    const key = c.name + '|' + c.domain;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  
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
    <div class="cookie-item" data-name="${escapeHtml(cookie.name)}" data-domain="${escapeHtml(cookie.domain)}">
      <div class="cookie-name">${escapeHtml(cookie.name)}</div>
      <div class="cookie-value">${escapeHtml(cookie.value)}</div>
      <div class="cookie-meta">
        <span>Domain: ${escapeHtml(cookie.domain)}</span>
        <span>Path: ${escapeHtml(cookie.path)}</span>
        ${cookie.secure ? '<span>🔒 Secure</span>' : ''}
        ${cookie.httpOnly ? '<span>🛡 HttpOnly</span>' : ''}
      </div>
    </div>
  `).join('');
  
  list.querySelectorAll('.cookie-item').forEach(item => {
    item.addEventListener('click', () => openEditModal(item.dataset.name, item.dataset.domain));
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

function openEditModal(name = null, domain = null) {
  const modal = document.getElementById('editModal');
  const title = document.getElementById('modalTitle');
  
  if (name) {
    editingCookie = currentCookies.find(c => c.name === name && c.domain === domain);
    title.textContent = 'Edit Cookie';
    document.getElementById('editName').value = editingCookie.name;
    document.getElementById('editValue').value = editingCookie.value;
    document.getElementById('editDomain').value = editingCookie.domain;
    document.getElementById('editPath').value = editingCookie.path;
    document.getElementById('editSecure').value = editingCookie.secure ? 'true' : 'false';
    document.getElementById('editHttpOnly').value = editingCookie.httpOnly ? 'true' : 'false';
    
    if (editingCookie.expirationDate) {
      const days = Math.max(1, Math.round((editingCookie.expirationDate - Date.now() / 1000) / 86400));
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
  
  const cookieDetails = {
    url: `https://${domain.replace(/^\./, '')}${path}`,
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
  
  if (editingCookie && (editingCookie.name !== name || editingCookie.domain !== domain)) {
    await chrome.cookies.remove({
      url: `https://${editingCookie.domain.replace(/^\./, '')}${editingCookie.path}`,
      name: editingCookie.name
    });
  }
  
  await chrome.cookies.set(cookieDetails);
  closeEditModal();
  await loadCookies();
}

async function deleteAllCookies() {
  if (!confirm(`Delete all ${currentCookies.length} cookies for ${currentDomain}?`)) return;
  
  for (const cookie of currentCookies) {
    const protocol = cookie.secure ? 'https' : 'http';
    await chrome.cookies.remove({
      url: `${protocol}://${cookie.domain.replace(/^\./, '')}${cookie.path}`,
      name: cookie.name
    });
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
    expirationDate: c.expirationDate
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
    setTimeout(() => {
      btn.textContent = 'Copy';
    }, 1500);
  } catch (e) {
    textarea.select();
    document.execCommand('copy');
    document.getElementById('copyExportBtn').textContent = 'Copied!';
    setTimeout(() => {
      document.getElementById('copyExportBtn').textContent = 'Copy';
    }, 1500);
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
  
  try {
    const cookies = JSON.parse(data);
    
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
      
      await chrome.cookies.set(cookieDetails);
    }
    
    closeImportModal();
    await loadCookies();
  } catch (e) {
    alert('Invalid JSON format');
  }
}
