// settings: browser application module. Load order is defined in index.html.
// ===== Settings =====
function isApiKeyConfigured() {
  return !!(getScopedItem('anime_api_key', '') || getScopedItem('anime_api_key_server', ''));
}

function openSettingsModal() {
  document.getElementById('settingsBackendUrl').value = BACKEND_URL;
  var provider = getScopedItem('anime_api_provider', 'deepseek') || 'deepseek';
  document.getElementById('settingsApiProvider').value = provider;
  document.getElementById('settingsApiUrl').value = getScopedItem('anime_api_url', 'https://api.deepseek.com') || 'https://api.deepseek.com';
  document.getElementById('settingsApiKey').value = getScopedItem('anime_api_key', '') || '';
  populateDeepSeekModelOptions();
  var savedModel = getScopedItem('anime_api_model', '') || '';
  document.getElementById('settingsApiModel').value = window.DeepSeekModelCore
    ? window.DeepSeekModelCore.normalizeDeepSeekModel(savedModel)
    : (savedModel || 'deepseek-flash');
  document.getElementById('settingsApiModelCustom').value = savedModel;
  updateSettingsApiModelUI();
  AnimeMotion.setModalOpen(document.getElementById('settingsModalOverlay'), true);
}

function closeSettingsModal() {
  AnimeMotion.setModalOpen(document.getElementById('settingsModalOverlay'), false);
}

// ===== Log Panel =====
let logAutoRefreshTimer = null;
function openLogPanel() {
  AnimeMotion.setModalOpen(document.getElementById('logModalOverlay'), true);
  loadLogs();
  toggleLogAutoRefresh();
}
function closeLogPanel() {
  AnimeMotion.setModalOpen(document.getElementById('logModalOverlay'), false);
  if (logAutoRefreshTimer) { clearInterval(logAutoRefreshTimer); logAutoRefreshTimer = null; }
}
function toggleLogAutoRefresh() {
  if (logAutoRefreshTimer) { clearInterval(logAutoRefreshTimer); logAutoRefreshTimer = null; }
  if (document.getElementById('logAutoRefresh').checked) {
    logAutoRefreshTimer = setInterval(loadLogs, 3000);
  }
}
async function loadLogs() {
  const view = document.getElementById('logView');
  if (!view) return;
  const level = document.getElementById('logLevel').value;
  const lines = document.getElementById('logLines').value;
  try {
    const resp = await fetch(BACKEND_URL + '/api/logs?lines=' + encodeURIComponent(lines) + '&level=' + encodeURIComponent(level));
    const data = await resp.json();
    if (data.error) { view.textContent = '读取失败：' + data.error; return; }
    view.textContent = (data.logs || []).join('\n') || '（暂无日志）';
    document.getElementById('logFile').textContent = data.file || '';
    document.getElementById('logFooter').textContent = '共 ' + data.total + ' 条 · 当前显示 ' + (data.logs || []).length + ' 条';
  } catch (e) {
    view.textContent = '读取日志失败：' + e.message;
  }
}
async function clearLogs() {
  if (!confirm('确定要清空后端日志文件吗？此操作不可撤销。')) return;
  try {
    await fetch(BACKEND_URL + '/api/logs/clear', { method: 'POST' });
    showToast('日志已清空 ✓');
    loadLogs();
  } catch (e) { showToast('清空失败：' + e.message); }
}
function downloadLogs() {
  const text = (document.getElementById('logView').textContent || '');
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'anime-logs-' + new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-') + '.txt';
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function updateSettingsApiUrl() {
  const provider = document.getElementById('settingsApiProvider').value;
  const urlInput = document.getElementById('settingsApiUrl');
  if (provider === 'deepseek') urlInput.value = 'https://api.deepseek.com';
  updateSettingsApiModelUI();
}

function populateDeepSeekModelOptions() {
  var select = document.getElementById('settingsApiModel');
  if (!select || !window.DeepSeekModelCore) return;
  select.innerHTML = window.DeepSeekModelCore.getDeepSeekModelOptions().map(function (model) {
    return '<option value="' + model.id + '">' + model.label + '</option>';
  }).join('');
}

function updateSettingsApiModelHint() {
  var select = document.getElementById('settingsApiModel');
  var hint = document.getElementById('settingsApiModelHint');
  if (!select || !hint || !window.DeepSeekModelCore) return;
  var model = window.DeepSeekModelCore.getDeepSeekModelOptions().find(function (option) {
    return option.id === select.value;
  });
  hint.textContent = model ? model.description : '';
}

function updateSettingsApiModelUI() {
  var provider = document.getElementById('settingsApiProvider').value;
  var label = document.getElementById('settingsApiModelLabel');
  var select = document.getElementById('settingsApiModel');
  var customInput = document.getElementById('settingsApiModelCustom');
  var hint = document.getElementById('settingsApiModelHint');
  var isDeepSeek = provider === 'deepseek';
  if (label) label.textContent = isDeepSeek ? 'DeepSeek 模型' : '模型名称';
  if (select) select.style.display = isDeepSeek ? '' : 'none';
  if (customInput) customInput.style.display = isDeepSeek ? 'none' : '';
  if (hint) hint.textContent = isDeepSeek
    ? (hint.textContent || '统一使用最新 DeepSeek Flash')
    : '自定义兼容接口请填写该接口支持的模型名称';
  if (isDeepSeek) updateSettingsApiModelHint();
}

function getConfiguredApiModel() {
  var provider = getScopedItem('anime_api_provider', 'deepseek') || 'deepseek';
  var model = getScopedItem('anime_api_model', '') || '';
  if (provider === 'deepseek' && window.DeepSeekModelCore) {
    return window.DeepSeekModelCore.normalizeDeepSeekModel(model);
  }
  return model || 'deepseek-flash';
}

function toggleApiKeyVisibility() {
  const input = document.getElementById('settingsApiKey');
  input.type = input.type === 'password' ? 'text' : 'password';
}

async function testAiApi() {
  var key = document.getElementById('settingsApiKey').value.trim();
  if (!key) { showToast('请先输入 API Key'); return; }
  var model = document.getElementById('settingsApiProvider').value === 'deepseek'
    ? document.getElementById('settingsApiModel').value
    : document.getElementById('settingsApiModelCustom').value.trim();
  model = (model || getConfiguredApiModel());
  var resultDiv = document.getElementById('aiTestResult');
  resultDiv.style.display = 'block';
  resultDiv.style.color = 'var(--color-base-content)';
  resultDiv.style.opacity = '0.7';
  resultDiv.textContent = '正在测试 DeepSeek API（' + model + '）...';

  if (!backendOnline) {
    resultDiv.style.color = 'var(--color-warning, #f59e0b)';
    resultDiv.style.opacity = '1';
    resultDiv.textContent = '后端未连接，无法测试 API（在线版需本地搭建后端才能使用 AI 功能，参见 README）';
    return;
  }

  try {
    var testResp = await fetch(BACKEND_URL + '/api/test-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: key, model: model })
    });
    if (testResp.ok) {
      var data = await testResp.json();
      resultDiv.style.color = 'var(--color-success)';
      resultDiv.style.opacity = '1';
      resultDiv.innerHTML = '✓ API 连接成功！模型：' + (data.model || model);
    } else {
      var err = await testResp.json().catch(function() { return { error: 'HTTP ' + testResp.status }; });
      resultDiv.style.color = 'var(--color-error)';
      resultDiv.style.opacity = '1';
      resultDiv.textContent = '✗ API 测试失败：' + (err.error || '未知错误');
    }
  } catch(e) {
    resultDiv.style.color = 'var(--color-error)';
    resultDiv.style.opacity = '1';
    resultDiv.textContent = '✗ 错误：' + e.message;
  }
}

