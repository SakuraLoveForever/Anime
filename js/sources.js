// sources: browser application module. Load order is defined in index.html.
// ===== Sources =====
function renderSourceList() {
  const container = document.getElementById('sidebarSources');
  if (!container) return;
  container.innerHTML = sourceList.map(s => {
    var delBtn = s.builtin ? '' : `<button class="src-del" aria-label="删除 ${escapeHtml(s.name)}" title="删除来源">${svgIcon('trash')}</button>`;
    return `<div class="sidebar-source-item${s.enabled !== false ? ' enabled' : ''}" title="${escapeHtml(s.name)}${s.builtin ? ' · 内置' : ''}${s.enabled !== false ? ' · 已启用' : ' · 已禁用'}">
      <span class="src-dot"></span>
      <span class="src-name">${escapeHtml(s.name)}</span>
      ${delBtn}
    </div>`;
  }).join('');
  [...container.children].forEach((row, index) => {
    const source = sourceList[index];
    row.onclick = () => toggleSource(source.id);
    const remove = row.querySelector('.src-del');
    if (remove) remove.onclick = event => { event.stopPropagation(); deleteSource(source.id); };
  });
}

function renderSourceManagerList() {
  var container = document.getElementById('sourceManagerList');
  var countEl = document.getElementById('sourceTotalCount');
  if (countEl) countEl.textContent = '(' + sourceList.length + ')';
  if (!container) return;
  const focused = document.activeElement;
  const focusedRow = container.contains(focused) ? focused.closest('[data-source-index]') : null;
  const focusedSourceId = focusedRow?._sourceId;
  const focusedAction = ['source-test-btn', 'source-toggle-btn', 'source-delete-btn'].find(name => focused.classList.contains(name));
  const focusSelector = focusedAction ? '.' + focusedAction : focused.type === 'checkbox' ? 'input[type="checkbox"]' : null;
  if (sourceList.length === 0) {
    container.innerHTML = '<div class="source-empty">暂无搜索来源</div>';
    return;
  }
  updateSourceSelectUI();
  var html = '';
  for (var i = 0; i < sourceList.length; i++) {
    var s = sourceList[i];
    var isBuiltin = s.builtin === true;
    var enabled = s.enabled !== false;
    var dotColor = enabled ? 'var(--color-success)' : 'var(--color-base-content)';
    var dotOpacity = enabled ? '1' : '0.25';
    var toggleLabel = enabled ? '已启用' : '已禁用';
    var isSel = _sourceSelectMode && _selectedSourceIds.has(s.id) && !isBuiltin;
    var bg = isSel ? 'color-mix(in srgb, var(--color-primary) 10%, transparent)' : 'color-mix(in srgb, var(--color-base-content) 3%, transparent)';
    html += '<div class="source-row' + (isSel ? ' selected' : '') + '" data-source-index="' + i + '" style="background:' + bg + '">';
    if (_sourceSelectMode) {
      if (isBuiltin) {
        html += '<span class="source-builtin-lock" title="内置来源不可删除">' + svgIcon('info') + '</span>';
      } else {
        html += '<input type="checkbox" aria-label="选择 ' + escapeHtml(s.name) + '" ' + (isSel ? 'checked' : '') + ' style="width:16px;height:16px;cursor:pointer;accent-color:var(--color-primary);flex-shrink:0">';
      }
    }
    html += '<span style="width:8px;height:8px;border-radius:50%;flex-shrink:0;background:' + dotColor + ';opacity:' + dotOpacity + '"></span>';
    html += '<div class="source-main">';
    html += '<div class="source-heading"><span class="source-name">' + escapeHtml(s.name) + '</span>';
    if (isBuiltin) html += ' <span class="source-builtin-badge">内置</span>';
    html += '</div>';
    html += '<div class="source-url">' + escapeHtml(s.url) + '</div>';
    html += '</div>';
    html += '<button class="source-test-btn" aria-label="测试 ' + escapeHtml(s.name) + ' 连接" title="测试连接">测试</button>';
    html += '<button class="source-toggle-btn" aria-label="' + (enabled ? '禁用 ' : '启用 ') + escapeHtml(s.name) + '" aria-pressed="' + enabled + '">' + toggleLabel + '</button>';
    if (!_sourceSelectMode && !isBuiltin) {
      html += '<button class="source-delete-btn" aria-label="删除 ' + escapeHtml(s.name) + '" title="删除">' + svgIcon('trash') + '</button>';
    }
    html += '</div>';
  }
  container.innerHTML = html;
  container.querySelectorAll('[data-source-index]').forEach(row => {
    const source = sourceList[Number(row.dataset.sourceIndex)];
    row._sourceId = source.id;
    if (_sourceSelectMode && !source.builtin) row.onclick = () => sourceToggleSelect(source.id);
    const checkbox = row.querySelector('input[type="checkbox"]');
    if (checkbox) checkbox.onclick = event => { event.stopPropagation(); sourceToggleSelect(source.id); };
    row.querySelector('.source-test-btn').onclick = event => { event.stopPropagation(); testSourceById(source.id, event.currentTarget); };
    row.querySelector('.source-toggle-btn').onclick = event => { event.stopPropagation(); toggleSource(source.id); };
    const remove = row.querySelector('.source-delete-btn');
    if (remove) remove.onclick = event => { event.stopPropagation(); deleteSource(source.id); };
    if (focusedRow && source.id === focusedSourceId && focusSelector) row.querySelector(focusSelector)?.focus({ preventScroll: true });
  });
}

