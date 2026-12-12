// backend: browser application module. Load order is defined in index.html.
// ===== Backend =====
function ensureBackendHealthMonitor() {
  if (backendHealthMonitor) return backendHealthMonitor;
  if (!window.BackendHealthCore) {
    console.error('后端检测模块未加载');
    return null;
  }
  backendHealthMonitor = window.BackendHealthCore.createBackendHealthMonitor({
    probe: async function () {
      const resp = await fetch(BACKEND_URL + '/api/ping', { signal: AbortSignal.timeout(3000) });
      return resp.ok;
    },
    onStatus: function (status) {
      backendOnline = status.state === 'online';
      updateBackendStatus(status.state);
    },
  });
  return backendHealthMonitor;
}

async function checkBackend(force) {
  const monitor = ensureBackendHealthMonitor();
  if (!monitor) return false;
  const online = await (force ? monitor.retryNow() : monitor.start());
  if (online) await loadSourceList();
  return online;
}

function updateBackendStatus(state) {
  const el = document.getElementById('backendStatus');
  const label = document.getElementById('backendLabel');
  if (!el || !label) return;
  const currentState = state || (backendOnline ? 'online' : 'offline');
  el.classList.toggle('online', currentState === 'online');
  el.classList.toggle('offline', currentState !== 'online');
  el.classList.toggle('checking', currentState === 'checking');
  label.textContent = currentState === 'checking'
    ? '正在检测后端…'
    : (backendOnline ? '后端已连接' : '后端未连接');
}

async function backendSearch(q) {
  if (!backendOnline) return [];
  try {
    var enabledIds = sourceList.filter(function(s) { return s.enabled !== false; }).map(function(s) { return s.id; });
    var params = 'q=' + encodeURIComponent(q);
    var categoryEl = document.getElementById('mCategory');
    if (categoryEl && categoryEl.value) params += '&category=' + encodeURIComponent(categoryEl.value);
    if (enabledIds.length > 0) params += '&sources=' + enabledIds.join(',');
    // Also pass custom URLs for each source
    for (var i = 0; i < sourceList.length; i++) {
      var s = sourceList[i];
      if (s.enabled !== false) params += '&url_' + encodeURIComponent(s.id) + '=' + encodeURIComponent(s.url);
    }
    var resp = await fetch(BACKEND_URL + '/api/search?' + params, { signal: AbortSignal.timeout(15000) });
    if (!resp.ok) return [];
    var data = await resp.json();
    return data.results || [];
  } catch(e) { return []; }
}

async function backendFetchUrls(urls) {
  if (!backendOnline) return [];
  try {
    const resp = await fetch(BACKEND_URL + '/api/fetch-urls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ urls }),
      signal: AbortSignal.timeout(20000)
    });
    if (!resp.ok) return [];
    const data = await resp.json();
    return data.map((r, i) => { r._url = urls[i] || ''; return r; });
  } catch(e) { return []; }
}

async function aiEnrich(title, categoryOverride) {
  if (!backendOnline) throw new Error('后端未连接');
  const apiKey = getScopedItem('anime_api_key', '') || '';
  const apiUrl = getScopedItem('anime_api_url', 'https://api.deepseek.com') || 'https://api.deepseek.com';
  const categoryEl = document.getElementById('mCategory');
  const category = categoryOverride || (categoryEl ? categoryEl.value : '');
  const resp = await fetch(BACKEND_URL + '/api/ai-enrich', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, category, apiKey, apiUrl, model: getConfiguredApiModel() }),
    signal: AbortSignal.timeout(60000)
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${resp.status}`);
  }
  return resp.json();
}
