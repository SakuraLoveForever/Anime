// discovery: browser application module. Load order is defined in index.html.
function openSemanticSearchModal() {
  document.getElementById('semanticQueryInput').value = '';
  document.getElementById('semanticSearchResults').innerHTML = '';
  AnimeMotion.setModalOpen(document.getElementById('semanticSearchOverlay'), true);
  setTimeout(function() { document.getElementById('semanticQueryInput').focus(); }, 100);
}

function closeSemanticSearchModal() {
  AnimeMotion.setModalOpen(document.getElementById('semanticSearchOverlay'), false);
}

async function doSemanticSearch() {
  var query = document.getElementById('semanticQueryInput').value.trim();
  if (!query) { showToast('请输入剧情描述或关键词'); return; }
  var btn = document.getElementById('btnSemanticSearch');
  var origMarkup = btn.innerHTML;
  btn.innerHTML = svgIcon('search') + ' 搜索中...';
  btn.disabled = true;
  var resultDiv = document.getElementById('semanticSearchResults');
  resultDiv.innerHTML = '<div style="text-align:center;padding:24px;opacity:0.5">正在搜索...</div>';

  try {
    var resp = await fetch(BACKEND_URL + '/api/semantic-search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: query })
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    var data = await resp.json();
    var results = data.results || [];

    if (results.length === 0) {
      resultDiv.innerHTML = '<div style="text-align:center;padding:24px;opacity:0.4">未找到相关番剧，试试换个描述方式</div>';
    } else {
      resultDiv.innerHTML = results.map(function(r, idx) {
        return '<div class="search-result-row" style="display:flex;align-items:center;gap:12px;padding:12px;border-radius:8px;margin-bottom:4px;background:color-mix(in srgb, var(--color-base-content) 3%, transparent);cursor:pointer"' +
          ' data-title="' + escapeHtml(r.title) + '" onclick="addAnimeFromRecommend(this.dataset.title)"' +
          ' onmouseenter="this.style.background=\'color-mix(in srgb, var(--color-primary) 10%, transparent)\'"' +
          ' onmouseleave="this.style.background=\'color-mix(in srgb, var(--color-base-content) 3%, transparent)\'">' +
          (r.cover ? '<img src="' + escapeHtml(r.cover) + '" style="width:48px;height:68px;border-radius:6px;object-fit:cover;flex-shrink:0" onerror="this.style.display=\'none\'">' : '<div style="width:48px;height:68px;border-radius:6px;background:var(--color-base-200);flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:0.7rem">' + svgIcon('film') + '</div>') +
          '<div style="flex:1;min-width:0">' +
          '<div style="font-weight:600;font-size:0.9rem">' + escapeHtml(r.title) + (r.titleEn ? ' <span style="opacity:0.5;font-weight:400">(' + escapeHtml(r.titleEn) + ')</span>' : '') + '</div>' +
          '<div style="font-size:0.75rem;opacity:0.5">' + escapeHtml(r.source) + (r.year ? ' · ' + r.year : '') + (r.episodes ? ' · ' + r.episodes + '集' : '') + (r.score ? ' · ⭐' + r.score : '') + '</div>' +
          '<div style="font-size:0.75rem;opacity:0.5;margin-top:2px">' + (r.genres && r.genres.length > 0 ? r.genres.slice(0,4).join(' · ') : '') + '</div>' +
          (r.synopsis ? '<div style="font-size:0.72rem;opacity:0.4;margin-top:4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">' + escapeHtml(r.synopsis) + '</div>' : '') +
          '</div>' +
          '</div>';
      }).join('');
    }
  } catch(e) {
    resultDiv.innerHTML = '<div style="text-align:center;padding:24px;color:var(--color-error)">搜索失败：' + e.message + '</div>';
  }
  btn.innerHTML = origMarkup;
  btn.disabled = false;
}

// ===== Recommend =====
async function requestRecommendations() {
  if (animeList.length === 0) { showToast('请先添加一些番剧，系统会根据你的口味推荐'); return; }
  AnimeMotion.setModalOpen(document.getElementById('recommendOverlay'), true);
  var resultDiv = document.getElementById('recommendResults');
  var profileDiv = document.getElementById('recommendProfile');
  resultDiv.innerHTML = '<div style="text-align:center;padding:24px;opacity:0.5">正在分析你的番剧口味...</div>';
  profileDiv.textContent = '';

  try {
    var resp = await fetch(BACKEND_URL + '/api/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ animeList: animeList, limit: 15 })
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    var data = await resp.json();

    if (data.profile && data.profile.topGenres && data.profile.topGenres.length > 0) {
      profileDiv.textContent = '你的口味标签：' + data.profile.topGenres.join(' · ');
    }

    var results = data.recommendations || [];
    if (results.length === 0) {
      resultDiv.innerHTML = '<div style="text-align:center;padding:24px;opacity:0.4">推荐系统需要更多数据，试试添加更多高分番剧</div>';
    } else {
      resultDiv.innerHTML = results.map(function(r) {
        return '<div class="search-result-row" style="display:flex;align-items:center;gap:12px;padding:12px;border-radius:8px;margin-bottom:4px;background:color-mix(in srgb, var(--color-base-content) 3%, transparent);cursor:pointer"' +
          ' data-title="' + escapeHtml(r.title) + '" onclick="addAnimeFromRecommend(this.dataset.title)"' +
          ' onmouseenter="this.style.background=\'color-mix(in srgb, var(--color-primary) 10%, transparent)\'"' +
          ' onmouseleave="this.style.background=\'color-mix(in srgb, var(--color-base-content) 3%, transparent)\'">' +
          (r.cover ? '<img src="' + escapeHtml(r.cover) + '" style="width:48px;height:68px;border-radius:6px;object-fit:cover;flex-shrink:0" onerror="this.style.display=\'none\'">' : '<div style="width:48px;height:68px;border-radius:6px;background:var(--color-base-200);flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:0.7rem">' + svgIcon('film') + '</div>') +
          '<div style="flex:1;min-width:0">' +
          '<div style="font-weight:600;font-size:0.9rem">' + escapeHtml(r.title) + (r.titleEn ? ' <span style="opacity:0.5;font-weight:400">(' + escapeHtml(r.titleEn) + ')</span>' : '') + '</div>' +
          '<div style="font-size:0.75rem;opacity:0.5">' + escapeHtml(r.source) + (r.episodes ? ' · ' + r.episodes + '集' : '') + (r.score ? ' · ⭐' + r.score : '') + '</div>' +
          (r.genres && r.genres.length > 0 ? '<div style="font-size:0.73rem;opacity:0.4;margin-top:2px">' + r.genres.slice(0,5).join(' · ') + '</div>' : '') +
          (r.synopsis ? '<div style="font-size:0.72rem;opacity:0.4;margin-top:4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">' + escapeHtml(r.synopsis) + '</div>' : '') +
          '</div>' +
          '<button class="btn-primary" style="flex-shrink:0;font-size:0.72rem;padding:4px 10px" data-title="' + escapeHtml(r.title) + '" onclick="event.stopPropagation();addAnimeFromRecommend(this.dataset.title)">' + svgIcon('plus') + ' 添加</button>' +
          '</div>';
      }).join('');
    }
  } catch(e) {
    resultDiv.innerHTML = '<div style="text-align:center;padding:24px;color:var(--color-error)">推荐失败：' + e.message + '<br><small>请确保后端已连接</small></div>';
  }
}

function closeRecommendModal() {
  AnimeMotion.setModalOpen(document.getElementById('recommendOverlay'), false);
}

function addAnimeFromRecommend(title) {
  closeRecommendModal();
  closeSemanticSearchModal();
  document.getElementById('searchInput').value = title;
  // Trigger the add modal with pre-filled title via search
  openAddModal();
  var titleInput = document.getElementById('mTitle');
  if (titleInput) titleInput.value = title;
}

// ===== Single Anime Cover Fetch =====
async function fetchCoversForAnime(id) {
  var a = animeList.find(function(x) { return x.id === id; });
  if (!a) return;
  if (!backendOnline) { showToast('后端未连接'); return; }
  if (!isApiKeyConfigured()) { showToast('请先配置 API Key'); return; }

  showToast('正在搜索封面...');
  try {
    var resp = await aiEnrich(a.title, a.category);
    var data = (resp && resp.data) ? resp.data : resp;
    var newCovers = (data && data.covers) ? data.covers : [];
    if (newCovers.length === 0) {
      showToast('未搜索到封面图片');
      return;
    }
    // Keep current cover, replace the rest with new results
    var seen = new Set();
    var covers = [];
    if (a.cover) { covers.push({ url: a.cover, source: '当前封面', title: '' }); seen.add(a.cover); }
    for (var i = 0; i < newCovers.length; i++) {
      if (newCovers[i].url && !seen.has(newCovers[i].url)) {
        seen.add(newCovers[i].url);
        covers.push(newCovers[i]);
      }
    }
    a.covers = covers;
    await saveData();
    detailPopupId = id;
    renderDetailPopup(id);
    renderCards();
    if (editingId === id) {
      renderCoverOptions(covers);
      var selIdx = covers.findIndex(function(c) { return c.url === a.cover; });
      if (selIdx >= 0) selectCover(selIdx);
    }
    showToast('找到 ' + newCovers.length + ' 张封面，共 ' + covers.length + ' 张可选 ✓');
  } catch(e) {
    showToast('搜索封面失败：' + e.message);
  }
}

async function selectCoverForAnime(id, idx) {
  var a = animeList.find(function(x) { return x.id === id; });
  if (!a || !a.covers || !a.covers[idx]) return;
  a.cover = a.covers[idx].url;
  await saveData();
  detailPopupId = id;
  renderDetailPopup(id);
  renderCards();
  showToast('封面已切换 ✓');
}

// ===== AI Batch Fill =====
function _needsAIFill(a) {
  return !a.synopsis || !a.genres || !a.genres.length || !a.category || !a.score || !a.totalEpisodes || !a.cover;
}
async function batchAiFillAll() {
  if (!backendOnline) { showToast('后端未连接'); return; }
  if (!isApiKeyConfigured()) { showToast('请先在设置中配置 DeepSeek API Key'); return; }
  const all = animeList.filter(a => a && a.title);
  if (all.length === 0) { showToast('还没有添加任何番剧'); return; }
  const targets = all.filter(_needsAIFill);
  if (targets.length === 0) { showToast('没有需要补全的番剧 ✓'); return; }
  if (!confirm(`即将对 ${targets.length} 部缺失信息的番剧进行 AI 补全（含封面），过程中请勿关闭页面。\n\n已有信息不会被覆盖，仅补充缺失字段（简介、集数、分类、评分、标签、封面）。\n\n是否继续？`)) return;
  const btn = document.getElementById('btnBatchAi');
  const origMarkup = btn.innerHTML;
  btn.disabled = true;
  let done = 0, updated = 0, idx = 0;
  const CONCURRENCY = 3;

  // Bounded-concurrency workers: several enrich calls in flight at once.
  async function worker() {
    while (idx < targets.length) {
      const a = targets[idx++];
      btn.innerHTML = svgIcon('sparkles') + ` 补全中 ${done}/${targets.length}...`;
      let changed = false;
      try {
        const resp = await aiEnrich(a.title, a.category); // full path: AI + covers
        const data = (resp && resp.data) ? resp.data : resp;
        if (data) {
          if (data.synopsis && data.synopsis.trim() && !a.synopsis) { a.synopsis = data.synopsis; changed = true; }
          if (data.episodes > 0 && !a.totalEpisodes) { a.totalEpisodes = data.episodes; changed = true; }
          if (data.category && data.category.trim() && !a.category) { a.category = normalizeCategory(data.category); changed = true; }
          if (data.genres && data.genres.length > 0 && (!a.genres || a.genres.length === 0)) { a.genres = data.genres; changed = true; }
          if (data.score && !a.score) { a.score = typeof data.score === 'number' ? data.score : parseFloat(data.score) || null; changed = true; }
          if (!a.cover && data.cover) { a.cover = data.cover; changed = true; }
          if (!a.covers && data.covers && data.covers.length > 1) { a.covers = data.covers; changed = true; }
        }
      } catch(e) {}
      if (changed) updated++;
      done++;
    }
  }

  const workers = [];
  for (let i = 0; i < Math.min(CONCURRENCY, targets.length); i++) workers.push(worker());
  await Promise.all(workers);

  // Save + render once at the end (avoids full re-render/serialize per item).
  await saveData();
  renderCards();
  btn.innerHTML = origMarkup;
  btn.disabled = false;
  showToast(`AI补全完成！已处理 ${done} 部番剧 ✓`);
}

// ===== Reclassify All =====
async function reclassifyAll() {
  if (!backendOnline) { showToast('后端未连接'); return; }
  if (!isApiKeyConfigured()) { showToast('请先在设置中配置 DeepSeek API Key'); return; }
  var all = animeList.filter(function(a) { return a && a.title; });
  if (all.length === 0) { showToast('还没有添加任何番剧'); return; }
  if (!confirm(`即将对全部 ${all.length} 部番剧使用 AI 重新分类（基于分类标准文档）。\n\n原有分类将被覆盖，是否继续？`)) return;
  var btn = document.getElementById('btnReclassify');
  var origMarkup = btn.innerHTML;
  btn.disabled = true;

  // Send in batches of 15 to keep prompt manageable
  var batchSize = 15;
  var changed = 0;
  for (var offset = 0; offset < all.length; offset += batchSize) {
    var batch = all.slice(offset, offset + batchSize);
    btn.innerHTML = svgIcon('refresh') + ` 分类中 ${offset + 1}-${Math.min(offset + batchSize, all.length)}/${all.length}...`;
    try {
      var resp = await fetch(BACKEND_URL + '/api/reclassify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          titles: batch.map(function(a) { return a.title; }),
          apiKey: getScopedItem('anime_api_key', '') || '',
          model: getConfiguredApiModel(),
        }),
        signal: AbortSignal.timeout(35000),
      });
      var json = await resp.json();
      if (json.results && json.results.length > 0) {
        for (var i = 0; i < json.results.length; i++) {
          var r = json.results[i];
          var target = batch.find(function(a) { return a.title === r.title; });
          if (target && r.category && target.category !== r.category) {
            target.category = r.category;
            changed++;
          }
        }
        if (json.results.length > 0) {
          renderCards();
          await saveData();
        }
      }
    } catch(e) {}
    if (offset + batchSize < all.length) await new Promise(function(r) { return setTimeout(r, 600); });
  }
  btn.innerHTML = origMarkup;
  btn.disabled = false;
  if (changed > 0) {
    showToast(`重新分类完成！已更新 ${changed} 部番剧的分类 ✓`, { type: 'reclassify', changed: changed });
  } else {
    showToast('所有番剧分类已是最新，无需更新 ✓');
  }
}

