// editor: browser application module. Load order is defined in index.html.
// ===== CRUD =====
function openAddModal() {
  clearTimeout(searchTimer);
  modalRequestGuard.reset();
  editingId = null; pendingCoverDataUrl = null; sourceResults = []; chosenSourceIdx = -1;
  document.getElementById('coverPicker').style.display = 'none';
  document.getElementById('modalTitle').textContent = '添加番剧';
  document.getElementById('btnSave').textContent = '添加';
  document.getElementById('mTitle').value = ''; document.getElementById('mTitle')._genres = null; document.getElementById('mTitle')._aiFilled = false;
  const statusFilters = ['towatch','watching','watched'];
  document.getElementById('mStatus').value = statusFilters.includes(currentFilter) ? currentFilter : 'towatch';
  document.getElementById('mCategory').value = currentFilter === 'category' && activeCategories.size === 1 ? [...activeCategories][0] : DEFAULT_CATEGORY;
  document.getElementById('mTotalEp').value = '12'; document.getElementById('mFolder').value = '';
  populateFolderDropdown();
  document.getElementById('mScore').value = ''; document.getElementById('mCover').value = '';
  document.getElementById('mSynopsis').value = ''; document.getElementById('mLinks').value = '';
  document.getElementById('mCoverFile').value = ''; document.getElementById('epSourceTag').textContent = '';
  document.getElementById('searchResults').classList.remove('show');
  document.getElementById('sourceCompare').innerHTML = '';
  document.getElementById('coverPreview').innerHTML = '<span class="placeholder">预览</span>';
  document.getElementById('modalNote').style.display = '';
  document.getElementById('btnDeleteInModal').style.display = 'none';
  AnimeMotion.setModalOpen(document.getElementById('modalOverlay'), true);
  document.getElementById('mTitle').focus({ preventScroll: true });
}

function openEditModal(animeId) {
  const a = animeList.find(x => x.id === animeId);
  if (!a) { showToast('未找到番剧'); return; }
  clearTimeout(searchTimer);
  modalRequestGuard.reset();
  editingId = animeId; pendingCoverDataUrl = null; sourceResults = []; chosenSourceIdx = -1;
  document.getElementById('modalTitle').textContent = '编辑番剧';
  document.getElementById('btnSave').textContent = '保存';
  document.getElementById('mTitle').value = a.title; document.getElementById('mTitle')._genres = a.genres || null;
  document.getElementById('mStatus').value = a.status; document.getElementById('mCategory').value = a.category || '';
  document.getElementById('mTotalEp').value = a.totalEpisodes || 12;
  populateFolderDropdown();
  document.getElementById('mFolder').value = a.folderId || '';
  document.getElementById('mScore').value = a.score != null ? a.score : '';
  document.getElementById('mCover').value = a.cover || ''; document.getElementById('mSynopsis').value = a.synopsis || '';
  document.getElementById('mLinks').value = a.sourceUrl || ''; document.getElementById('mCoverFile').value = '';
  document.getElementById('epSourceTag').textContent = '';
  document.getElementById('searchResults').classList.remove('show'); document.getElementById('sourceCompare').innerHTML = '';
  document.getElementById('modalNote').style.display = 'none';
  document.getElementById('btnDeleteInModal').style.display = '';
  const preview = document.getElementById('coverPreview');
  if (a.cover) preview.innerHTML = `<img src="${escapeHtml(a.cover)}" alt="封面预览" onerror="this.parentElement.innerHTML='<span class=\\'placeholder\\'>预览</span>'">`;
  else preview.innerHTML = '<span class="placeholder">预览</span>';
  if (a.covers && a.covers.length >= 1) {
    renderCoverOptions(a.covers);
    var selIdx = a.covers.findIndex(function(c) { return c.url === a.cover; });
    if (selIdx >= 0) selectCover(selIdx);
  } else {
    document.getElementById('coverPicker').style.display = 'none';
  }
  AnimeMotion.setModalOpen(document.getElementById('modalOverlay'), true);
  document.getElementById('mTitle').focus({ preventScroll: true });
}

function previewCoverFile() {
  const file = document.getElementById('mCoverFile').files[0];
  const preview = document.getElementById('coverPreview');
  if (!file) { preview.innerHTML = '<span class="placeholder">预览</span>'; pendingCoverDataUrl = null; return; }
  if (file.size > 500*1024) showToast('图片较大（>500KB），建议使用更小的图片或粘贴 URL');
  const reader = new FileReader();
  reader.onload = () => { pendingCoverDataUrl = reader.result; preview.innerHTML = `<img src="${reader.result}" alt="预览">`; };
  reader.readAsDataURL(file);
}

