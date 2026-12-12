// ===== Search History =====
const MAX_HISTORY = 20;
let searchHistory = [];

function loadSearchHistory() {
  try { searchHistory = JSON.parse(getScopedItem(_SHK, '[]') || '[]'); } catch(e) { searchHistory = []; }
}

function saveSearchTerm() {
  const q = document.getElementById('searchInput').value.trim();
  if (!q) return;
  searchHistory = searchHistory.filter(function(t) { return t !== q; });
  searchHistory.unshift(q);
  if (searchHistory.length > MAX_HISTORY) searchHistory.pop();
  setScopedItem(_SHK, JSON.stringify(searchHistory));
  syncSearchHistoryToCloud();
  renderCards();
  hideSearchHistory();
}
var _cloudSearchTimer = null;
function syncSearchHistoryToCloud() {
  if (!useCloudAuth() || !window.AnimeCloud.loggedIn) return;
  clearTimeout(_cloudSearchTimer);
  window.AnimeCloud.saveSearchHistory(searchHistory).catch(function(e) {
    console.error('Cloud search history sync error:', e);
  });
}

function showSearchHistory() {
  const dd = document.getElementById('searchHistoryDropdown');
  dd.replaceChildren();
  if (!searchHistory.length) { hideSearchHistory(); return; }
  searchHistory.forEach(term => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'search-history-item';
    button.innerHTML = svgIcon('clock');
    const label = document.createElement('span'); label.textContent = term; button.append(label);
    button.onclick = () => { document.getElementById('searchInput').value = term; saveSearchTerm(); document.getElementById('searchInput').focus(); hideSearchHistory(); };
    dd.append(button);
  });
  const clear = document.createElement('button');
  clear.type = 'button'; clear.className = 'search-history-clear'; clear.textContent = '清空搜索历史';
  clear.onclick = clearSearchHistory; dd.append(clear);
  dd.classList.add('show');
}

function hideSearchHistory() {
  document.getElementById('searchHistoryDropdown').classList.remove('show');
}

function clearSearchHistory() {
  searchHistory = [];
  removeScopedItem(_SHK);
  syncSearchHistoryToCloud();
  document.getElementById('searchHistoryDropdown').innerHTML = '';
  hideSearchHistory();
  showToast('搜索记录已清除 ✓');
}

document.addEventListener('click', e => {
  if (!e.target.closest('#searchWrap')) hideSearchHistory();
});
document.getElementById('searchWrap').addEventListener('focusout',event => {
  if (!event.currentTarget.contains(event.relatedTarget)) hideSearchHistory();
});

// ===== Expanding Search Bars =====
function toggleMainSearch() {
  document.getElementById('searchInput').focus();
}


// ===== Filtering =====
function updateStatHighlight(status) {
  ['statBtnTowatch','statBtnWatching','statBtnWatched'].forEach(function(id) {
    var el = document.getElementById(id);
    if (el) el.classList.remove('active');
  });
  var map = { towatch: 'statBtnTowatch', watching: 'statBtnWatching', watched: 'statBtnWatched' };
  var btn = document.getElementById(map[status]);
  if (btn) btn.classList.add('active');
}

function setFilter(filter) {
  currentFilter = filter;
  currentFolderId = null;
  activeCategories.clear();
  currentStatusFilter = null;
  document.getElementById('searchInput').value = '';
  document.querySelectorAll('.nav-item[data-filter]').forEach(el => el.classList.remove('active'));
  document.querySelector(`.nav-item[data-filter="${filter}"]`)?.classList.add('active');
  document.querySelectorAll('[data-cat]').forEach(el => el.classList.remove('active'));
  updateStatHighlight(filter);
  renderCards();
  closeSidebar();
}