async function aiFillCard(id) {
  if (!backendOnline) { showToast('后端未连接'); return; }
  if (!isApiKeyConfigured()) { showToast('请先在设置中配置 DeepSeek API Key'); return; }
  const a = animeList.find(x => x.id === id);
  if (!a || !a.title) return;
  showToast('正在 AI 补全...');
  try {
    const resp = await aiEnrich(a.title, a.category);
    const data = (resp && resp.data) ? resp.data : resp;
    if (data && data.title) {
      if (data.synopsis && data.synopsis.trim()) a.synopsis = data.synopsis;
      if (data.genres && data.genres.length > 0) a.genres = data.genres;
      if (data.episodes > 0) a.totalEpisodes = data.episodes;
      if (data.category && data.category.trim()) a.category = normalizeCategory(data.category);
      if (data.cover) a.cover = data.cover;
      if (data.covers && data.covers.length > 1) {
        var seen = new Set();
        var covers = [];
        if (data.cover) { covers.push({ url: data.cover, source: '主封面', title: '' }); seen.add(data.cover); }
        for (var i = 0; i < data.covers.length; i++) {
          if (data.covers[i].url && !seen.has(data.covers[i].url)) {
            seen.add(data.covers[i].url);
            covers.push(data.covers[i]);
          }
        }
        a.covers = covers;
      }
      if (data.score) a.score = typeof data.score === 'number' ? data.score : parseFloat(data.score) || null;
      await saveData();
      renderCards();
      if (detailPopupId === id) renderDetailPopup(id);
      showToast('AI补全完成 ✓');
    } else { showToast('AI未找到匹配结果'); }
  } catch(e) { showToast('AI补全失败：' + e.message); }
}

