// library-actions: browser application module. Load order is defined in index.html.
function updateBatchBar() {
  const bar = document.getElementById('batchBar');
  const show = selectionMode && selectedIds.size > 0;
  bar.style.display = show ? 'flex' : 'none';
  document.getElementById('batchCount').textContent = `已选 ${selectedIds.size} 项`;
  const folderSel = document.getElementById('batchMoveFolder');
  folderSel.innerHTML = '<option value="">移至收藏夹…</option>' +
    folderList.map(f => `<option value="${f.id}">${escapeHtml(f.name)}</option>`).join('');
}

function toggleCardSelect(aid) {
  if (!selectionMode) return;
  if (selectedIds.has(aid)) selectedIds.delete(aid);
  else selectedIds.add(aid);
  updateBatchBar();
  const card = document.getElementById('card-' + aid);
  if (card) card.classList.toggle('selected', selectedIds.has(aid));
}

function selectAllCards() {
  const list = getFilteredList();
  list.forEach(a => selectedIds.add(a.id));
  updateBatchBar();
  renderCards();
}

function deselectAllCards() {
  selectedIds.clear();
  updateBatchBar();
  renderCards();
}

async function batchMoveCategory(cat) {
  if (!cat || selectedIds.size === 0) return;
  if (!confirm(`将 ${selectedIds.size} 个条目移动到分类"${cat}"？`)) return;
  animeList.forEach(a => { if (selectedIds.has(a.id)) a.category = cat; });
  renderCards();
  await saveData();
  selectedIds.clear();
  selectionMode = false;
  document.getElementById('cardGrid').classList.remove('selection-mode');
  document.getElementById('btnSelectMode').classList.remove('active');
  updateBatchBar();
  renderCards();
  showToast('已批量更新分类 ✓');
}

async function batchMoveFolder(fid) {
  if (!fid || selectedIds.size === 0) return;
  const folderId = parseInt(fid) || null;
  animeList.forEach(a => { if (selectedIds.has(a.id)) a.folderId = folderId; });
  await saveData();
  selectedIds.clear();
  selectionMode = false;
  document.getElementById('cardGrid').classList.remove('selection-mode');
  document.getElementById('btnSelectMode').classList.remove('active');
  updateBatchBar();
  renderCards();
  renderFolderList();
  showToast('已批量移入收藏夹 ✓');
}

async function batchSetStatus(status) {
  if (!status || selectedIds.size === 0) return;
  animeList.forEach(a => {
    if (selectedIds.has(a.id)) {
      applyStatusToWatchedEpisodes(a, status);
    }
  });
  await saveData();
  selectedIds.clear();
  selectionMode = false;
  document.getElementById('cardGrid').classList.remove('selection-mode');
  document.getElementById('btnSelectMode').classList.remove('active');
  updateBatchBar();
  renderCards();
  showToast('已批量更新状态 ✓');
}

async function batchDelete() {
  if (selectedIds.size === 0) return;
  if (!confirm('确定要删除选中的 ' + selectedIds.size + ' 个条目吗？此操作不可撤销。')) return;
  const idsToDelete = Array.from(selectedIds);
  animeList = animeList.filter(function(a) { return !selectedIds.has(a.id); });
  selectedIds.clear();
  selectionMode = false;
  document.getElementById('cardGrid').classList.remove('selection-mode');
  document.getElementById('btnSelectMode').classList.remove('active');
  updateBatchBar();
  renderCards();
  renderFolderList();
  await saveData();
  // Also delete from cloud
  if (useCloudAuth() && window.AnimeCloud.loggedIn) {
    await window.AnimeCloud.batchDeleteAnime(idsToDelete).catch(function(e) {
      console.error('Cloud batch delete error:', e);
      showToast('云端删除失败：' + e.message);
    });
  }
  showToast('已批量删除 ✓');
}

let detailPopupCard = null, detailPopupScrollHandler = null;
let detailPopupCloseHandler = null;
let detailPopupOpener = null;