async function saveSettings() {
  const backendUrl = document.getElementById('settingsBackendUrl').value.trim().replace(/\/+$/, '');
  const provider = document.getElementById('settingsApiProvider').value;
  const url = document.getElementById('settingsApiUrl').value.trim();
  const key = document.getElementById('settingsApiKey').value.trim();
  const selectedModel = provider === 'deepseek'
    ? (window.DeepSeekModelCore
      ? window.DeepSeekModelCore.normalizeDeepSeekModel(document.getElementById('settingsApiModel').value)
      : 'deepseek-flash')
    : (document.getElementById('settingsApiModelCustom').value.trim() || 'deepseek-flash');

  // Update backend URL
  if (backendUrl !== BACKEND_URL) {
    BACKEND_URL = backendUrl;
    if (backendUrl) {
      localStorage.setItem('anime_backend_url', backendUrl);
    } else {
      localStorage.removeItem('anime_backend_url');
    }
  }

  setScopedItem('anime_api_provider', provider);
  setScopedItem('anime_api_url', url);
  setScopedItem('anime_api_model', selectedModel);
  if (key) { setScopedItem('anime_api_key', key); setScopedItem('anime_api_key_server', '1'); }
  else { removeScopedItem('anime_api_key'); removeScopedItem('anime_api_key_server'); }
  // Sync API key to server
  var authToken = await getAuthToken();
  if (authToken && BACKEND_URL) {
    fetch(BACKEND_URL + '/api/auth/api-key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken },
      body: JSON.stringify({ apiKey: key, apiProvider: provider, apiUrl: url, apiModel: selectedModel })
    }).catch(function(e) { console.error('API key sync error:', e); });
  }
  // Sync settings to cloud
  if (useCloudAuth() && window.AnimeCloud.loggedIn) {
    window.AnimeCloud.saveSettings({ apiKey: key, apiProvider: provider, apiUrl: url, apiModel: selectedModel, theme: currentTheme }).catch(function(e) {
      console.error('Cloud settings sync error:', e);
    });
  }
  closeSettingsModal();
  if (backendUrl) checkBackend(true);
  showToast('设置已保存 ✓');
}