async function onTitleInput() {
  clearTimeout(searchTimer);
  modalRequestGuard.cancel('titleSearch');
  var inp = document.getElementById('mTitle');
  if (inp._aiFilled) { inp._aiFilled = false; return; }
  const q = inp.value.trim();
  if (q.length < 2) { document.getElementById('searchResults').classList.remove('show'); return; }
  const searchRequest = modalRequestGuard.begin('titleSearch', q);
  searchTimer = setTimeout(async () => {
    if (!modalRequestGuard.isCurrent(searchRequest) || !AnimeMotion.isModalOpen(document.getElementById('modalOverlay')) || document.getElementById('mTitle').value.trim() !== q) return;
    document.getElementById('searchResults').innerHTML = '<div class="search-result-item"><span class="spinner"></span> 搜索中...</div>';
    document.getElementById('searchResults').classList.add('show');
    const results = await backendSearch(q);
    if (!modalRequestGuard.isCurrent(searchRequest) || !AnimeMotion.isModalOpen(document.getElementById('modalOverlay')) || document.getElementById('mTitle').value.trim() !== q) return;
    renderSearchResults(results);
  }, 500);
}

async function aiFillInfo() {
  const q = document.getElementById('mTitle').value.trim();
  if (!q || q.length < 2) { showToast('请先输入番剧名称'); return; }
  if (!backendOnline) { showToast('后端未连接'); return; }
  if (!isApiKeyConfigured()) { showToast('请先在设置中配置 DeepSeek API Key'); return; }
  clearTimeout(searchTimer);
  modalRequestGuard.cancel('titleSearch');
  const aiRequest = modalRequestGuard.begin('aiFill', q);
  document.getElementById('searchResults').classList.remove('show');
  const btn = document.getElementById('btnAiFill');
  btn.innerHTML = svgIcon('sparkles') + ' 分析中...';
  btn.disabled = true;
  try {
    const resp = await aiEnrich(q);
    if (!modalRequestGuard.isCurrent(aiRequest) || !AnimeMotion.isModalOpen(document.getElementById('modalOverlay')) || document.getElementById('mTitle').value.trim() !== q) return;
    const data = (resp && resp.data) ? resp.data : resp;
    if (data && data.title) {
      autoFill(data, 'DeepSeek AI');
      document.getElementById('searchResults').classList.remove('show');
      showToast('AI 已自动填充番剧信息 ✓');
    } else {
      showToast('AI 未找到匹配结果');
    }
  } catch(e) {
    if (modalRequestGuard.isCurrent(aiRequest)) showToast('AI 填充失败：' + e.message);
  } finally {
    if (modalRequestGuard.isCurrent(aiRequest)) {
      btn.innerHTML = svgIcon('sparkles') + ' AI 填充';
      btn.disabled = false;
    }
  }
}