function setStatusFilter(status) {
  // Toggle: if same status already active, turn it off
  if (currentStatusFilter === status) {
    currentStatusFilter = null;
    updateStatHighlight(null);
    if (activeCategories.size === 0 && !currentFolderId) {
      currentFilter = 'all';
      document.querySelectorAll('.nav-item[data-filter]').forEach(el => el.classList.remove('active'));
      document.querySelector('.nav-item[data-filter="all"]')?.classList.add('active');
    }
    renderCards();
    return;
  }
  // When no category/folder context, sync sidebar highlight
  if (activeCategories.size === 0 && !currentFolderId) {
    currentFilter = status;
    document.querySelectorAll('.nav-item[data-filter]').forEach(el => el.classList.remove('active'));
    document.querySelector('.nav-item[data-filter="' + status + '"]')?.classList.add('active');
    document.querySelectorAll('[data-cat]').forEach(el => el.classList.remove('active'));
  }
  currentStatusFilter = status;
  document.getElementById('searchInput').value = '';
  updateStatHighlight(status);
  renderCards();
}

function setCategoryFilter(cat) {
  currentFilter = 'category';
  currentFolderId = null;
  currentStatusFilter = null;
  if (activeCategories.has(cat)) activeCategories.delete(cat);
  else { activeCategories.clear(); activeCategories.add(cat); }
  if (!activeCategories.size) currentFilter = 'all';
  document.getElementById('searchInput').value = '';
  document.querySelectorAll('.nav-item[data-filter]').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('[data-cat]').forEach(el => el.classList.toggle('active', activeCategories.has(el.dataset.cat)));
  updateStatHighlight(null);
  renderCards();
  closeSidebar();
}

function libraryOptions() {
  return { filter:currentFilter, currentFolderId, categories:activeCategories, status:currentStatusFilter,
    query:document.getElementById('searchInput').value, sortBy, sortOrder, pinnedId:detailPopupId };
}
function getFilteredList() { return AnimeLibraryCore.selectLibrary(animeList, libraryOptions()); }

function applySort() {
  sortBy = document.getElementById('sortBy').value || null;
  if (sortBy) document.getElementById('sortOrderBtn').classList.add('active');
  else document.getElementById('sortOrderBtn').classList.remove('active');
  renderCards();
}

function toggleSortOrder() {
  sortOrder = sortOrder === 'desc' ? 'asc' : 'desc';
  document.getElementById('sortOrderBtn').innerHTML = svgIcon(sortOrder === 'desc' ? 'arrowDown' : 'arrowUp');
  renderCards();
}

// ===== Cards =====
function getCoverGradient(id) {
  const colors = [
    ['rgba(0,200,255,0.2)', 'rgba(168,85,247,0.15)'],
    ['rgba(168,85,247,0.2)', 'rgba(255,68,113,0.15)'],
    ['rgba(0,152,219,0.2)', 'rgba(0,214,143,0.15)'],
    ['rgba(240,160,0,0.2)', 'rgba(0,200,255,0.15)'],
    ['rgba(124,58,237,0.2)', 'rgba(0,229,255,0.15)'],
    ['rgba(0,214,143,0.2)', 'rgba(0,152,219,0.15)'],
  ];
  return colors[id % colors.length];
}
const CATEGORY_NAMES = {chinese_anime:'国漫',japanese_anime:'日漫',theatrical_anime:'剧场版',anime_movie:'动画电影',movie:'电影',tv_drama:'电视剧',web_drama:'网剧',documentary:'纪录片'};
const CAT_ICONS = CATEGORY_NAMES;

function getCoverArtPosition(id) {
  // IDs, not grid order, select one of the six original placeholder scenes.
  const hash = [...String(id)].reduce((value, character) => (value * 31 + character.charCodeAt(0)) >>> 0, 0);
  const tile = hash % 6;
  return (tile % 3) * 50 + '% ' + (tile < 3 ? 0 : 100) + '%';
}

// Weak keys release removed/replaced data objects; only rendered fields affect markup.
const renderedCardMarkup = new WeakMap();