function openSourceManager() {
  renderSourceManagerList();
  AnimeMotion.setModalOpen(document.getElementById('sourceManagerOverlay'), true);
}

function closeSourceManager() {
  if (_sourceSelectMode) toggleSourceSelectMode(); // Exit select mode
  AnimeMotion.setModalOpen(document.getElementById('sourceManagerOverlay'), false);
}

// ===== Source Multi-Select =====
var _sourceSelectMode = false;
var _selectedSourceIds = new Set();

function updateSourceSelectUI() {
  var toolbar = document.getElementById('sourceSelectToolbar');
  var btn = document.getElementById('btnSourceSelectMode');
  if (_sourceSelectMode) {
    toolbar.style.display = 'flex';
    btn.innerHTML = svgIcon('close') + ' 退出多选';
    btn.style.borderColor = 'var(--color-error)';
    btn.style.color = 'var(--color-error)';
  } else {
    toolbar.style.display = 'none';
    btn.innerHTML = svgIcon('layers') + ' 多选删除';
    btn.style.borderColor = '';
    btn.style.color = '';
  }
  var countEl = document.getElementById('sourceSelectCount');
  var delBtn = document.getElementById('btnSourceBatchDelete');
  if (countEl) countEl.textContent = '已选 ' + _selectedSourceIds.size + ' 项';
  if (delBtn) delBtn.disabled = _selectedSourceIds.size === 0;
}

function toggleSourceSelectMode() {
  _sourceSelectMode = !_sourceSelectMode;
  if (!_sourceSelectMode) _selectedSourceIds.clear();
  renderSourceManagerList();
}

function sourceToggleSelect(id) {
  if (_selectedSourceIds.has(id)) _selectedSourceIds.delete(id);
  else _selectedSourceIds.add(id);
  renderSourceManagerList();
}

function sourceSelectAll() {
  for (var i = 0; i < sourceList.length; i++) _selectedSourceIds.add(sourceList[i].id);
  renderSourceManagerList();
}

function sourceDeselectAll() {
  _selectedSourceIds.clear();
  renderSourceManagerList();
}