function renderSearchResults(results) {
  const c = document.getElementById('searchResults');
  if (results.length === 0) { c.innerHTML = '<div class="search-result-item" style="opacity:0.5">未找到匹配的番剧</div>'; c.classList.add('show'); return; }
  c._results = results;
  c.innerHTML = results.map((r, i) => `
    <div class="search-result-item" onclick="selectSearchResult(${i})">
      ${r.cover ? `<img class="sr-thumb" src="${escapeHtml(r.cover)}" alt="" loading="lazy" onerror="this.style.display='none'">` : '<div class="sr-thumb" style="background:color-mix(in srgb, var(--color-primary) 3%, transparent)"></div>'}
      <div class="sr-info">
        <div class="sr-title">${escapeHtml(r.title)}</div>
        <div class="sr-meta">
          ${r.episodes>0?`<span class="sr-episodes">${r.episodes} 集</span>`:'<span>集数未知</span>'}
          ${r.score?`<span>★ ${typeof r.score==='number'?r.score.toFixed(1):r.score}</span>`:''}
          <span class="sr-source">${escapeHtml(r.source||'')}</span>
        </div>
      </div>
    </div>`).join('');
  c.classList.add('show');
}

function selectSearchResult(idx) {
  const results = (document.getElementById('searchResults')._results || []);
  const r = results[idx]; if (!r) return;
  autoFill(r);
  document.getElementById('searchResults').classList.remove('show');
  showToast('已自动填充番剧信息 ✓');
}

