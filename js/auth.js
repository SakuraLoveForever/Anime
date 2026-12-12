// auth: browser application module. Load order is defined in index.html.
// ===== Cloud Mode Toggle =====
function toggleCloudModePopover() {
  const popover = document.getElementById('cloudModePopover');
  const backdrop = document.getElementById('cloudModeBackdrop');
  if (popover.classList.contains('show')) {
    closeCloudModePopover();
    return;
  }
  renderCloudModePopover();
  popover.classList.add('show');
  backdrop.classList.add('show');
  const btn = document.getElementById('btnCloudMode');
  if (btn) {
    const rect = btn.getBoundingClientRect();
    const width = popover.offsetWidth, height = popover.offsetHeight;
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
    const preferredTop = rect.bottom + height + 8 <= window.innerHeight - 12 ? rect.bottom + 8 : rect.top - height - 8;
    popover.style.top = Math.max(12, Math.min(preferredTop, window.innerHeight - height - 12)) + 'px';
    popover.style.left = left + 'px';
    popover.style.right = 'auto';
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-controls', 'cloudModePopover');
  }
  popover.querySelector('button')?.focus({ preventScroll: true });
}

function closeCloudModePopover() {
  const popover = document.getElementById('cloudModePopover');
  if (!popover.classList.contains('show')) return;
  const btn = document.getElementById('btnCloudMode');
  // Escape and backdrop dismissal return focus; clicking another control must keep it.
  const focus = document.activeElement;
  const restoreFocus = popover.contains(focus) || focus === btn || focus === document.body;
  popover.classList.remove('show');
  document.getElementById('cloudModeBackdrop').classList.remove('show');
  btn.setAttribute('aria-expanded', 'false');
  if (restoreFocus) btn.focus({ preventScroll: true });
}

function renderCloudModePopover() {
  const popover = document.getElementById('cloudModePopover');
  const options = [
    { mode: 'online', icon: svgIcon('cloud'), label: '在线模式', desc: 'Supabase 云端同步，支持多设备', active: cloudMode },
    { mode: 'offline', icon: svgIcon('offline'), label: '离线模式', desc: '数据仅存储在本浏览器本地', active: !cloudMode }
  ];
  popover.innerHTML = options.map(function(o) {
    return '<button class="theme-option' + (o.active ? ' active' : '') + '" onclick="switchCloudMode(\'' + o.mode + '\')">' +
      '<span class="theme-option-icon">' + o.icon + '</span>' +
      '<div class="theme-option-info"><div class="theme-option-name">' + o.label + '</div>' +
      '<div class="theme-option-desc">' + o.desc + '</div></div>' +
      '<span class="theme-option-check" style="' + (o.active ? 'display:inline' : '') + '">✓</span></button>';
  }).join('');
}

function switchCloudMode(mode) {
  const target = mode === 'offline' ? 'offline' : 'online';
  if ((cloudMode && target === 'online') || (!cloudMode && target === 'offline')) {
    closeCloudModePopover();
    return;
  }
  localStorage.setItem(CLOUD_MODE_KEY, target);
  location.reload();
}

function updateCloudModeUI() {
  const btn = document.getElementById('btnCloudMode');
  const label = document.getElementById('btnCloudModeLabel');
  if (!btn || !label) return;
  if (cloudMode) {
    btn.innerHTML = svgIcon('cloud') + ' <span id="btnCloudModeLabel">在线</span>';
    btn.style.borderColor = 'color-mix(in srgb, var(--color-success) 20%, transparent)';
    btn.title = '当前：在线模式（Supabase 云端同步）。点击切换';
  } else {
    btn.innerHTML = svgIcon('offline') + ' <span id="btnCloudModeLabel">离线</span>';
    btn.style.borderColor = 'color-mix(in srgb, var(--color-warning, #f59e0b) 30%, transparent)';
    btn.title = '当前：离线模式（仅本地存储）。点击切换';
  }
}