// ===== Export / Import =====
async function exportAllData() {
  const data = {
    version: 2,
    exportedAt: new Date().toISOString(),
    animeList: animeList,
    folderList: folderList,
    sourceList: sourceList,
    searchHistory: searchHistory,
    settings: {
      theme: currentTheme,
      cloudMode: cloudMode ? 'online' : 'offline',
      backendUrl: BACKEND_URL,
      apiProvider: getScopedItem('anime_api_provider', 'deepseek') || 'deepseek',
      apiUrl: getScopedItem('anime_api_url', 'https://api.deepseek.com') || 'https://api.deepseek.com',
      apiModel: getConfiguredApiModel(),
      apiKey: getScopedItem('anime_api_key', '') || ''
    }
  };
  var now = new Date();
  var pad = function(n) { return (n < 10 ? '0' : '') + n; };
  var filename = 'anime-backup-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '_' + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds()) + '.json';
  var jsonStr = JSON.stringify(data, null, 2);

  // Try File System Access API first (Chromium browsers)
  if (window.showSaveFilePicker) {
    try {
      var handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: 'JSON 文件', accept: { 'application/json': ['.json'] } }]
      });
      var writable = await handle.createWritable();
      await writable.write(jsonStr);
      await writable.close();
      showToast('数据已导出 ✓');
      return;
    } catch (e) {
      if (e.name === 'AbortError') return; // User cancelled
      // Fall through to legacy download
    }
  }

  // Legacy fallback
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('数据已导出 ✓');
}

async function importAllData() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.style.display = 'none';
  document.body.appendChild(input);
  input.onchange = async function(e) {
    const file = e.target.files[0];
    document.body.removeChild(input);
    if (!file) return;
    try {
      let text = await file.text();
      // Strip BOM
      if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);

      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        showToast('文件不是有效的 JSON 格式，请检查文件是否完整 ✗');
        return;
      }

      if (!data.version || !data.animeList) {
        showToast('无效的备份文件格式（缺少 version 或 animeList） ✗');
        return;
      }

      if (!confirm('导入将覆盖当前所有数据（番剧 ' + data.animeList.length + ' 部、收藏夹 ' + (data.folderList ? data.folderList.length : 0) + ' 个、搜索源 ' + (data.sourceList ? data.sourceList.length : 0) + ' 个），确定继续？')) return;

      // Restore anime list
      animeList = data.animeList;
      for (var i = 0; i < animeList.length; i++) {
        if (!animeList[i].category || VALID_CATEGORIES.indexOf(animeList[i].category) < 0) {
          animeList[i].category = DEFAULT_CATEGORY;
        }
        normalizeAnimeProgressStatus(animeList[i]);
      }
      await saveData();

      // Restore folders
      if (data.folderList && Array.isArray(data.folderList)) {
        folderList = data.folderList;
        setScopedItem(_FK, JSON.stringify(folderList));
      }

      // Restore sources
      if (data.sourceList && Array.isArray(data.sourceList)) {
        sourceList = data.sourceList;
        setScopedItem(_SK, JSON.stringify(sourceList));
      }

      // Restore search history
      if (data.searchHistory && Array.isArray(data.searchHistory)) {
        searchHistory = data.searchHistory;
        setScopedItem(_SHK, JSON.stringify(searchHistory));
      }

      // Restore settings
      if (data.settings) {
        if (data.settings.theme) {
          currentTheme = data.settings.theme;
          setScopedItem('app-theme', currentTheme);
          applyTheme(currentTheme);
        }
        if (data.settings.backendUrl) {
          BACKEND_URL = data.settings.backendUrl;
          localStorage.setItem('anime_backend_url', BACKEND_URL);
        }
        if (data.settings.apiProvider) setScopedItem('anime_api_provider', data.settings.apiProvider);
        if (data.settings.apiUrl) setScopedItem('anime_api_url', data.settings.apiUrl);
        if (data.settings.apiModel) setScopedItem('anime_api_model', data.settings.apiModel);
        if (data.settings.apiKey) setScopedItem('anime_api_key', data.settings.apiKey);
      }

      // Sync to cloud if logged in
      if (useCloudAuth() && window.AnimeCloud.loggedIn) {
        showToast('正在同步到云端...');
        const syncTasks = [
          { name: '番剧', fn: function() { return window.AnimeCloud.batchSaveAnime(animeList); } },
          { name: '收藏夹', fn: function() { return window.AnimeCloud.saveAllFolders(folderList); } },
          { name: '搜索源', fn: function() { return window.AnimeCloud.saveAllSources(sourceList); } },
          { name: '历史', fn: function() { return window.AnimeCloud.saveSearchHistory(searchHistory); } },
          { name: '设置', fn: function() { return window.AnimeCloud.saveSettings({
            apiKey: getScopedItem('anime_api_key', '') || '',
            apiProvider: getScopedItem('anime_api_provider', 'deepseek') || 'deepseek',
            apiUrl: getScopedItem('anime_api_url', '') || '',
            apiModel: getConfiguredApiModel(),
            theme: currentTheme
          }); } }
        ];
        var syncErrors = [];
        for (var si = 0; si < syncTasks.length; si++) {
          try { await syncTasks[si].fn(); } catch(e) { syncErrors.push(syncTasks[si].name + ': ' + e.message); }
        }
        if (syncErrors.length > 0) {
          console.error('Cloud sync errors:', syncErrors);
        }
      }

      // Refresh UI
      renderFolderList();
      renderCards();
      closeSettingsModal();
      showToast('数据已导入 ✓');
    } catch (err) {
      console.error('Import error:', err);
      showToast('导入失败：' + (err.message || '文件格式错误') + ' ✗');
    }
  };
  input.click();
}