async function onLinksChange() {
  const text = document.getElementById('mLinks').value.trim();
  if (!text) { document.getElementById('sourceCompare').innerHTML = ''; sourceResults = []; chosenSourceIdx = -1; return; }
  const urls = text.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
  if (urls.length === 0) return;
  document.getElementById('sourceCompare').innerHTML = '<div style="padding:8px;opacity:0.5"><span class="spinner"></span> 正在从链接提取信息...</div>';
  sourceResults = await backendFetchUrls(urls);
  if (sourceResults.length === 0) {
    document.getElementById('sourceCompare').innerHTML = '<div style="padding:8px;opacity:0.5">未能提取信息，请检查链接或确认后端已启动</div>';
    return;
  }
  const episodes = [...new Set(sourceResults.map(r => r.episodes).filter(e => e > 0))];
  if (episodes.length <= 1 && sourceResults.length === 1) {
    const r = sourceResults[0];
    document.getElementById('sourceCompare').innerHTML = `<div class="source-compare"><div class="source-compare-title">✅ 已从 ${escapeHtml(r.source||'来源')} 提取信息</div><div style="font-size:0.8rem;opacity:0.5">${escapeHtml(r.title)} · ${r.episodes||'?'} 集 · 评分 ${r.score||'N/A'}</div></div>`;
    autoFill(r); chosenSourceIdx = 0;
  } else {
    chosenSourceIdx = 0;
    document.getElementById('sourceCompare').innerHTML = `<div class="source-compare"><div class="source-compare-title">集数可能不同，请选择：</div>${sourceResults.map((r,i) => `<div class="source-option${i===0?' chosen':''}" onclick="chooseSource(${i})" id="srcOpt${i}"><input type="radio" name="srcChoice" ${i===0?'checked':''}><div class="so-info"><strong>${escapeHtml(r.source||'来源')}</strong><span style="opacity:0.5"> · ${escapeHtml(r.title||'')}</span></div><div class="so-episodes">${r.episodes>0?r.episodes+' 集':'未知'}</div></div>`).join('')}</div>`;
    autoFill(sourceResults[0]);
  }
}