// ===== Auth =====
let authMode = 'login'; // 'login' | 'register'
const useCloudAuth = function() { return isCloudDataMode(); };
const LOCAL_GUEST_MIGRATION_KEY = 'anime_local_guest_migration_v1';
const LOCAL_SCOPED_KEYS = [
  _DK, _FK, _SK, _SHK,
  'anime_api_key', 'anime_api_key_server', 'anime_api_provider', 'anime_api_url', 'anime_api_model',
  'app-theme', 'anime_compact_mode'
];

function isLocalAuthMode() {
  return !useCloudAuth();
}

async function getAuthToken() {
  if (useCloudAuth() && window.AnimeCloud && window.AnimeCloud.ready && window.AnimeCloud.loggedIn) {
    return await window.AnimeCloud.getToken();
  }
  return null;
}

function isLoggedIn() {
  if (useCloudAuth() && window.AnimeCloud && window.AnimeCloud.loggedIn) return true;
  return isLocalAuthMode() && !!localUser;
}

function getUserDisplayName() {
  if (useCloudAuth() && window.AnimeCloud && window.AnimeCloud.loggedIn) return window.AnimeCloud.displayName;
  if (isLocalAuthMode() && localUser) return localUser.username;
  return localStorage.getItem('anime_auth_username') || '';
}

function clearCloudDataSessionMarker() {
  _cloudDataLoadedForUid = null;
  sessionStorage.removeItem(CLOUD_SESSION_MARKER_KEY);
  sessionStorage.removeItem('cloud_synced_session');
}

function updateAuthUI() {
  const btn = document.getElementById('btnAuth');
  if (!btn) return;
  btn.style.opacity = '1';
  btn.style.pointerEvents = 'auto';
  const label = document.getElementById('btnAuthLabel');
  const name = getUserDisplayName();
  if (name) {
    label.textContent = name;
    btn.title = '点击查看账号';
  } else {
    label.textContent = '登录';
    btn.title = isLocalAuthMode() ? '登录本地账号' : '登录云端账号';
  }
  setAuthModeUI();
}

let _authRefreshPromise = Promise.resolve();
function refreshAfterAuthChange() {
  const task = _authRefreshPromise.catch(function () {}).then(async function () {
    syncScopedDataKeys();
    updateAuthUI();
    if (isLoggedIn()) {
      if (useCloudAuth()) {
        syncUserApiKey(null);
        const activeUid = window.AnimeCloud.uid || '';
        const sessionMarkerUid = sessionStorage.getItem(CLOUD_SESSION_MARKER_KEY) || '';
        const shouldReload = window.CloudSessionCore
          ? window.CloudSessionCore.shouldReloadCloudData(activeUid, _cloudDataLoadedForUid, sessionMarkerUid)
          : !sessionStorage.getItem('cloud_synced_session');
        if (shouldReload) await loadCloudData();
      } else {
        loadData();
        loadFolders();
        loadSearchHistory();
        await loadSourceList();
        currentTheme = getScopedItem('app-theme', 'anime') || 'anime';
        compactMode = getScopedItem('anime_compact_mode', '') === '1';
        applyTheme(currentTheme);
        applyCompactMode();
      }
    } else {
      loadData();
      loadFolders();
      await loadSourceList();
      loadSearchHistory();
    }

    updateAuthUI();
    renderFolderList();
    renderSourceList();
    renderCards();
  });
  _authRefreshPromise = task.catch(function (error) {
    console.error('账号切换后的数据刷新失败：', error);
  });
  return task;
}

function openAuthModal() {
  if (isLoggedIn()) {
    showAuthUserMenu();
    return;
  }
  authMode = 'login';
  setAuthModeUI();
  AnimeMotion.setModalOpen(document.getElementById('authModalOverlay'), true);
  document.getElementById('authUsername').value = '';
  document.getElementById('authPassword').value = '';
  document.getElementById('authPasswordConfirm').value = '';
  document.getElementById('authMsg').style.display = 'none';
  renderAuthRememberedAccounts();
}