function renderCards() {
  const grid = document.getElementById('cardGrid');
  const previous = AnimeMotion.captureGrid(grid);
  const list = getFilteredList();

  // Update badges and stats using the shared category/folder selector.
  refreshStatusCounters();
  updateLibraryHeading(list);
  grid.setAttribute('aria-busy','false');
  if (list.length === 0) {
    AnimeMotion.replaceGrid(grid, renderEmptyLibrary(), previous);
    AnimeCovers.attach(grid, BACKEND_URL);
    return;
  }

  const st = { towatch: '待看', watching: '正在看', watched: '已看完' };
  AnimeMotion.replaceGrid(grid, list.map((a) => {
    const signature = [a.id, a.title, a.cover, a.category, a.status, a.totalEpisodes,
      (a.watchedEpisodes || []).join(','), (a.genres || []).join('\u0000'), a.score, !a.synopsis?.trim()];
    const cached = renderedCardMarkup.get(a);
    if (cached && cached.signature.every((value, index) => value === signature[index])) return { id: a.id, html: cached.html };
    const itemProgress = AnimeLibraryCore.getProgress(a);
    const wc = itemProgress.watchedEpisodes.length;
    const total = itemProgress.total;
    const progress = total > 0 ? (wc / total) * 100 : 0;
    const catBadge = a.category && CAT_ICONS[a.category]
      ? `<span class="card-cat-badge">${CAT_ICONS[a.category]}</span>` : '';

    const [c1,c2] = getCoverGradient(a.id);
    let coverHTML = `<div class="card-cover-gradient" style="--cover-position:${getCoverArtPosition(a.id)};--cover-fallback:linear-gradient(135deg,${c1},${c2})" aria-hidden="true"><span>${escapeHtml(a.title[0]||'番')}</span><small>暂无封面</small></div>`;
    if (a.cover) coverHTML += `<img class="card-cover-img" src="${escapeHtml(a.cover)}" data-cover-src="${escapeHtml(a.cover)}" alt="${escapeHtml(a.title)}" loading="lazy" decoding="async" width="240" height="320" referrerpolicy="no-referrer">`;

    const genreTags = `<div class="card-genres">${(a.genres && a.genres.length > 0) ? a.genres.slice(0,4).map(g => `<span class="card-genre-tag">${escapeHtml(g)}</span>`).join('') : ''}</div>`;

    const html = `
      <div class="anime-card" id="card-${a.id}" data-aid="${a.id}" tabindex="0" aria-label="编辑 ${escapeHtml(a.title)}" onclick="handleCardClick(${a.id})" onkeydown="if(event.target===this &amp;&amp; (event.key==='Enter' || event.key===' ')){event.preventDefault();handleCardClick(${a.id})}">
        <div class="card-select-check" aria-hidden="true">${svgIcon("check")}</div>
        <div class="card-select-overlay"></div>
        <div class="card-cover">${coverHTML}<div class="card-cover-overlay"></div>${catBadge}<span class="card-status-badge ${a.status}"><i></i>${st[a.status]}</span>${(!a.synopsis || !a.synopsis.trim()) ? `<button class="card-ai-hint" onclick="event.stopPropagation();aiFillCard(${a.id})" title="AI补全信息" aria-label="AI 补全 ${escapeHtml(a.title)} 的信息">${svgIcon("sparkles")}</button>` : ''}</div>
        <div class="card-body">
          <div class="card-title" title="${escapeHtml(a.title)}">${escapeHtml(a.title)}</div>
          ${genreTags}
          <div class="card-meta">
            <button class="card-progress-button" onclick="event.stopPropagation();openDetailPopup(${a.id},this.closest('.anime-card').getBoundingClientRect())" aria-label="记录 ${escapeHtml(a.title)} 的观看进度" title="记录观看进度"><div class="card-progress"><span>${wc}/${total} 集</span>${svgIcon("chevronDown")}<div class="card-progress-bar"><div class="card-progress-bar-fill ${a.status}" style="transform:scaleX(${(progress/100).toFixed(3)})"></div></div></div></button>
            ${a.score ? `<span class="card-rating"><span aria-hidden="true">★</span> ${Number(a.score).toFixed(1)}</span>` : ''}
          </div>
        </div>
      </div>`;
    renderedCardMarkup.set(a, { signature, html });
    return { id: a.id, html };
  }), previous);
  grid.querySelectorAll('.anime-card').forEach(card => card.classList.toggle('selected', selectedIds.has(Number(card.dataset.aid))));
  AnimeCovers.attach(grid, BACKEND_URL);
  if (detailPopupId !== null) renderDetailPopup(detailPopupId);
}