function batchDeleteSources() {
  // Skip built-in sources
  var customSelected = [];
  _selectedSourceIds.forEach(function(id) {
    if (!isBuiltinSource(id)) customSelected.push(id);
  });
  if (customSelected.length === 0) { showToast('未选中可删除的自定义来源（内置来源不可删除）'); return; }
  var count = customSelected.length;
  if (!confirm('确定删除选中的 ' + count + ' 个搜索源吗？')) return;
  var deleteSet = {};
  for (var di = 0; di < customSelected.length; di++) { deleteSet[customSelected[di]] = true; }
  sourceList = sourceList.filter(function(s) { return !deleteSet[s.id]; });
  _selectedSourceIds.clear();
  saveSourceList();
  renderSourceManagerList();
  showToast('已删除 ' + count + ' 个搜索源 ✓');
}

async function exportSources() {
  var data = sourceList;
  var now = new Date();
  var pad = function(n) { return (n < 10 ? '0' : '') + n; };
  var filename = 'sources-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '_' + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds()) + '.json';
  var jsonStr = JSON.stringify(data, null, 2);

  if (window.showSaveFilePicker) {
    try {
      var handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: 'JSON 文件', accept: { 'application/json': ['.json'] } }]
      });
      var writable = await handle.createWritable();
      await writable.write(jsonStr);
      await writable.close();
      showToast('搜索源已导出 ✓ (' + sourceList.length + ' 个)');
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }

  var blob = new Blob([jsonStr], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('搜索源已导出 ✓ (' + sourceList.length + ' 个)');
}

async function importSources() {
  var input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.style.display = 'none';
  document.body.appendChild(input);
  input.onchange = async function(e) {
    var file = e.target.files[0];
    document.body.removeChild(input);
    if (!file) return;
    try {
      var text = await file.text();
      if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
      var data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        showToast('文件不是有效的 JSON 格式 ✗');
        return;
      }
      if (!Array.isArray(data)) {
        showToast('无效的搜索源文件格式（应为数组） ✗');
        return;
      }
      if (!confirm('导入将覆盖当前 ' + sourceList.length + ' 个搜索源（文件包含 ' + data.length + ' 个），确定继续？')) return;
      sourceList = data;
      setScopedItem(_SK, JSON.stringify(sourceList));
      syncSourcesToCloud();
      renderSourceManagerList();
      showToast('搜索源已导入 ✓ (' + sourceList.length + ' 个)');
    } catch (err) {
      showToast('导入失败：' + (err.message || '文件格式错误') + ' ✗');
    }
  };
  input.click();
}

async function batchTestSources() {
  if (sourceList.length === 0) { showToast('没有可测试的搜索源'); return; }
  var btn = document.getElementById('btnBatchTest');
  var origMarkup = btn.innerHTML;
  btn.disabled = true;

  // 1. Deduplicate by URL (keep enabled over disabled, then first)
  var dupRemoved = 0;
  var seen = {};  // key -> index in deduped
  var deduped = [];
  for (var i = 0; i < sourceList.length; i++) {
    var key = sourceList[i].url.trim().toLowerCase();
    if (key in seen) {
      var existing = deduped[seen[key]];
      // Replace if existing is disabled and current is enabled
      if (existing.enabled === false && sourceList[i].enabled !== false) {
        deduped[seen[key]] = sourceList[i];
      }
      dupRemoved++;
      continue;
    }
    seen[key] = deduped.length;
    deduped.push(sourceList[i]);
  }
  sourceList = deduped;

  // 2. Test each source concurrently (batches of 6)
  var failedIds = [];
  var passedCnt = 0, failedCnt = 0, tested = 0;
  var CONCURRENCY = 6;
  for (var start = 0; start < sourceList.length; start += CONCURRENCY) {
    var chunk = sourceList.slice(start, start + CONCURRENCY);
    var promises = chunk.map(function(s) {
      return testOneSource({ url: s.url }).then(function(ok) {
        tested++;
        if (ok) passedCnt++; else { failedCnt++; failedIds.push(s.id); }
        btn.textContent = '✓ ' + passedCnt + '  ✗ ' + failedCnt + '  (' + tested + '/' + sourceList.length + ')';
      });
    });
    await Promise.all(promises);
  }

  // 3. Remove failed
  if (failedIds.length > 0) {
    var failedNames = sourceList.filter(function(s) { return failedIds.indexOf(s.id) !== -1; }).map(function(s) { return s.name; }).join('、');
    sourceList = sourceList.filter(function(s) { return failedIds.indexOf(s.id) === -1; });
  }

  saveSourceList();
  renderSourceManagerList();
  btn.innerHTML = origMarkup;
  btn.disabled = false;

  if (dupRemoved === 0 && failedIds.length === 0) {
    showToast('全部 ' + sourceList.length + ' 个搜索源测试通过，无重复 ✓');
  } else {
    var msg = '';
    if (dupRemoved > 0) msg += '删除 ' + dupRemoved + ' 个重复';
    if (failedIds.length > 0) {
      if (msg) msg += '，';
      msg += '删除 ' + failedIds.length + ' 个失效：' + failedNames;
    }
    showToast(msg);
  }
}