function renderAuthRememberedAccounts() {
  var remembered = loadRememberedAccounts();
  var section = document.getElementById('authRememberedSection');
  var listEl = document.getElementById('authRememberedList');
  if (!section || !listEl) return;
  if (remembered.length === 0) {
    section.style.display = 'none';
    return;
  }
  section.style.display = 'block';
  var html = '';
  for (var i = 0; i < remembered.length; i++) {
    var acc = remembered[i];
    var icon = svgIcon(acc.isCloud ? 'cloud' : 'offline');
    html += '<button onclick="fillRememberedAccount(\'' + jsStr(acc.username) + '\')" style="padding:5px 12px;border-radius:999px;border:1px solid color-mix(in srgb, var(--color-primary) 15%, transparent);background:transparent;color:var(--color-base-content);cursor:pointer;font-family:inherit;font-size:0.78rem;white-space:nowrap;transition:border-color 0.15s ease,background 0.15s ease" onmouseenter="this.style.borderColor=\'var(--color-primary)\';this.style.background=\'color-mix(in srgb, var(--color-primary) 6%, transparent)\'" onmouseleave="this.style.borderColor=\'color-mix(in srgb, var(--color-primary) 15%, transparent)\';this.style.background=\'transparent\'">' + icon + ' ' + escapeHtml(acc.username) + '</button>';
  }
  listEl.innerHTML = html;
}

function fillRememberedAccount(username) {
  document.getElementById('authUsername').value = username;
  document.getElementById('authPassword').value = '';
  document.getElementById('authPasswordConfirm').value = '';
  document.getElementById('authMsg').style.display = 'none';
  setTimeout(function() { document.getElementById('authPassword').focus(); }, 100);
}

function closeAuthModal() {
  AnimeMotion.setModalOpen(document.getElementById('authModalOverlay'), false);
}

function toggleAuthMode() {
  authMode = authMode === 'login' ? 'register' : 'login';
  setAuthModeUI();
  document.getElementById('authMsg').style.display = 'none';
}

function setAuthModeUI() {
  const isLogin = authMode === 'login';
  const localMode = isLocalAuthMode();
  const titlePrefix = localMode ? '本地' : '';
  document.getElementById('authModalTitle').textContent = titlePrefix + (isLogin ? '登录' : '注册');
  document.getElementById('btnAuthSubmit').textContent = isLogin ? '登录' : '注册';
  document.getElementById('btnAuthToggle').textContent = isLogin ? '没有账号？点击注册' : '已有账号？点击登录';
  document.getElementById('authConfirmField').style.display = isLogin ? 'none' : 'block';
  const labelEl = document.getElementById('authModalFieldLabel');
  const userInput = document.getElementById('authUsername');
  if (localMode) {
    if (labelEl) labelEl.textContent = '用户名';
    userInput.placeholder = '请输入用户名（2-32位）';
    userInput.type = 'text';
    userInput.maxLength = 32;
  } else {
    if (labelEl) labelEl.textContent = '邮箱';
    userInput.placeholder = '请输入邮箱';
    userInput.type = 'email';
    userInput.maxLength = 50;
  }
}

function showAuthError(msgEl, error) {
  msgEl.style.display = 'block';
  if (error.code === 'DUPLICATE_USERNAME') msgEl.textContent = '该用户名已存在';
  else if (error.code === 'INVALID_USERNAME') msgEl.textContent = '用户名需为2-32位字母、数字、下划线、短横线或点';
  else if (error.code === 'WEAK_PASSWORD') msgEl.textContent = '密码至少需要6位';
  else if (error.code === 'INVALID_CREDENTIALS') msgEl.textContent = '用户名或密码错误';
  else if (error.code === 'auth/email-already-in-use' || (error.message && error.message.includes('already registered'))) msgEl.textContent = '该邮箱已注册';
  else if (error.code === 'auth/weak-password' || (error.message && error.message.includes('weak password'))) msgEl.textContent = '密码强度不够，请至少使用6位密码';
  else if (error.code === 'auth/invalid-credential' || (error.message && error.message.includes('Invalid login credentials'))) msgEl.textContent = '邮箱或密码错误';
  else msgEl.textContent = error.message || '操作失败';
}