function refreshStatusCounters() {
  const counts = AnimeLibraryCore.getContextCounts(animeList, libraryOptions());
  for (const key of ['all','towatch','watching','watched']) {
    const suffix = key.charAt(0).toUpperCase()+key.slice(1);
    document.getElementById('badge'+suffix).textContent = counts[key];
    document.getElementById('stat'+suffix).textContent = key === 'all' ? counts.towatch + counts.watching + counts.watched : counts[key];
  }
  document.querySelectorAll('.nav-item[data-cat]').forEach(button => {
    button.querySelector('.nav-badge').textContent = counts.categories[button.dataset.cat] || 0;
  });
  const status = currentStatusFilter || (['towatch','watching','watched'].includes(currentFilter) ? currentFilter : null);
  ['all','watching','towatch','watched'].forEach(key => {
    const button = document.getElementById('statBtn'+key.charAt(0).toUpperCase()+key.slice(1));
    const active = key === (status || 'all');
    button.classList.toggle('active',active); button.setAttribute('aria-pressed',String(active));
  });
  document.querySelectorAll('.nav-item[data-filter]').forEach(button => {
    const active = currentFilter === button.dataset.filter;
    button.classList.toggle('active',active);
    if (active) button.setAttribute('aria-current','page'); else button.removeAttribute('aria-current');
  });
  document.querySelectorAll('.nav-item[data-cat]').forEach(button => {
    const active = currentFilter === 'category' && activeCategories.has(button.dataset.cat);
    button.classList.toggle('active',active); button.setAttribute('aria-pressed',String(active));
  });
  renderFolderList();
}

function refreshAnimeProgressViews(id) {
  const a = animeList.find(x => x.id === id);
  if (!a) return;
  detailPopupId = id;
  renderDetailPopup(id);
  refreshStatusCounters();

  const card = document.getElementById('card-' + id);
  if (!card) return;
  const total = a.totalEpisodes || 12;
  const wc = a.watchedEpisodes ? a.watchedEpisodes.length : 0;
  const progress = total > 0 ? (wc / total) : 0;
  const statusText = { towatch: '待看', watching: '正在看', watched: '已看完' };
  const statusBadge = card.querySelector('.card-status-badge');
  if (statusBadge) {
    statusBadge.className = 'card-status-badge ' + a.status;
    statusBadge.innerHTML = '<i></i>' + (statusText[a.status] || '');
  }
  const progressText = card.querySelector('.card-progress span');
  if (progressText) progressText.textContent = wc + '/' + total + ' 集';
  const progressFill = card.querySelector('.card-progress-bar-fill');
  if (progressFill) {
    progressFill.className = 'card-progress-bar-fill ' + a.status;
    progressFill.style.transform = 'scaleX(' + progress.toFixed(3) + ')';
  }
}

function handleCardClick(aid) {
  if (selectionMode) {
    toggleCardSelect(aid);
  } else {
    try {
      openEditModal(aid);
    } catch(e) {
      showToast('错误: ' + e.message);
      console.error(e);
    }
  }
}