async function saveAnime() {
  const title = document.getElementById('mTitle').value.trim();
  if (!title) { document.getElementById('mTitle').focus(); return; }
  const status = document.getElementById('mStatus').value;
  const totalEpisodes = parseInt(document.getElementById('mTotalEp').value) || 12;
  const scoreRaw = document.getElementById('mScore').value;
  const coverUrl = document.getElementById('mCover').value.trim() || null;
  const synopsis = document.getElementById('mSynopsis').value.trim();
  const category = normalizeCategory(document.getElementById('mCategory').value);
  const folderId = parseInt(document.getElementById('mFolder').value) || null;
  const sourceUrl = sourceResults.length > 0 && chosenSourceIdx >= 0 ? sourceResults[chosenSourceIdx].url || sourceResults[chosenSourceIdx]._url || '' : '';
  const genres = document.getElementById('mTitle')._genres || [];
  let score = scoreRaw ? parseFloat(scoreRaw) : null;
  if (score !== null && (isNaN(score) || score < 0 || score > 10)) score = null;
  const finalCover = pendingCoverDataUrl || coverUrl;
  // Collect all cover options from picker if visible
  const coverOptsContainer = document.getElementById('coverOptions');
  var savedCovers = [];
  if (coverOptsContainer._covers && coverOptsContainer._covers.length > 0) {
    savedCovers = coverOptsContainer._covers;
  }

  if (editingId) {
    const a = animeList.find(x => x.id === editingId); if (!a) return;
    if (!savedCovers.length && a.covers) savedCovers = a.covers;
    const before = { title: a.title, status: a.status, totalEpisodes: a.totalEpisodes, score: a.score, cover: a.cover, synopsis: a.synopsis, genres: a.genres ? a.genres.slice() : [], covers: a.covers ? a.covers.slice() : [], category: a.category, folderId: a.folderId, sourceUrl: a.sourceUrl, watchedEpisodes: a.watchedEpisodes ? a.watchedEpisodes.slice() : [] };
    const oldTotal = a.totalEpisodes || 12;
    a.title = title; a.status = status; a.totalEpisodes = totalEpisodes;
    a.score = score; a.cover = finalCover; a.synopsis = synopsis; a.sourceUrl = sourceUrl; a.genres = genres; a.covers = savedCovers;
    a.category = category; a.folderId = folderId;
    if (totalEpisodes < oldTotal && a.watchedEpisodes) a.watchedEpisodes = a.watchedEpisodes.filter(e => e <= totalEpisodes);
    applyStatusToWatchedEpisodes(a, status);
    closeModal(); renderCards();
    await saveData();
    showToast('已保存 ✓', { type: 'edit', id: editingId, before: before });
  } else {
    var newId = Date.now();
    var newAnime = { id: newId, title, status, totalEpisodes, watchedEpisodes: [], score, cover: finalCover, covers: savedCovers, synopsis, genres, category, folderId, sourceUrl, addedAt: new Date().toISOString() };
    applyStatusToWatchedEpisodes(newAnime, status);
    animeList.push(newAnime);
    closeModal(); renderCards();
    await saveData();
    showToast('已添加 ✓', { type: 'add', ids: [newId] });
  }
}

async function deleteAnime(id) {
  animeList = animeList.filter(function(a) { return a.id !== id; });
  if (detailPopupId === id) closeDetailPopup();
  if (editingId === id) editingId = null;
  renderCards();
  await saveData();
  // Also delete from cloud
  if (useCloudAuth() && window.AnimeCloud.loggedIn) {
    await window.AnimeCloud.deleteAnime(id).catch(function(e) {
      console.error('Cloud delete error:', e);
      showToast('云端删除失败：' + e.message);
    });
  }
}

let pendingDeleteId = null;
function requestDeleteAnime() {
  if (!editingId) return;
  const a = animeList.find(x => x.id === editingId);
  if (!a) return;
  pendingDeleteId = editingId;
  document.getElementById('deleteConfirmTitle').textContent = '确定要删除「' + a.title + '」吗？';
  AnimeMotion.setModalOpen(document.getElementById('modalOverlay'), false);
  AnimeMotion.setModalOpen(document.getElementById('deleteConfirmOverlay'), true);
}

function closeDeleteConfirm() {
  pendingDeleteId = null;
  AnimeMotion.setModalOpen(document.getElementById('deleteConfirmOverlay'), false);
  if (editingId) AnimeMotion.setModalOpen(document.getElementById('modalOverlay'), true);
}