async function handleAuthSubmit() {
  const account = document.getElementById('authUsername').value.trim();
  const password = document.getElementById('authPassword').value;
  const confirmPassword = document.getElementById('authPasswordConfirm').value;
  const msgEl = document.getElementById('authMsg');
  const localMode = isLocalAuthMode();

  if (!account) {
    msgEl.style.display = 'block';
    msgEl.textContent = localMode ? '请输入用户名' : '请输入有效的邮箱地址';
    return;
  }
  if ((!localMode && !account.includes('@')) || (localMode && !/^[\p{L}\p{N}_.-]{2,32}$/u.test(account))) {
    msgEl.style.display = 'block';
    msgEl.textContent = localMode ? '用户名需为2-32位字母、数字、下划线、短横线或点' : '请输入有效的邮箱地址';
    return;
  }
  if (!password || password.length < 6) { msgEl.style.display = 'block'; msgEl.textContent = '密码至少6位'; return; }
  if (authMode === 'register' && password !== confirmPassword) {
    msgEl.style.display = 'block';
    msgEl.textContent = '两次输入的密码不一致';
    return;
  }

  if (localMode && !window.LocalAuth) {
    msgEl.style.display = 'block';
    msgEl.textContent = '当前浏览器不支持本地账号，请更新浏览器';
    return;
  }
  if (!localMode && (!window.AnimeCloud || !window.AnimeCloud.ready)) {
    msgEl.style.display = 'block';
    msgEl.textContent = '认证服务未配置';
    return;
  }

  try {
    if (localMode) {
      const firstLocalAccount = !window.LocalAuth.hasUsers();
      const result = authMode === 'register'
        ? await window.LocalAuth.register(account, password)
        : await window.LocalAuth.login(account, password);
      localUser = result;
      syncScopedDataKeys();
      rememberAccount(result.username, null, false);
      if (authMode === 'register' && firstLocalAccount) await maybeMigrateGuestData(result.id);
      closeAuthModal();
      await refreshAfterAuthChange();
      showToast((authMode === 'register' ? '注册成功，欢迎 ' : '登录成功，欢迎 ') + result.username + ' ✓');
      return;
    }

    if (authMode === 'register') {
      var displayName = account.split('@')[0];
      await window.AnimeCloud.register(account, password, displayName);
      rememberAccount(account, null, true);
      closeAuthModal();
      clearCloudDataSessionMarker();
      await refreshAfterAuthChange();
      showToast('注册成功，欢迎 ' + displayName + ' ✓');
    } else {
      await window.AnimeCloud.login(account, password);
      rememberAccount(account, null, true);
      closeAuthModal();
      clearCloudDataSessionMarker();
      await refreshAfterAuthChange();
      showToast('登录成功，欢迎 ' + getUserDisplayName() + ' ✓');
    }
  } catch(e) {
    showAuthError(msgEl, e);
  }
}