function chooseSource(idx) {
  chosenSourceIdx = idx;
  document.querySelectorAll('.source-option').forEach((el,i) => el.classList.toggle('chosen', i===idx));
  document.querySelectorAll('input[name="srcChoice"]').forEach((el,i) => el.checked = i===idx);
  if (sourceResults[idx]) autoFill(sourceResults[idx]);
}

function autoFill(r, src) {
  // Preserve the exact title typed by the user. Search/AI titles are only metadata hints.
  if (r.episodes > 0) { document.getElementById('mTotalEp').value = r.episodes; document.getElementById('epSourceTag').textContent = `(来自 ${src || r.source || 'API'})`; }
  if (r.synopsis) document.getElementById('mSynopsis').value = r.synopsis;
  if (r.score) document.getElementById('mScore').value = typeof r.score === 'number' ? r.score : parseFloat(r.score) || '';
  if (r.cover) setCover(r.cover);
  document.getElementById('mTitle')._genres = r.genres || [];
  renderCoverOptions(r.covers || (r.cover ? [{ url: r.cover, source: src || r.source || '来源' }] : []));
}

function setCover(url) {
  document.getElementById('mCover').value = url;
  document.getElementById('coverPreview').innerHTML = `<img src="${escapeHtml(url)}" alt="预览">`;
}

