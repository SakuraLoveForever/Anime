// data-store: browser application module. Load order is defined in index.html.
function refreshAppViews() {
  updateAuthUI();
  renderFolderList();
  renderSourceList();
  renderCards();
  applyCompactMode();
}

function loadData() {
  try { animeList = JSON.parse(getScopedItem(_DK, '[]') || '[]'); } catch(e) { animeList = []; }
  var fixed = false;
  for (var i = 0; i < animeList.length; i++) {
    var a = animeList[i];
    // Normalize string IDs (from old cloud sessions) to numbers
    var nid = parseInt(a.id, 10);
    if (!isNaN(nid) && typeof a.id === 'string') { a.id = nid; fixed = true; }
    if (!a.category || VALID_CATEGORIES.indexOf(a.category) < 0) {
      a.category = DEFAULT_CATEGORY;
      fixed = true;
    }
    var beforeStatus = a.status;
    var beforeEpisodes = JSON.stringify(a.watchedEpisodes || []);
    normalizeAnimeProgressStatus(a);
    if (a.status !== beforeStatus || JSON.stringify(a.watchedEpisodes || []) !== beforeEpisodes) fixed = true;
  }
  if (fixed) saveData();
  // Migrate from old key
  if (animeList.length === 0 && !isCloudDataMode() && !localUser) {
    try {
      const old = localStorage.getItem('anime_tracker_v4');
      if (old) { animeList = JSON.parse(old); saveData(); }
    } catch(e) {}
  }
}
function saveData() {
  for (var i = 0; i < animeList.length; i++) normalizeAnimeProgressStatus(animeList[i]);
  setScopedItem(_DK, JSON.stringify(animeList));
  return syncAnimeToCloud();
}
// Serialize cloud sync so older saves cannot finish after and overwrite newer category changes.
var _cloudSyncTimer = null;
var _cloudSyncInFlight = false;
var _cloudSyncPending = false;
var _cloudSyncPromise = Promise.resolve();
async function syncAnimeToCloud() {
  if (!useCloudAuth() || !window.AnimeCloud.loggedIn) return Promise.resolve();
  clearTimeout(_cloudSyncTimer);
  _cloudSyncPending = true;
  if (_cloudSyncInFlight) return _cloudSyncPromise;
  _cloudSyncPromise = (async function drainAnimeSync() {
    _cloudSyncInFlight = true;
    try {
      while (_cloudSyncPending) {
        _cloudSyncPending = false;
        var snapshot = JSON.parse(JSON.stringify(animeList));
        await window.AnimeCloud.batchSaveAnime(snapshot);
      }
    } catch(e) {
      console.error('Cloud sync error:', e);
      showToast('云端同步失败：' + e.message);
    } finally {
      _cloudSyncInFlight = false;
    }
  })();
  return _cloudSyncPromise;
}
function loadFolders() {
  try { folderList = JSON.parse(getScopedItem(_FK, '[]') || '[]'); } catch(e) { folderList = []; }
  var ff = false;
  for (var fi = 0; fi < folderList.length; fi++) {
    var fid = parseInt(folderList[fi].id, 10);
    if (!isNaN(fid) && typeof folderList[fi].id === 'string') { folderList[fi].id = fid; ff = true; }
  }
  if (ff) saveFolders();
  // Migrate from old key
  if (folderList.length === 0 && !isCloudDataMode() && !localUser) {
    try {
      const old = localStorage.getItem('anime_tracker_folders_v1');
      if (old) { folderList = JSON.parse(old); saveFolders(); }
    } catch(e) {}
  }
}
function saveFolders() {
  setScopedItem(_FK, JSON.stringify(folderList));
  syncFoldersToCloud();
}
var _cloudFolderTimer = null;
function syncFoldersToCloud() {
  if (!useCloudAuth() || !window.AnimeCloud.loggedIn) return;
  clearTimeout(_cloudFolderTimer);
  window.AnimeCloud.saveAllFolders(folderList).catch(function(e) {
    console.error('Cloud folder sync error:', e);
  });
}
async function loadSourceList() {
  // 1. Load built-in sources as base (deep copy from constant)
  sourceList = BUILTIN_SOURCES.map(function(s) {
    return { id: s.id, name: s.name, url: s.url, enabled: s.enabled, builtin: true };
  });

  // 2. Load custom sources from localStorage (user-added only)
  var customSources = [];
  try { customSources = JSON.parse(getScopedItem(_SK, '[]') || '[]'); } catch(e) { customSources = []; }

  // 3. Build URL set of built-in sources for dedup
  var builtinUrls = {};
  var builtinById = {};
  for (var i = 0; i < sourceList.length; i++) {
    builtinUrls[sourceList[i].url.trim().toLowerCase()] = i;
    builtinById[sourceList[i].id] = i;
  }

  var newCustoms = [];
  for (var ci = 0; ci < customSources.length; ci++) {
    var cs = customSources[ci];
    // Normalize ID
    var nid = parseInt(cs.id, 10);
    if (!isNaN(nid) && typeof cs.id === 'string') { cs.id = nid; }
    // Match built-in by ID first, then by URL
    if (cs.builtin || isBuiltinSource(cs.id)) {
      // Saved built-in state — apply enabled setting
      var idx = builtinById[cs.id];
      if (idx !== undefined) sourceList[idx].enabled = cs.enabled !== false;
    } else {
      var csUrl = (cs.url || '').trim().toLowerCase();
      var urlMatchIdx = builtinUrls[csUrl];
      if (urlMatchIdx !== undefined) {
        // Old-format source that matches a built-in by URL — apply enabled state
        sourceList[urlMatchIdx].enabled = cs.enabled !== false;
      } else {
        // Genuinely custom source — add to list
        newCustoms.push({ id: cs.id, name: cs.name, url: cs.url, enabled: cs.enabled !== false, builtin: false });
      }
    }
  }
  // Append custom sources after built-in
  sourceList = sourceList.concat(newCustoms);

  // Migrate from old version keys (only for custom sources)
  if (customSources.length === 0) {
    var migrated = false;
    try {
      var oldSettings = JSON.parse(getScopedItem('anime_tracker_settings_v2', '{}') || '{}');
      var hidden = oldSettings.hiddenBuiltIn || [];
      var nameOverrides = oldSettings.builtInNames || {};
      var urlOverrides = oldSettings.builtInUrls || {};
      var enabled = oldSettings.enabledSources || [];
      var customDefs = oldSettings.customSources || [];
      // Apply built-in overrides
      var oldBuiltInDefs = [
        { key: 'bgm.tv', id: 'builtin_bgm' },
        { key: 'myanimelist.net', id: 'builtin_mal' },
        { key: 'bilibili', id: 'builtin_bilibili' },
      ];
      for (var obi = 0; obi < oldBuiltInDefs.length; obi++) {
        var ob = oldBuiltInDefs[obi];
        if (hidden.indexOf(ob.key) !== -1) {
          // disable if hidden
          var obIdx = builtinById[ob.id];
          if (obIdx !== undefined) sourceList[obIdx].enabled = false;
        }
        if (nameOverrides[ob.key]) {
          var nIdx = builtinById[ob.id];
          if (nIdx !== undefined) sourceList[nIdx].name = nameOverrides[ob.key];
        }
        if (urlOverrides[ob.key]) {
          var uIdx = builtinById[ob.id];
          if (uIdx !== undefined) sourceList[uIdx].url = urlOverrides[ob.key];
        }
      }
      // Migrate old custom sources
      for (var csi = 0; csi < customDefs.length; csi++) {
        var csd = customDefs[csi];
        sourceList.push({ id: Date.now() + Math.random(), name: csd.name, url: csd.searchUrl, enabled: true, builtin: false });
        migrated = true;
      }
      if (migrated) saveSourceList();
    } catch(e) {}
  }

  // Fallback: fetch from server's custom-sources.json
  if (newCustoms.length === 0 && customSources.length === 0) {
    try {
      var resp = await fetch(BACKEND_URL + '/api/custom-sources');
      if (resp.ok) {
        var serverSources = await resp.json();
        for (var ssi = 0; ssi < serverSources.length; ssi++) {
          var ss = serverSources[ssi];
          if (!isBuiltinSource(ss.id)) {
            sourceList.push({ id: ss.id, name: ss.name, url: ss.searchUrl, enabled: true, builtin: false });
          }
        }
        if (serverSources.length > 0) saveSourceList();
      }
    } catch(e) {}
  }
}
function saveSourceList() {
  // Only persist custom (non-builtin) sources
  var customOnly = [];
  for (var i = 0; i < sourceList.length; i++) {
    if (!sourceList[i].builtin) {
      customOnly.push({ id: sourceList[i].id, name: sourceList[i].name, url: sourceList[i].url, enabled: sourceList[i].enabled !== false });
    } else {
      // Persist built-in enabled state so it survives across refreshes
      customOnly.push({ id: sourceList[i].id, builtin: true, enabled: sourceList[i].enabled !== false });
    }
  }
  setScopedItem(_SK, JSON.stringify(customOnly));
  syncSourcesToCloud();
}
var _cloudSourceTimer = null;
function syncSourcesToCloud() {
  if (!useCloudAuth() || !window.AnimeCloud.loggedIn) return;
  clearTimeout(_cloudSourceTimer);
  window.AnimeCloud.saveAllSources(sourceList).catch(function(e) {
    console.error('Cloud source sync error:', e);
  });
}