function jsStr(s) {
  return (s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n');
}

function guestStorageKey(baseKey) {
  if (window.LocalAuthCore && window.LocalAuthCore.createUserStorageKey) {
    return window.LocalAuthCore.createUserStorageKey('guest', baseKey);
  }
  return 'offline_guest_' + baseKey;
}

function getGuestItem(baseKey) {
  var value = localStorage.getItem(guestStorageKey(baseKey));
  if (value !== null) return value;
  value = localStorage.getItem('offline_' + baseKey);
  if (value !== null) return value;
  if (baseKey === _DK) return localStorage.getItem('anime_tracker_v4');
  if (baseKey === _FK) return localStorage.getItem('anime_tracker_folders_v1');
  if (['anime_api_key', 'anime_api_key_server', 'anime_api_provider', 'anime_api_url', 'anime_api_model', 'app-theme', 'anime_compact_mode'].indexOf(baseKey) !== -1) {
    return localStorage.getItem(baseKey);
  }
  return null;
}

function hasMeaningfulGuestData() {
  for (var i = 0; i < LOCAL_SCOPED_KEYS.length; i++) {
    var value = getGuestItem(LOCAL_SCOPED_KEYS[i]);
    if (value === null || value === '') continue;
    if (LOCAL_SCOPED_KEYS[i] === 'app-theme' && value === 'anime') continue;
    if (LOCAL_SCOPED_KEYS[i] === 'anime_compact_mode' && value === '0') continue;
    try {
      var parsed = JSON.parse(value);
      if (Array.isArray(parsed) && parsed.length === 0) continue;
      if (parsed && typeof parsed === 'object' && Object.keys(parsed).length === 0) continue;
    } catch (e) {}
    return true;
  }
  return false;
}

async function maybeMigrateGuestData(userId) {
  if (localStorage.getItem(LOCAL_GUEST_MIGRATION_KEY) || !hasMeaningfulGuestData()) return;
  if (!confirm('检测到未登录时保存的本地数据，是否迁移到当前账号？')) {
    localStorage.setItem(LOCAL_GUEST_MIGRATION_KEY, JSON.stringify({ version: 1, decision: 'declined', at: new Date().toISOString() }));
    return;
  }
  var migratedKeys = [];
  for (var i = 0; i < LOCAL_SCOPED_KEYS.length; i++) {
    var baseKey = LOCAL_SCOPED_KEYS[i];
    var sourceValue = getGuestItem(baseKey);
    var targetKey = scopedStorageKeyForUser(userId, baseKey);
    if (sourceValue === null || localStorage.getItem(targetKey) !== null) continue;
    localStorage.setItem(targetKey, sourceValue);
    migratedKeys.push(baseKey);
  }
  localStorage.setItem(LOCAL_GUEST_MIGRATION_KEY, JSON.stringify({
    version: 1,
    decision: 'accepted',
    ownerId: userId,
    keys: migratedKeys,
    at: new Date().toISOString()
  }));
  if (migratedKeys.length > 0) showToast('本地数据已迁移到当前账号 ✓');
}

function scopedStorageKeyForUser(userId, baseKey) {
  if (window.LocalAuthCore && window.LocalAuthCore.createUserStorageKey) {
    return window.LocalAuthCore.createUserStorageKey(userId, baseKey);
  }
  return 'offline_' + userId + '_' + baseKey;
}

// Sync per-user API key status with server
async function syncUserApiKey(token) {
  if (!BACKEND_URL || isLocalAuthMode()) return;
  if (!token && window.AnimeCloud && window.AnimeCloud.ready) {
    token = await window.AnimeCloud.getToken();
  }
  if (!token) return;
  try {
    var resp = await fetch(BACKEND_URL + '/api/auth/api-key', {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (resp.ok) {
      var data = await resp.json();
      if (data.apiKeySet) {
        setScopedItem('anime_api_key_server', '1');
      } else {
        removeScopedItem('anime_api_key_server');
      }
    }
  } catch(e) {}
}

// ===== Remembered Accounts =====
function loadRememberedAccounts() {
  try {
    var raw = JSON.parse(localStorage.getItem(_RAK) || '[]');
    if (!Array.isArray(raw)) return [];
    var cleaned = raw.filter(function(a) { return a && a.username; }).map(function(a) {
      return { username: String(a.username), isCloud: !!a.isCloud };
    });
    if (JSON.stringify(raw) !== JSON.stringify(cleaned)) localStorage.setItem(_RAK, JSON.stringify(cleaned));
    return cleaned;
  } catch(e) { return []; }
}
function saveRememberedAccounts(list) {
  localStorage.setItem(_RAK, JSON.stringify(list));
}
function rememberAccount(username, token, isCloud) {
  var list = loadRememberedAccounts();
  list = list.filter(function(a) { return a.username.toLowerCase() !== username.toLowerCase(); });
  list.unshift({ username: username, isCloud: !!isCloud });
  if (list.length > 5) list = list.slice(0, 5);
  saveRememberedAccounts(list);
}
function forgetAccount(username) {
  var list = loadRememberedAccounts();
  list = list.filter(function(a) { return a.username.toLowerCase() !== username.toLowerCase(); });
  saveRememberedAccounts(list);
}
async function switchToRememberedAccount(username) {
  var menu = document.getElementById('authUserMenu');
  if (menu) menu.remove();
  await handleLogout(true);
  authMode = 'login';
  setAuthModeUI();
  AnimeMotion.setModalOpen(document.getElementById('authModalOverlay'), true);
  document.getElementById('authUsername').value = username;
  document.getElementById('authPassword').value = '';
  document.getElementById('authPasswordConfirm').value = '';
  document.getElementById('authMsg').style.display = 'none';
  renderAuthRememberedAccounts();
  setTimeout(function() { document.getElementById('authPassword').focus(); }, 100);
}

function showAuthUserMenu() {
  var name = getUserDisplayName();
  var menu = document.createElement('div');
  menu.id = 'authUserMenu';
  menu.style.cssText = 'position:fixed;top:56px;right:140px;z-index:300;background:var(--color-base-200);border:2px solid var(--color-primary);border-radius:10px;padding:12px;min-width:200px;box-shadow:0 8px 32px rgba(0,0,0,0.5)';
  var html = '<div style="font-weight:700;margin-bottom:10px;text-align:center;font-size:0.9rem">' + svgIcon('user') + ' ' + escapeHtml(name) + '</div>';

  var remembered = loadRememberedAccounts();
  var otherAccounts = remembered.filter(function(a) {
    return a.username.toLowerCase() !== name.toLowerCase();
  });
  if (otherAccounts.length > 0) {
    html += '<div style="font-size:0.65rem;font-weight:600;opacity:0.4;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:6px;text-align:left;padding-left:4px">已记住的账号</div>';
    html += '<div style="display:flex;flex-direction:column;gap:4px;margin-bottom:10px">';
    for (var i = 0; i < otherAccounts.length; i++) {
      var acc = otherAccounts[i];
      var icon = svgIcon(acc.isCloud ? 'cloud' : 'offline');
      html += '<div style="display:flex;align-items:center;gap:6px;padding:7px 10px;border-radius:6px;cursor:pointer;transition:background 0.15s ease;font-size:0.85rem" onclick="switchToRememberedAccount(\'' + jsStr(acc.username) + '\')" onmouseenter="this.style.background=\'color-mix(in srgb, var(--color-primary) 6%, transparent)\'" onmouseleave="this.style.background=\'transparent\'">'
        + '<span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + icon + ' ' + escapeHtml(acc.username) + '</span>'
        + '<span onclick="event.stopPropagation();forgetAccount(\'' + jsStr(acc.username) + '\');showAuthUserMenu()" style="font-size:0.7rem;opacity:0.35;cursor:pointer;padding:2px 4px" title="移除记住">✕</span>'
        + '</div>';
    }
    html += '</div>';
  }

  html += '<div style="display:flex;flex-direction:column;gap:6px">'
    + '<button onclick="handleSwitchAccount()" style="padding:8px 0;border-radius:6px;border:1px solid var(--color-primary);background:transparent;color:var(--color-primary);cursor:pointer;font-family:inherit;font-size:0.85rem;width:100%">' + svgIcon('refresh') + ' 切换其他账号</button>'
    + '<button onclick="handleLogout()" style="padding:8px 0;border-radius:6px;border:1px solid var(--color-error);background:transparent;color:var(--color-error);cursor:pointer;font-family:inherit;font-size:0.85rem;width:100%">退出登录</button>'
    + '</div>';
  menu.innerHTML = html;

  const existing = document.getElementById('authUserMenu');
  if (existing) existing.remove();
  document.body.appendChild(menu);
  setTimeout(function() {
    document.addEventListener('click', function closeMenu(e) {
      if (!menu.contains(e.target) && e.target !== document.getElementById('btnAuth')) {
        menu.remove();
        document.removeEventListener('click', closeMenu);
      }
    });
  }, 0);
}

async function handleSwitchAccount() {
  var menu = document.getElementById('authUserMenu');
  if (menu) menu.remove();
  var name = getUserDisplayName();
  if (name) rememberAccount(name, null, !isLocalAuthMode());
  await handleLogout(true);
  authMode = 'login';
  setAuthModeUI();
  AnimeMotion.setModalOpen(document.getElementById('authModalOverlay'), true);
  document.getElementById('authUsername').value = '';
  document.getElementById('authPassword').value = '';
  document.getElementById('authPasswordConfirm').value = '';
  document.getElementById('authMsg').style.display = 'none';
  renderAuthRememberedAccounts();
}

async function handleLogout(quiet) {
  var localSession = isLocalAuthMode() && !!localUser;
  var currentName = getUserDisplayName();
  if (currentName && !quiet) rememberAccount(currentName, null, !localSession);

  if (localSession) {
    window.LocalAuth.logout();
    localUser = null;
  } else if (useCloudAuth()) {
    animeList = [];
    folderList = [];
    sourceList = [];
    searchHistory = [];
    localStorage.removeItem(_DK);
    localStorage.removeItem(_FK);
    localStorage.removeItem(_SK);
    localStorage.removeItem(_SHK);
    selectedIds.clear();
    if (window.AnimeCloud && window.AnimeCloud.logout) await window.AnimeCloud.logout().catch(function() {});
  }

  localStorage.removeItem('anime_auth_token');
  localStorage.removeItem('anime_auth_username');
  removeScopedItem('anime_api_key_server');
  clearCloudDataSessionMarker();
  syncScopedDataKeys();
  if (localSession) {
    currentTheme = getScopedItem('app-theme', 'anime') || 'anime';
    compactMode = getScopedItem('anime_compact_mode', '') === '1';
    loadData();
    loadFolders();
    loadSearchHistory();
    await loadSourceList();
    applyTheme(currentTheme);
    applyCompactMode();
  }
  updateAuthUI();
  var menu = document.getElementById('authUserMenu');
  if (menu) menu.remove();
  renderFolderList();
  renderSourceList();
  renderCards();
  if (!quiet) showToast('已退出登录');
}

// ===== Cloud Data Loader =====
async function loadCloudData() {
  if (!useCloudAuth() || !window.AnimeCloud.loggedIn) return false;
  const loadUid = window.AnimeCloud.uid || '';

  showToast('正在同步云端数据...');
  const localAnimeBeforeCloud = JSON.parse(getScopedItem(_DK, '[]') || '[]');
  const localFoldersBeforeCloud = JSON.parse(getScopedItem(_FK, '[]') || '[]');
  const localSourcesBeforeCloud = JSON.parse(getScopedItem(_SK, '[]') || '[]');

  const [cloudAnime, cloudFolders, cloudSources, cloudHistory, cloudSettings] = await Promise.all([
    window.AnimeCloud.loadAnimeList(),
    window.AnimeCloud.loadFolders(),
    window.AnimeCloud.loadSources(),
    window.AnimeCloud.loadSearchHistory(),
    window.AnimeCloud.loadSettings(),
  ]);

  if (window.CloudSessionCore && window.CloudSessionCore.isStaleCloudResponse(loadUid, window.AnimeCloud.uid)) {
    return false;
  }

  if (cloudAnime !== null) {
    animeList = cloudAnime;
    for (var i = 0; i < animeList.length; i++) {
      // Normalize string IDs from Firestore to numbers for strict equality comparisons
      var nid = parseInt(animeList[i].id, 10);
      if (!isNaN(nid)) animeList[i].id = nid;
      if (!animeList[i].category || VALID_CATEGORIES.indexOf(animeList[i].category) < 0) {
        animeList[i].category = DEFAULT_CATEGORY;
      }
      normalizeAnimeProgressStatus(animeList[i]);
    }
    setScopedItem(_DK, JSON.stringify(animeList));
  }
  if (cloudFolders !== null) {
    folderList = cloudFolders;
    for (var fi = 0; fi < folderList.length; fi++) {
      var fid = parseInt(folderList[fi].id, 10);
      if (!isNaN(fid)) folderList[fi].id = fid;
    }
    setScopedItem(_FK, JSON.stringify(folderList));
  }
  if (cloudSources !== null) {
    sourceList = cloudSources;
    for (var si = 0; si < sourceList.length; si++) {
      var sid = parseInt(sourceList[si].id, 10);
      if (!isNaN(sid)) sourceList[si].id = sid;
    }
    setScopedItem(_SK, JSON.stringify(sourceList));
  }
  if (cloudHistory !== null && cloudHistory.length > 0) {
    searchHistory = cloudHistory;
    setScopedItem(_SHK, JSON.stringify(searchHistory));
  } else if (cloudHistory !== null && cloudHistory.length === 0) {
    // Keep local history if cloud is empty (new user)
  }
  if (cloudSettings) {
    if (cloudSettings.apiKey) setScopedItem('anime_api_key', cloudSettings.apiKey);
    if (cloudSettings.apiProvider) setScopedItem('anime_api_provider', cloudSettings.apiProvider);
    if (cloudSettings.apiUrl) setScopedItem('anime_api_url', cloudSettings.apiUrl);
    if (cloudSettings.apiModel) setScopedItem('anime_api_model', cloudSettings.apiModel);
    if (cloudSettings.theme) { currentTheme = cloudSettings.theme; applyTheme(currentTheme); }
  }

  // Auto-migrate localStorage data to cloud if cloud is empty
  if (cloudAnime !== null && cloudAnime.length === 0 && cloudFolders !== null && cloudFolders.length === 0) {
    const localAnime = localAnimeBeforeCloud;
    if (localAnime.length > 0) {
      showToast('检测到本地数据，正在上传到云端...');
      animeList = localAnime;
      await saveData();
      // Force immediate sync
      clearTimeout(_cloudSyncTimer);
      await window.AnimeCloud.batchSaveAnime(localAnime);
      const localFolders = localFoldersBeforeCloud;
      if (localFolders.length > 0) {
        folderList = localFolders;
        saveFolders();
        await window.AnimeCloud.saveAllFolders(localFolders);
      }
      const localSources = localSourcesBeforeCloud;
      if (localSources.length > 0) {
        sourceList = localSources;
        saveSourceList();
        await window.AnimeCloud.saveAllSources(localSources);
      }
      showToast('本地数据已上传到云端 ✓');
    }
  }

  if (window.CloudSessionCore && window.CloudSessionCore.isStaleCloudResponse(loadUid, window.AnimeCloud.uid)) {
    return false;
  }

  renderFolderList();
  renderSourceList();
  renderCards();
  _cloudDataLoadedForUid = loadUid;
  sessionStorage.setItem(CLOUD_SESSION_MARKER_KEY, loadUid);
  sessionStorage.removeItem('cloud_synced_session');
  showToast('云端数据同步完成 ✓');
  return true;
}

// Load Supabase config from server (keeps secrets out of source code)
async function loadSupabaseConfig() {
  try {
    var resp = await fetch(BACKEND_URL + '/api/config');
    if (resp.ok) {
      var cfg = await resp.json();
      if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
        window.SUPABASE_URL = cfg.supabaseUrl;
        window.SUPABASE_ANON_KEY = cfg.supabaseAnonKey;
        return;
      }
    }
  } catch(e) {
    console.warn('无法加载 Supabase 配置，云端功能不可用');
  }
  window.SUPABASE_URL = '';
  window.SUPABASE_ANON_KEY = '';
}

// Init Supabase or browser-local auth
function initAuth() {
  var _authResolved = false;
  _initAuthReady = new Promise(function(resolve) {
    if (useCloudAuth()) {
      window.AnimeCloud.onAuthChange(async function() {
        await refreshAfterAuthChange();
        if (!_authResolved) { _authResolved = true; resolve(); }
      });
      window.AnimeCloud.init({ url: window.SUPABASE_URL, anonKey: window.SUPABASE_ANON_KEY });
      updateAuthUI();
      return;
    }

    localUser = window.LocalAuth ? window.LocalAuth.currentUser() : null;
    syncScopedDataKeys();
    refreshAfterAuthChange().then(function() {
      if (!_authResolved) { _authResolved = true; resolve(); }
    }).catch(function(error) {
      console.error('本地账号初始化失败：', error);
      if (!_authResolved) { _authResolved = true; resolve(); }
    });
  });
}