function toggleSource(id) {
  const s = sourceList.find(x => x.id === id);
  if (!s) return;
  s.enabled = s.enabled === false;
  saveSourceList();
  renderSourceManagerList();
}

function deleteSource(id) {
  if (isBuiltinSource(id)) { showToast('内置来源不可删除'); return; }
  if (!confirm('确定删除这个搜索来源吗？')) return;
  sourceList = sourceList.filter(function(s) { return s.id !== id; });
  saveSourceList();
  if (useCloudAuth() && window.AnimeCloud.loggedIn) {
    window.AnimeCloud.deleteSource(id).catch(function(e) { console.error('Cloud source delete error:', e); });
  }
  renderSourceManagerList();
}

function openAddSourceModal() {
  document.getElementById('sourceModalTitle').textContent = '添加搜索来源';
  document.getElementById('srcName').value = '';
  document.getElementById('srcUrl').value = '';
  document.getElementById('btnSaveSource').textContent = '添加';
  document.getElementById('srcName')._editId = null;
  document.getElementById('srcTestResult').style.display = 'none';
  AnimeMotion.setModalOpen(document.getElementById('sourceModalOverlay'), true);
  setTimeout(() => document.getElementById('srcName').focus(), 100);
}

function closeAddSourceModal() {
  AnimeMotion.setModalOpen(document.getElementById('sourceModalOverlay'), false);
}

async function testSourceUrl() {
  var url = document.getElementById('srcUrl').value.trim();
  if (!url) { showToast('请先输入搜索链接模板'); return; }
  if (!url.includes('{query}')) { showToast('搜索链接必须包含 {query} 占位符'); return; }
  var resultDiv = document.getElementById('srcTestResult');
  resultDiv.style.display = 'block';
  resultDiv.style.color = 'var(--color-base-content)';
  resultDiv.style.opacity = '0.7';
  resultDiv.textContent = '正在测试...';
  try {
    var resp = await fetch(BACKEND_URL + '/api/test-search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ searchUrl: url, query: 'test' })
    });
    if (resp.ok) {
      var data = await resp.json();
      resultDiv.style.color = 'var(--color-success)';
      resultDiv.style.opacity = '1';
      resultDiv.innerHTML = '✓ 连接成功！返回 ' + (data.results ? data.results.length : 0) + ' 条结果';
    } else {
      var err = await resp.json().catch(function() { return { error: 'HTTP ' + resp.status }; });
      resultDiv.style.color = 'var(--color-error)';
      resultDiv.style.opacity = '1';
      resultDiv.textContent = '✗ 测试失败：' + (err.error || '未知错误');
    }
  } catch(e) {
    resultDiv.style.color = 'var(--color-error)';
    resultDiv.style.opacity = '1';
    resultDiv.textContent = '✗ 网络错误：' + e.message;
  }
}