document.getElementById('cardGrid').addEventListener('contextmenu', function(e) {
  const card = e.target.closest('.anime-card');
  if (!card) return;
  e.preventDefault();
  const aid = parseInt(card.dataset.aid);
  if (isNaN(aid)) return;
  const rect = card.getBoundingClientRect();
  openDetailPopup(aid, rect);
});

// ===== Batch Selection =====
function toggleSelectionMode() {
  selectionMode = !selectionMode;
  if (!selectionMode) {
    selectedIds.clear();
    updateBatchBar();
    document.querySelectorAll('.anime-card.selected').forEach(el => el.classList.remove('selected'));
  }
  document.getElementById('cardGrid').classList.toggle('selection-mode', selectionMode);
  document.getElementById('btnSelectMode').classList.toggle('active', selectionMode);
  document.getElementById('btnSelectMode').setAttribute('aria-pressed',String(selectionMode));
}

let compactMode = getScopedItem('anime_compact_mode', '') === '1';
function applyCompactMode() {
  const grid = document.getElementById('cardGrid');
  const previous = AnimeMotion.captureGrid(grid);
  document.getElementById('cardGrid').classList.toggle('compact', compactMode);
  document.getElementById('btnCompactMode').classList.toggle('active', compactMode);
  document.getElementById('btnCompactMode').innerHTML = svgIcon(compactMode ? 'grid' : 'list');
  document.getElementById('btnCompactMode').setAttribute('aria-pressed',String(compactMode));
  document.getElementById('btnCompactMode').title = compactMode ? '切换展开模式' : '切换精简模式';
  AnimeMotion.animateGrid(grid, previous);
}
function toggleCompactMode() {
  compactMode = !compactMode;
  setScopedItem('anime_compact_mode', compactMode ? '1' : '0');
  applyCompactMode();
}


function resetLibraryFilters() { setFilter('all'); hideSearchHistory(); }
function clearStatusFilter() {
  currentStatusFilter = null;
  if (!activeCategories.size && !currentFolderId) currentFilter = 'all';
  renderCards();
}
function updateLibraryHeading(list) {
  const titles={all:'我的片库',towatch:'待看清单',watching:'正在看',watched:'已看完'};
  let title=titles[currentFilter] || '我的片库';
  if(currentFilter==='category') title=[...activeCategories].map(key=>CATEGORY_NAMES[key]).join(' / ') || '我的片库';
  if(currentFilter==='folder') title=(folderList.find(folder=>folder.id===currentFolderId)||{}).name||'收藏夹';
  document.getElementById('libraryTitle').textContent=title;
  document.title=title+' · 追番管理器';
  document.getElementById('libraryDescription').textContent=currentFilter==='watching'?'接着上次的故事，继续下一集。':currentFilter==='watched'?'故事会落幕，喜欢会留下。':'收藏每一次心动，记录每一段故事。';
  document.getElementById('libraryCount').textContent='共 '+list.length+' 部作品';
  document.getElementById('filterReset').hidden=currentFilter==='all'&&!currentStatusFilter&&!document.getElementById('searchInput').value.trim();
}
function renderEmptyLibrary() {
  if(!animeList.length) return '<div class="empty-state first-use"><div class="empty-art" aria-hidden="true"></div><div class="empty-content"><span class="empty-kicker">A NEW CHAPTER</span><h2>好故事，从这里开始。</h2><p>把想看的、正在追的、舍不得告别的，<br>都收进你的专属片库。</p><button class="btn-primary" onclick="openAddModal()">'+svgIcon('plus')+' 添加第一部番剧</button><span class="empty-footnote">支持番剧、电影、剧集与纪录片</span></div></div>';
  return '<div class="empty-state no-results"><span class="empty-search-icon">'+svgIcon('search')+'</span><h2>没有找到匹配的番剧</h2><p>换个关键词，或清除筛选再看看。</p><button class="btn-secondary" onclick="resetLibraryFilters()">清除筛选</button></div>';
}