let _undoAction = null;

// ===== Undo =====
function pushUndo(action) {
  _undoAction = action;
}

async function undoLastAction() {
  if (!_undoAction) { showToast('没有可撤销的操作'); return; }
  var a = _undoAction;
  _undoAction = null;
  if (a.type === 'add' && a.ids) {
    for (var i = 0; i < a.ids.length; i++) {
      animeList = animeList.filter(function(x) { return x.id !== a.ids[i]; });
    }
    renderCards(); await saveData();
    showToast('已撤销添加 ' + a.ids.length + ' 部番剧 ✓');
  } else if (a.type === 'delete' && a.items) {
    for (var i = 0; i < a.items.length; i++) {
      animeList.push(a.items[i]);
    }
    renderCards(); await saveData();
    showToast('已撤销删除 ' + a.items.length + ' 部番剧 ✓');
  } else if (a.type === 'edit' && a.id && a.before) {
    var target = animeList.find(function(x) { return x.id === a.id; });
    if (target) {
      Object.assign(target, a.before);
      renderCards(); await saveData();
      showToast('已撤销编辑 ✓');
    }
  } else {
    showToast('无法撤销该操作');
  }
}

// ===== Toast =====
function showToast(msg, undoAction) {
  var container = document.getElementById('toastContainer');
  var toast = document.createElement('div');
  toast.className = 'toast';
  if (undoAction) {
    pushUndo(undoAction);
    toast.innerHTML = '<span>' + msg + '</span><button class="toast-undo" onclick="undoLastAction();this.closest(\'.toast\').remove()">撤销</button>';
  } else {
    _undoAction = null;
    toast.textContent = msg;
  }
  container.appendChild(toast);
  setTimeout(function() { if (toast.parentElement) toast.remove(); }, 4000);
}

// ===== File Protocol Warning =====
(function() {
  if (window.location.protocol === 'file:') {
    const banner = document.createElement('div');
    banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;background:color-mix(in srgb, var(--color-error) 92%, transparent);color:var(--color-error-content);text-align:center;padding:10px 16px;font-size:0.85rem;font-weight:600;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);';
    banner.innerHTML = '检测到通过 file:// 协议打开，番剧数据无法与 localhost:3456 共享。请使用 <code style="background:rgba(255,255,255,0.2);padding:2px 8px;border-radius:4px;">start.bat</code> 启动以读取已保存的数据。 <button onclick="this.parentElement.remove()" style="margin-left:12px;background:rgba(255,255,255,0.2);border:none;color:var(--color-error-content);padding:4px 12px;border-radius:4px;cursor:pointer;font-size:0.8rem;">✕ 关闭</button>';
    document.body.prepend(banner);
  }
})();