async function testSourceById(id, btn) {
  var s = sourceList.find(function(x) { return x.id === id; });
  if (!s) return;
  var origMarkup = btn.innerHTML;
  btn.textContent = '...';
  btn.disabled = true;
  try {
    var resp = await fetch(BACKEND_URL + '/api/test-search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ searchUrl: s.url, query: 'test' })
    });
    if (resp.ok) {
      var data = await resp.json();
      if (data.results && data.results.length > 0) {
        showToast('✓ ' + s.name + ' 连接成功，提取到 ' + data.results.length + ' 条结果');
      } else {
        showToast('' + s.name + ' 连接成功但未提取到结果（页面结构可能不兼容）');
      }
    } else {
      var err = await resp.json().catch(function() { return { error: 'HTTP ' + resp.status }; });
      showToast('✗ ' + s.name + ' 测试失败：' + (err.error || '未知错误'));
    }
  } catch(e) {
    showToast('✗ ' + s.name + ' 网络错误：' + e.message);
  }
  btn.innerHTML = origMarkup;
  btn.disabled = false;
}

function saveSource() {
  const name = document.getElementById('srcName').value.trim();
  const url = document.getElementById('srcUrl').value.trim();
  if (!name || !url) { showToast('请填写来源名称和搜索链接模板'); return; }
  if (!url.includes('{query}')) { showToast('搜索链接必须包含 {query} 占位符'); return; }
  const editId = document.getElementById('srcName')._editId;
  if (editId) {
    if (isBuiltinSource(editId)) { showToast('内置来源不可修改'); return; }
    const s = sourceList.find(x => x.id === editId);
    if (s) { s.name = name; s.url = url; }
  } else {
    sourceList.push({ id: Date.now(), name, url, enabled: true, builtin: false });
  }
  saveSourceList();
  renderSourceManagerList();
  closeAddSourceModal();
  showToast(editId ? '来源已更新 ✓' : '来源已添加 ✓');
}

function parseBatchSourceInput() {
  var raw = document.getElementById('batchSourceInput').value.trim();
  if (!raw) return [];
  var lines = raw.split('\n').map(function(l) { return l.trim(); }).filter(Boolean);
  var items = [];
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    var idx = line.indexOf(' ');
    if (idx === -1) continue;
    var name = line.substring(0, idx).trim();
    var url = line.substring(idx + 1).trim();
    if (!name || !url) continue;
    if (!url.includes('{query}')) continue;
    items.push({ name: name, url: url });
  }
  return items;
}

function onBatchSourceInput() {
  // Preview parsed items count
  var items = parseBatchSourceInput();
  var resultDiv = document.getElementById('batchSourceResults');
  if (items.length === 0) {
    resultDiv.innerHTML = '';
    return;
  }
  resultDiv.innerHTML = '<div style="font-size:0.78rem;opacity:0.4;padding:8px">已识别 ' + items.length + ' 个待检测来源（点击"检测并添加"开始）</div>';
}

function openBatchSourceModal() {
  document.getElementById('batchSourceInput').value = '';
  document.getElementById('batchSourceResults').innerHTML = '';
  document.getElementById('batchSourceProgress').style.display = 'none';
  var btn = document.getElementById('btnBatchTestAndAdd');
  btn.innerHTML = svgIcon('check') + ' 检测并添加';
  btn.style.background = 'var(--color-primary)';
  btn.disabled = false;
  document.getElementById('btnBatchSaveSource').disabled = false;
  AnimeMotion.setModalOpen(document.getElementById('batchSourceModalOverlay'), true);
  setTimeout(function() { document.getElementById('batchSourceInput').focus(); }, 100);
}

function closeBatchSourceModal() {
  AnimeMotion.setModalOpen(document.getElementById('batchSourceModalOverlay'), false);
}