document.getElementById('btnConfirmDelete').addEventListener('click', async function() {
  if (!pendingDeleteId) return;
  const id = pendingDeleteId;
  const deletedItem = animeList.find(function(x) { return x.id === id; });
  pendingDeleteId = null;
  AnimeMotion.setModalOpen(document.getElementById('deleteConfirmOverlay'), false);
  AnimeMotion.setModalOpen(document.getElementById('modalOverlay'), false);
  await deleteAnime(id);
  if (deletedItem) {
    showToast('已删除 ✓', { type: 'delete', items: [deletedItem] });
  } else {
    showToast('已删除 ✓');
  }
});

function closeModal(e) {
  clearTimeout(searchTimer);
  modalRequestGuard.reset();
  AnimeMotion.setModalOpen(document.getElementById('modalOverlay'), false);
  editingId = null; pendingCoverDataUrl = null; sourceResults = []; chosenSourceIdx = -1;
}

// ===== Batch Add =====
function openBatchAddModal() {
  document.getElementById('batchAddNames').value = '';
  document.getElementById('batchAddCount').textContent = '共 0 个番剧';
  var catLabel = '日漫/番剧';
  var catValue = DEFAULT_CATEGORY;
  var statusValue = 'towatch';
  // Detect category from filter
  if (currentFilter === 'category' && activeCategories.size === 1) {
    var catSel = document.getElementById('mCategory');
    catValue = [...activeCategories][0];
    for (var i = 0; i < catSel.options.length; i++) {
      if (catSel.options[i].value === catValue) { catLabel = catSel.options[i].textContent; break; }
    }
  }
  // Detect status from filter
  var statusLabel = '待看';
  var statusMap = { towatch: '待看', watching: '正在看', watched: '已看完' };
  var statusFilters = ['towatch', 'watching', 'watched'];
  if (statusFilters.indexOf(currentFilter) >= 0) {
    statusValue = currentFilter;
    statusLabel = statusMap[currentFilter];
  }
  document.getElementById('batchAddTargetCat').textContent = statusLabel;
  if (catValue) document.getElementById('batchAddTargetCat').textContent = statusLabel + ' · ' + catLabel;
  document.getElementById('batchAddOverlay')._category = catValue;
  document.getElementById('batchAddOverlay')._status = statusValue;
  AnimeMotion.setModalOpen(document.getElementById('batchAddOverlay'), true);
  setTimeout(function() { document.getElementById('batchAddNames').focus(); }, 100);
}

function closeBatchAddModal() {
  AnimeMotion.setModalOpen(document.getElementById('batchAddOverlay'), false);
}

async function batchAddAnime() {
  var raw = document.getElementById('batchAddNames').value.trim();
  if (!raw) { showToast('请输入至少一个番剧名称'); return; }
  var names = raw.split(/[\n,]+/).map(function(s) { return s.trim(); }).filter(Boolean);
  if (names.length === 0) { showToast('请输入至少一个番剧名称'); return; }
  var category = normalizeCategory(document.getElementById('batchAddOverlay')._category);
  var status = document.getElementById('batchAddOverlay')._status || 'towatch';
  var added = 0;
  var newIds = [];
  for (var i = 0; i < names.length; i++) {
    var title = names[i];
    if (!title) continue;
    if (animeList.some(function(a) { return a.title === title; })) continue;
    var nid = Date.now() + i;
    newIds.push(nid);
    var item = {
      id: nid,
      title: title,
      status: status,
      totalEpisodes: 12,
      watchedEpisodes: [],
      score: null,
      cover: null,
      synopsis: '',
      genres: [],
      category: category,
      folderId: null,
      sourceUrl: '',
      addedAt: new Date().toISOString()
    };
    applyStatusToWatchedEpisodes(item, status);
    animeList.push(item);
    added++;
  }
  if (added > 0) {
    renderCards();
    await saveData();
    showToast('已批量添加 ' + added + ' 部番剧 ✓', { type: 'add', ids: newIds });
  } else {
    showToast('没有新番剧被添加（可能已存在）');
  }
  closeBatchAddModal();
}

// Update count on input
(function() {
  var ta = document.getElementById('batchAddNames');
  if (ta) {
    ta.addEventListener('input', function() {
      var count = this.value.trim().split(/[\n,]+/).filter(Boolean).length;
      document.getElementById('batchAddCount').textContent = '共 ' + count + ' 个番剧';
    });
  }
})();