function openDetailPopup(id, anchorRect) {
  if (detailPopupId !== null) closeDetailPopup();
  detailPopupOpener = document.activeElement;
  detailPopupId = id;
  renderDetailPopup(id);
  const overlay = document.getElementById('detailOverlay');
  overlay.style.display = 'block';
  const popup = document.getElementById('detailPopup');
  popup.style.display = '';
  popup.setAttribute('role', 'dialog');
  popup.setAttribute('aria-modal', 'true');
  popup.setAttribute('aria-labelledby', 'detailPopupTitle');
  document.querySelector('.app').inert = true;
  const card = document.querySelector(`.anime-card[data-aid="${id}"]`);
  detailPopupCard = card || null;
  positionDetailPopup(anchorRect);
  if (detailPopupScrollHandler) {
    window.removeEventListener('scroll', detailPopupScrollHandler, { capture: true, passive: true });
    window.removeEventListener('resize', detailPopupScrollHandler);
  }
  detailPopupScrollHandler = () => {
    positionDetailPopup(detailPopupCard?.getBoundingClientRect());
  };
  window.addEventListener('scroll', detailPopupScrollHandler, { capture: true, passive: true });
  window.addEventListener('resize', detailPopupScrollHandler);
  var scrollW = window.innerWidth - document.documentElement.clientWidth;
  document.body.style.paddingRight = scrollW + 'px';
  document.body.style.overflow = 'hidden';
  if (detailPopupCloseHandler) document.removeEventListener('click', detailPopupCloseHandler);
  detailPopupCloseHandler = (e) => {
    const popup = document.getElementById('detailPopup');
    if (popup && !popup.contains(e.target) && !e.target.closest('.anime-card')) {
      closeDetailPopup();
    }
  };
  setTimeout(() => document.addEventListener('click', detailPopupCloseHandler), 0);
  popup.querySelector('.detail-popup-close').focus({ preventScroll: true });
}

function positionDetailPopup(anchorRect) {
  const popup = document.getElementById('detailPopup');
  const popupW = Math.min(360, window.innerWidth - 24);
  popup.style.width = popupW + 'px';
  const popupMaxH = window.innerHeight - 24;
  popup.style.maxHeight = popupMaxH + 'px';
  // CSS entry transforms affect visual bounds, not the final layout height.
  const popupH = popup.offsetHeight;
  const gap = 8;
  if (anchorRect && window.innerWidth > 768) {
    let left = anchorRect.right + gap;
    if (left + popupW > window.innerWidth - 12) left = anchorRect.left - popupW - gap;
    left = Math.max(12, Math.min(left, window.innerWidth - popupW - 12));
    let top = anchorRect.top;
    if (top + popupH > window.innerHeight - 12) {
      top = Math.max(12, window.innerHeight - popupH - 12);
    }
    if (top < 12) top = 12;
    popup.style.position = 'fixed';
    popup.style.left = left + 'px';
    popup.style.top = top + 'px';
    popup.style.transform = '';
  } else {
    popup.style.position = 'fixed';
    popup.style.left = Math.max(12, (window.innerWidth - popupW) / 2) + 'px';
    popup.style.top = Math.max(12, (window.innerHeight - popupH) / 2) + 'px';
    popup.style.transform = '';
  }
}

function closeDetailPopup(e) {
  const opener = detailPopupOpener;
  detailPopupOpener = null;
  detailPopupId = null;
  detailPopupCard = null;
  if (detailPopupScrollHandler) {
    window.removeEventListener('scroll', detailPopupScrollHandler, { capture: true, passive: true });
    window.removeEventListener('resize', detailPopupScrollHandler);
    detailPopupScrollHandler = null;
  }
  if (detailPopupCloseHandler) {
    document.removeEventListener('click', detailPopupCloseHandler);
    detailPopupCloseHandler = null;
  }
  document.body.style.overflow = '';
  document.body.style.paddingRight = '';
  document.getElementById('detailOverlay').style.display = 'none';
  const popup = document.getElementById('detailPopup');
  popup.style.display = 'none';
  popup.style.position = '';
  popup.style.transform = '';
  popup.style.left = '';
  popup.style.top = '';
  popup.style.maxHeight = '';
  popup.style.width = '';
  document.querySelector('.app').inert = false;
  // Filtering may have removed the opener; only return focus to a live control.
  if (opener && opener.isConnected) opener.focus({ preventScroll: true });
}