function batchSaveSources() {
  var items = parseBatchSourceInput();
  if (items.length === 0) { showToast('未识别到有效来源（请检查格式：名称 链接）'); return; }
  var added = 0;
  for (var i = 0; i < items.length; i++) {
    sourceList.push({ id: Date.now() + Math.random(), name: items[i].name, url: items[i].url, enabled: true });
    added++;
  }
  saveSourceList();
  renderSourceManagerList();
  closeBatchSourceModal();
  showToast('已添加 ' + added + ' 个来源 ✓');
}

async function testOneSource(item) {
  try {
    var resp = await fetch(BACKEND_URL + '/api/test-search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ searchUrl: item.url, query: 'test' }),
      signal: AbortSignal.timeout(10000)
    });
    if (resp.ok) {
      var data = await resp.json();
      if (data.results && data.results.length > 0) return true;
    }
  } catch(e) { /* failed */ }
  return false;
}

async function batchTestAndAddSources() {
  var items = parseBatchSourceInput();
  if (items.length === 0) { showToast('未识别到有效来源（请检查格式：名称 链接）'); return; }

  var btn = document.getElementById('btnBatchTestAndAdd');
  var origMarkup = btn.innerHTML;
  btn.disabled = true;
  document.getElementById('btnBatchSaveSource').disabled = true;

  var progressDiv = document.getElementById('batchSourceProgress');
  var resultDiv = document.getElementById('batchSourceResults');
  var passedEl = document.getElementById('batchPassedCount');
  var failedEl = document.getElementById('batchFailedCount');
  var progressText = document.getElementById('batchProgressText');

  progressDiv.style.display = 'flex';
  var passed = 0, failed = 0, done = 0;

  // Show all items initially as pending
  resultDiv.innerHTML = items.map(function(item, idx) {
    return '<div id="batchItem' + idx + '" style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:6px;margin-bottom:2px;font-size:0.8rem">' +
      '<span style="width:18px;text-align:center;opacity:0.3">' + svgIcon('clock') + '</span>' +
      '<span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + escapeHtml(item.name) + '</span>' +
      '<span style="font-size:0.7rem;opacity:0.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:280px">' + escapeHtml(item.url) + '</span>' +
      '</div>';
  }).join('');

  function updateItem(idx, ok, item) {
    var itemEl = document.getElementById('batchItem' + idx);
    if (!itemEl) return;
    if (ok) {
      passed++;
      itemEl.innerHTML = '<span style="width:18px;text-align:center;color:var(--color-success)">✓</span>' +
        '<span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + escapeHtml(item.name) + '</span>' +
        '<span style="font-size:0.7rem;opacity:0.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:280px">' + escapeHtml(item.url) + '</span>';
      itemEl.style.background = 'color-mix(in srgb, var(--color-success) 8%, transparent)';
    } else {
      failed++;
      itemEl.innerHTML = '<span style="width:18px;text-align:center;color:var(--color-error)">✗</span>' +
        '<span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + escapeHtml(item.name) + '</span>' +
        '<span style="font-size:0.7rem;opacity:0.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:280px">' + escapeHtml(item.url) + '</span>';
      itemEl.style.background = 'color-mix(in srgb, var(--color-error) 6%, transparent)';
    }
    done++;
    passedEl.textContent = '✓ ' + passed;
    failedEl.textContent = '✗ ' + failed;
    progressText.textContent = done + '/' + items.length;
  }

  // Test concurrently in batches of 6
  var CONCURRENCY = 6;
  for (var start = 0; start < items.length; start += CONCURRENCY) {
    var chunk = items.slice(start, start + CONCURRENCY);
    var promises = chunk.map(function(item, ci) {
      var idx = start + ci;
      return testOneSource(item).then(function(ok) {
        if (ok) sourceList.push({ id: Date.now() + Math.random(), name: item.name, url: item.url, enabled: true });
        updateItem(idx, ok, item);
      });
    });
    await Promise.all(promises);
  }

  if (passed > 0) { saveSourceList(); renderSourceManagerList(); }
  progressText.textContent = '完成';
  document.getElementById('btnBatchSaveSource').disabled = false;
  if (passed > 0) {
    btn.textContent = '✓ 已添加 ' + passed + ' 个';
    btn.style.background = 'var(--color-success)';
    showToast('已添加 ' + passed + ' 个来源' + (failed > 0 ? '，' + failed + ' 个未通过' : '') + ' ✓');
    // Auto-close after 1.5s
    setTimeout(function() { closeBatchSourceModal(); }, 1500);
  } else {
    btn.textContent = '✗ 全部未通过';
    btn.style.background = 'var(--color-error)';
    showToast('所有 ' + failed + ' 个来源均未通过检测 ✗');
  }
  btn.disabled = false;
}