// ===== Batch Fetch Covers =====
async function batchFetchCovers() {
  if (!backendOnline) { showToast('后端未连接'); return; }
  if (!isApiKeyConfigured()) { showToast('请先在设置中配置 DeepSeek API Key'); return; }
  // Support selection mode: if cards are selected, only process those
  var useSelection = selectionMode && selectedIds.size > 0;
  var all;
  if (useSelection) {
    var selectedIdSet = selectedIds;
    all = animeList.filter(function(a) { return a && a.title && selectedIdSet.has(a.id); });
  } else {
    all = animeList.filter(function(a) { return a && a.title; });
  }
  if (all.length === 0) { showToast('还没有添加任何番剧'); return; }
  var confirmMsg = useSelection
    ? '即将为选中的 ' + all.length + ' 部番剧搜索多张封面图片。\n\n新封面将替换之前的可选封面（当前主封面保留）。\n之后可随时在编辑界面切换封面。\n\n是否继续？'
    : '即将为全部 ' + all.length + ' 部番剧搜索多张封面图片。\n\n新封面将替换之前的可选封面（当前主封面保留）。\n之后可随时在编辑界面切换封面。\n\n是否继续？';
  if (!confirm(confirmMsg)) return;

  var btn = document.getElementById('btnCoverExplorer');
  var origMarkup = btn.innerHTML;
  btn.disabled = true;
  var done = 0;
  var enriched = 0;

  for (var i = 0; i < all.length; i++) {
    var a = all[i];
    btn.innerHTML = svgIcon('image') + ' 搜索封面 ' + (done + 1) + '/' + all.length + '...';
    try {
      var resp = await aiEnrich(a.title, a.category);
      var data = (resp && resp.data) ? resp.data : resp;
      var newCovers = (data && data.covers) ? data.covers : [];
      if (newCovers.length > 1) {
        // Keep current cover, replace the rest with new results
        var seen = new Set();
        var covers = [];
        if (a.cover) { covers.push({ url: a.cover, source: '当前封面', title: '' }); seen.add(a.cover); }
        for (var k = 0; k < newCovers.length; k++) {
          if (newCovers[k].url && !seen.has(newCovers[k].url)) {
            seen.add(newCovers[k].url);
            covers.push(newCovers[k]);
          }
        }
        a.covers = covers;
        enriched++;
        await saveData();
        renderCards();
        await new Promise(function(r) { return setTimeout(r, 100); });
      }
    } catch(e) {}
    done++;
    if (done < all.length) await new Promise(function(r) { return setTimeout(r, 800); });
  }
  await saveData();
  renderCards();
  btn.innerHTML = origMarkup;
  btn.disabled = false;
  if (useSelection) {
    showToast('封面探索完成！为选中的 ' + enriched + '/' + done + ' 部番剧找到多张封面 ✓');
    deselectAllCards();
  } else {
    showToast('封面探索完成！共为 ' + enriched + '/' + done + ' 部番剧找到多张封面 ✓');
  }
}

function renderCoverOptions(covers) {
  const picker = document.getElementById('coverPicker');
  const container = document.getElementById('coverOptions');
  if (covers.length < 1) { picker.style.display = 'none'; return; }
  picker.style.display = 'block';
  container.innerHTML = covers.map((c, i) => `
    <div style="flex-shrink:0">
      <div class="cover-option${i === 0 ? ' selected' : ''}" onclick="selectCover(${i})" title="${escapeHtml(c.source + ': ' + (c.title || ''))}">
        <img src="${escapeHtml(c.url)}" loading="lazy" onerror="this.parentElement.style.opacity='0.3'">
      </div>
      <div class="cover-option-src">${escapeHtml(c.source)}</div>
    </div>`).join('');
  container._covers = covers;
  container._selected = 0;
}

function selectCover(idx) {
  const container = document.getElementById('coverOptions');
  const covers = container._covers || [];
  if (!covers[idx]) return;
  container._selected = idx;
  setCover(covers[idx].url);
  container.querySelectorAll('.cover-option').forEach((el, i) => el.classList.toggle('selected', i === idx));
}

document.addEventListener('click', e => {
  if (!e.target.closest('.search-field-wrap')) document.getElementById('searchResults').classList.remove('show');
  if (document.getElementById('themePopover').classList.contains('show') && !e.target.closest('#themePopover') && !e.target.closest('#btnTheme')) closeThemePopover();
  if (document.getElementById('cloudModePopover').classList.contains('show') && !e.target.closest('#cloudModePopover') && !e.target.closest('#btnCloudMode')) closeCloudModePopover();
});