document.addEventListener('keydown', function(event) {
  if (detailPopupId === null || AnimeMotion.topModal()) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopImmediatePropagation();
    closeDetailPopup();
    return;
  }
  if (event.key !== 'Tab') return;
  const popup = document.getElementById('detailPopup');
  const controls = [...popup.querySelectorAll('button:not([disabled]), a[href], [tabindex="0"]')]
    .filter(control => control.getClientRects().length);
  const first = controls[0], last = controls.at(-1);
  if (event.shiftKey && document.activeElement === first || !event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}, true);

function renderDetailPopup(id) {
  const a = animeList.find(x => x.id === id);
  if (!a) { closeDetailPopup(); return; }
  const popup = document.getElementById('detailPopup');
  const focusKey = popup.contains(document.activeElement) ? document.activeElement.dataset.focusKey : null;
  var total = getEpisodeTotal(a);
  normalizeAnimeProgressStatus(a);
  const wc = a.watchedEpisodes ? a.watchedEpisodes.length : 0;
  const st = { towatch: '待看', watching: '正在看', watched: '已看完' };
  let epsHTML = '';
  for (let i = 1; i <= total; i++) {
    const w = a.watchedEpisodes && a.watchedEpisodes.includes(i);
    epsHTML += `<button type="button" class="episode-block${w ? ' watched' : ''}" data-focus-key="episode-${i}" aria-label="第 ${i} 集" aria-pressed="${w}" onclick="event.stopPropagation();toggleEpisode(${a.id},${i})" title="第${i}集">${i}</button>`;
  }
  document.getElementById('detailPopup').innerHTML = `
    <div class="detail-popup-header">
      <div class="detail-popup-title" id="detailPopupTitle">${escapeHtml(a.title)}</div>
      <button class="detail-popup-close" data-focus-key="close" aria-label="关闭进度面板" onclick="closeDetailPopup()">${svgIcon('close')}</button>
    </div>
    <div class="detail-popup-meta">
      <span class="card-status-badge ${a.status}" style="position:static;display:inline-block">${st[a.status]}</span>
      <span>${wc}/${total} 集</span>
      ${a.score ? `<span>★ ${a.score.toFixed(1)}</span>` : ''}
    </div>
    <div class="detail-popup-section">
      <div class="detail-popup-section-title">封面 · 点击切换</div>
      ${a.covers && a.covers.length > 0 ? `
        <div class="cover-options" style="margin-bottom:6px">
          ${a.covers.map((c, i) => `
            <button type="button" class="cover-option${c.url === a.cover ? ' selected' : ''}" data-focus-key="cover-${i}" aria-label="使用封面 ${i + 1}${c.source ? ' · ' + escapeHtml(c.source) : ''}" aria-pressed="${c.url === a.cover}" onclick="event.stopPropagation();selectCoverForAnime(${a.id},${i})" title="${escapeHtml(c.source || '')}">
              <img src="${escapeHtml(c.url)}" alt="" loading="lazy" onerror="this.style.opacity='0.3'">
            </button>
          `).join('')}
        </div>
      ` : '<div class="detail-empty-cover">暂无可选封面</div>'}
      <button class="ai-fill-mini-btn" data-focus-key="fetch-covers" onclick="event.stopPropagation();fetchCoversForAnime(${a.id})" style="width:100%">${svgIcon('search')} 获取多张封面</button>
    </div>
    <div class="detail-popup-section">
      <div class="detail-popup-section-title">剧集进度 · 点击切换</div>
      <div class="episode-grid">${epsHTML}</div>
      <div class="episode-actions">
        <button class="episode-action-btn" data-focus-key="mark-all" onclick="event.stopPropagation();markAllEpisodes(${a.id})">${svgIcon('check')} 全部已看</button>
        <button class="episode-action-btn" data-focus-key="reset" onclick="event.stopPropagation();resetEpisodes(${a.id})">${svgIcon('refresh')} 重置进度</button>
      </div>
    </div>
  `;
  if (popup.style.display !== 'none') positionDetailPopup(detailPopupCard?.getBoundingClientRect());
  if (focusKey) popup.querySelector('[data-focus-key="' + focusKey + '"]')?.focus({ preventScroll: true });
}