// Built-in search sources — immutable, always available
const BUILTIN_SOURCES = [
  { id: 'builtin_mal', name: 'MyAnimeList', url: 'https://myanimelist.net/anime.php?q={query}', enabled: true, builtin: true },
  { id: 'builtin_acfun', name: 'AcFun', url: 'https://www.acfun.cn/search?keyword={query}', enabled: true, builtin: true },
  { id: 'builtin_bilibili', name: 'Bilibili', url: 'https://search.bilibili.com/bangumi?keyword={query}', enabled: true, builtin: true },
  { id: 'builtin_notifymoe', name: 'Notify.moe', url: 'https://notify.moe/search/{query}', enabled: true, builtin: true },
  { id: 'builtin_anisearch', name: 'AniSearch', url: 'https://www.anisearch.com/anime/index?char={query}', enabled: true, builtin: true },
  { id: 'builtin_amazon', name: 'AmazonPrimeVideo', url: 'https://www.amazon.com/s?k={query}&i=instant-video', enabled: true, builtin: true },
  { id: 'builtin_hulu', name: 'Hulu', url: 'https://www.hulu.com/search?q={query}', enabled: true, builtin: true },
  { id: 'builtin_danime', name: 'DAnimeStore', url: 'https://animestore.docomo.ne.jp/animestore/sch_pc?searchKey={query}', enabled: true, builtin: true },
  { id: 'builtin_unext', name: 'UNEXT', url: 'https://video.unext.jp/freeword?query={query}', enabled: true, builtin: true },
  { id: 'builtin_anime1', name: 'Anime1', url: 'https://anime1.me/?s={query}', enabled: true, builtin: true },
  { id: 'builtin_jkanime', name: 'JKAnime', url: 'https://jkanime.net/buscar/{query}', enabled: true, builtin: true },
  { id: 'builtin_subsplease', name: 'SubsPlease', url: 'https://subsplease.org/shows/?search={query}', enabled: true, builtin: true },
  { id: 'builtin_nimegami', name: 'Nimegami', url: 'https://nimegami.id/?s={query}', enabled: true, builtin: true },
  { id: 'builtin_animetosho', name: 'AnimeTosho', url: 'https://animetosho.org/search?q={query}', enabled: true, builtin: true },
  { id: 'builtin_tmdb', name: 'TMDB', url: 'https://www.themoviedb.org/search/movie?query={query}', enabled: true, builtin: true },
  { id: 'builtin_douban', name: '豆瓣电影', url: 'https://search.douban.com/movie/subject_search?search_text={query}', enabled: true, builtin: true },
  { id: 'builtin_czzy', name: '厂长资源', url: 'https://www.czzy77.com/search/{query}', enabled: true, builtin: true },
  { id: 'builtin_novipnoad', name: 'NO视频', url: 'https://www.novipnoad.net/search/{query}', enabled: true, builtin: true },
  { id: 'builtin_justwatch', name: 'JustWatch', url: 'https://www.justwatch.com/us/search?q={query}', enabled: true, builtin: true },
];

function isBuiltinSource(id) {
  for (var i = 0; i < BUILTIN_SOURCES.length; i++) {
    if (BUILTIN_SOURCES[i].id === id) return true;
  }
  return false;
}