// ===== Episodes =====
async function toggleEpisode(animeId, epNum) {
  const a = animeList.find(x => x.id === animeId); if (!a) return;
  if (!a.watchedEpisodes) a.watchedEpisodes = [];
  const idx = a.watchedEpisodes.indexOf(epNum);
  if (idx >= 0) a.watchedEpisodes.splice(idx, 1);
  else { a.watchedEpisodes.push(epNum); a.watchedEpisodes.sort((x,y)=>x-y); }
  normalizeAnimeProgressStatus(a);
  refreshAnimeProgressViews(animeId);
  await saveData();
}
async function markAllEpisodes(id) {
  const a = animeList.find(x => x.id === id); if (!a) return;
  applyStatusToWatchedEpisodes(a, 'watched');
  refreshAnimeProgressViews(id);
  await saveData();
}
async function resetEpisodes(id) {
  if (!confirm('确定要重置这部番剧的观看进度吗？所有已看集数将被清空，状态将变为"待看"。')) return;
  const a = animeList.find(x => x.id === id); if (!a) return;
  applyStatusToWatchedEpisodes(a, 'towatch');
  refreshAnimeProgressViews(id);
  await saveData();
}

function openFolderModal(editId) {
  AnimeMotion.setModalOpen(document.getElementById('folderModalOverlay'), true);
  if (editId) {
    const f = folderList.find(x => x.id === editId);
    if (!f) return;
    document.getElementById('folderModalTitle').textContent = '编辑收藏夹';
    document.getElementById('fName').value = f.name;
    document.getElementById('btnSaveFolder').textContent = '保存';
    document.getElementById('fName')._editId = editId;
  } else {
    document.getElementById('folderModalTitle').textContent = '新建收藏夹';
    document.getElementById('fName').value = '';
    document.getElementById('btnSaveFolder').textContent = '创建';
    document.getElementById('fName')._editId = null;
  }
  setTimeout(() => document.getElementById('fName').focus(), 100);
}

function closeFolderModal() {
  AnimeMotion.setModalOpen(document.getElementById('folderModalOverlay'), false);
}

function saveFolder() {
  const name = document.getElementById('fName').value.trim();
  if (!name) { showToast('请输入收藏夹名称'); return; }
  const editId = document.getElementById('fName')._editId;
  if (editId) {
    const f = folderList.find(x => x.id === editId);
    if (f) f.name = name;
  } else {
    folderList.push({ id: Date.now(), name, createdAt: new Date().toISOString() });
  }
  saveFolders();
  renderFolderList();
  closeFolderModal();
  showToast(editId ? '收藏夹已更新 ✓' : '收藏夹已创建 ✓');
}

async function deleteFolder(id) {
  if (!confirm('确定删除此收藏夹？番剧不会被删除。')) return;
  animeList.forEach(function(a) { if (a.folderId === id) a.folderId = null; });
  folderList = folderList.filter(function(f) { return f.id !== id; });
  renderCards();
  renderFolderList();
  await saveData();
  saveFolders();
  if (useCloudAuth() && window.AnimeCloud.loggedIn) {
    await window.AnimeCloud.deleteFolder(id).catch(function(e) {
      console.error('Cloud folder delete error:', e);
      showToast('云端收藏夹删除失败：' + e.message);
    });
  }
}

async function moveToFolder(animeId, folderId) {
  const a = animeList.find(x => x.id === animeId);
  if (!a) return;
  a.folderId = folderId || null;
  renderCards();
  renderFolderList();
  await saveData();
  showToast(folderId ? '已移入收藏夹 ✓' : '已移出收藏夹 ✓');
}

function populateFolderDropdown() {
  const sel = document.getElementById('mFolder');
  if (!sel) return;
  sel.innerHTML = '<option value="">无</option>' + folderList.map(f =>
    `<option value="${f.id}">${escapeHtml(f.name)}</option>`
  ).join('');
}

function escapeHtml(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}
