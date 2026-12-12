const UI_ICON_PATHS = {
  "plus": "<path d=\"M12 5v14M5 12h14\"/>",
  "search": "<circle cx=\"10.8\" cy=\"10.8\" r=\"7\"/><path d=\"m16 16 4.5 4.5\"/>",
  "plot": "<path d=\"M12 4v16M3 4.5c3-1 6-.6 9 1.5 3-2.1 6-2.5 9-1.5V19c-3-1-6-.5-9 1.5-3-2-6-2.5-9-1.5z\"/>",
  "menu": "<path d=\"M4 6h16M4 12h16M4 18h16\"/>",
  "close": "<path d=\"m6 6 12 12M6 18 18 6\"/>",
  "settings": "<path d=\"m9 3-.7 3-2.8 1-2.5 1.8L5 12l-2 3.2L5.5 17l2.8 1L9 21h6l.7-3 2.8-1 2.5-1.8-2-3.2 2-3.2L18.5 7l-2.8-1L15 3z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
  "palette": "<path d=\"M12 3a9 9 0 1 0 0 18h1.3a2 2 0 0 0 1.2-3.6 1.5 1.5 0 0 1 1-2.7H18a4 4 0 0 0 4-4C22 6.4 17.5 3 12 3Z\"/><path d=\"M7 10h.01M10 6.5h.01M15 6.5h.01M18 10h.01\"/>",
  "user": "<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21v-2a8 8 0 0 1 16 0v2\"/>",
  "cloud": "<path d=\"M6 18a4.5 4.5 0 1 1 .5-9A6 6 0 0 1 18 8.5a4.8 4.8 0 0 1 0 9.5Z\"/>",
  "offline": "<path d=\"m3 3 18 18M6.5 9A4.5 4.5 0 0 0 6 18h11M9.5 6.5A6 6 0 0 1 18 8.5a4.8 4.8 0 0 1 3 7.5\"/>",
  "grid": "<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/>",
  "list": "<path d=\"M9 5h12M9 12h12M9 19h12M3 5h.01M3 12h.01M3 19h.01\"/>",
  "chevronDown": "<path d=\"m6 9 6 6 6-6\"/>",
  "chevronLeft": "<path d=\"m14 6-6 6 6 6\"/>",
  "arrowDown": "<path d=\"M12 4v16m-6-6 6 6 6-6\"/>",
  "arrowUp": "<path d=\"M12 20V4m-6 6 6-6 6 6\"/>",
  "layers": "<path d=\"m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5\"/>",
  "check": "<path d=\"m5 12 4 4L19 6\"/>",
  "play": "<path d=\"m8 4 13 8-13 8z\"/>",
  "clock": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>",
  "folder": "<path d=\"M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z\"/>",
  "edit": "<path d=\"m16 3 5 5-12 12-6 1 1-6Z\"/>",
  "trash": "<path d=\"M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7\"/>",
  "sparkles": "<path d=\"m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z\"/>",
  "refresh": "<path d=\"M20 7v5h-5M4 17v-5h5M5.5 7a8 8 0 0 1 13-1L20 8M4 16l1.5 2a8 8 0 0 0 13-1\"/>",
  "target": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"5\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/>",
  "image": "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"3\"/><circle cx=\"8\" cy=\"8\" r=\"1\"/><path d=\"m21 15-6-6-9 12\"/>",
  "download": "<path d=\"M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5\"/>",
  "upload": "<path d=\"M12 15V3m-5 5 5-5 5 5M3 16v5h18v-5\"/>",
  "link": "<path d=\"m9 15 6-6M8 16l-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M16 8l2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0\" transform=\"translate(2 0) scale(.83 1)\"/>",
  "logs": "<path d=\"M5 3h14v18H5zM8 7h8M8 11h8M8 15h5\"/>",
  "film": "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4\"/>",
  "monitor": "<rect x=\"2\" y=\"3\" width=\"20\" height=\"14\" rx=\"2\"/><path d=\"M12 17v4M7 21h10\"/>",
  "globe": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><ellipse cx=\"12\" cy=\"12\" rx=\"4\" ry=\"9\"/><path d=\"M3 12h18\"/>",
  "eye": "<path d=\"M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
  "external": "<path d=\"M14 3h7v7M21 3l-9 9M10 3H3v18h18v-7\"/>",
  "info": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 11v6M12 7h.01\"/>"
};
function svgIcon(name) { return '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (UI_ICON_PATHS[name] || UI_ICON_PATHS.grid) + '</svg>'; }

// ===== Sidebar =====
function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  sidebar.classList.toggle('collapsed');
  const btn = sidebar.querySelector('.sidebar-toggle');
  if (btn) {
    btn.title = sidebar.classList.contains('collapsed') ? '展开侧边栏' : '收起侧边栏';
    btn.setAttribute('aria-label', btn.title);
    btn.setAttribute('aria-expanded', String(!sidebar.classList.contains('collapsed')));
  }
}
let sidebarOpener = null;
function openSidebar() {
  sidebarOpener = document.activeElement;
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('sidebarOverlay').classList.add('show');
  syncSidebarAccess();
  document.querySelector('#sidebar .nav-item').focus();
}
function closeSidebar() {
  const sidebar = document.getElementById('sidebar');
  const wasOpen = sidebar.classList.contains('open');
  sidebar.classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('show');
  if (wasOpen && sidebarOpener && sidebarOpener.isConnected) sidebarOpener.focus();
}

// ===== Folders =====
function renderFolderList() {
  const container = document.getElementById('sidebarFolders');
  if (!container) return;
  container.innerHTML = folderList.map(f => {
    const count = animeList.filter(a => a.folderId === f.id).length;
    return `<div class="folder-row"><button class="nav-item${currentFolderId === f.id ? ' active' : ''}" onclick="openFolder(${f.id})" title="${escapeHtml(f.name)} · ${count} 部"><span class="nav-icon">${svgIcon('folder')}</span><span class="nav-label">${escapeHtml(f.name)}</span><span class="nav-badge">${count}</span></button><button class="folder-delete" onclick="deleteFolder(${f.id})" aria-label="删除收藏夹 ${escapeHtml(f.name)}" title="删除收藏夹">${svgIcon('close')}</button></div>`;
  }).join('');
}

function openFolder(id) {
  currentFolderId = id;
  currentFilter = 'folder';
  activeCategories.clear();
  currentStatusFilter = null;
  document.getElementById('searchInput').value = '';
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('[data-cat]').forEach(el => el.classList.remove('active'));
  updateStatHighlight(null);
  renderCards();
  renderFolderList();
  closeSidebar();
}

// ===== Keyboard =====
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (document.getElementById('libraryTools').matches(':popover-open')) return;
    if (document.getElementById('cloudModePopover').classList.contains('show')) { closeCloudModePopover(); return; }
    if (document.getElementById('themePopover').classList.contains('show')) { closeThemePopover(); return; }
    const modal = AnimeMotion.topModal();
    if (modal) {
      const close = {
        settingsModalOverlay: closeSettingsModal, sourceModalOverlay: closeAddSourceModal,
        batchSourceModalOverlay: closeBatchSourceModal, folderModalOverlay: closeFolderModal,
        sourceManagerOverlay: closeSourceManager, semanticSearchOverlay: closeSemanticSearchModal,
        recommendOverlay: closeRecommendModal, deleteConfirmOverlay: closeDeleteConfirm,
        modalOverlay: closeModal, logModalOverlay: closeLogPanel,
        batchAddOverlay: closeBatchAddModal, authModalOverlay: closeAuthModal,
      };
      close[modal.id]();
      return;
    }
    if (document.getElementById('detailOverlay').style.display !== 'none') { closeDetailPopup(); return; }
    if (document.getElementById('sidebar').classList.contains('open')) { closeSidebar(); return; }
    if (selectionMode) { toggleSelectionMode(); return; }
    hideSearchHistory();
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    const blocked = AnimeMotion.topModal() || document.getElementById('sidebar').classList.contains('open')
      || document.getElementById('detailOverlay').style.display !== 'none'
      || document.getElementById('cloudModePopover').classList.contains('show')
      || document.getElementById('themePopover').classList.contains('show')
      || document.getElementById('libraryTools').matches(':popover-open');
    if (!blocked) toggleMainSearch();
  }
});

// ===== Theme System =====
const THEMES = [
  { id: 'anime',   name: 'Anime',   icon: '◈', desc: '深夜蓝与流星青（默认）' },
  { id: 'spotify', name: 'Spotify', icon: '●', desc: '炭黑底色，清新绿点缀' },
  { id: 'apple',   name: 'Apple',   icon: '◈', desc: '石墨灰与清透蓝' },
  { id: 'claude',  name: 'Claude',  icon: '◆', desc: '温暖深褐，陶土橙点缀' },
  { id: 'linear',  name: 'Linear',  icon: '▣', desc: '极深黑与柔和紫' },
  { id: 'lovable', name: 'Lovable', icon: '◇', desc: '暖灰底色，柔和琥珀' },
  { id: 'tesla',   name: 'Tesla',   icon: '○', desc: '极简深黑，经典红点缀' },
];
let currentTheme = getScopedItem('app-theme', 'anime') || 'anime';

function applyTheme(id) {
  currentTheme = id;
  document.documentElement.setAttribute('data-theme', id);
  setScopedItem('app-theme', id);
  updateThemeButton();
}

function cycleTheme() {
  const idx = THEMES.findIndex(t => t.id === currentTheme);
  const next = THEMES[(idx + 1) % THEMES.length];
  applyTheme(next.id);
  showToast(`主题切换：${next.icon} ${next.name} — ${next.desc}`);
  renderThemePopover();
}

function toggleThemePopover() {
  const popover = document.getElementById('themePopover');
  const backdrop = document.getElementById('themePopoverBackdrop');
  if (popover.classList.contains('show')) {
    closeThemePopover();
    return;
  }
  renderThemePopover();
  popover.classList.add('show');
  backdrop.classList.add('show');
  document.getElementById('btnTheme').setAttribute('aria-expanded','true');
  popover.querySelector('button')?.focus();
  const btn = document.getElementById('btnTheme');
  if (btn) {
    const rect = btn.getBoundingClientRect();
    popover.style.top = (rect.bottom + 8) + 'px';
    popover.style.right = (window.innerWidth - rect.right) + 'px';
  }
}

function closeThemePopover() {
  const popover = document.getElementById('themePopover');
  const button = document.getElementById('btnTheme');
  const wasOpen = popover.classList.contains('show');
  const focused = document.activeElement;
  const restoreFocus = popover.contains(focused) || focused === button || focused === document.body;
  popover.classList.remove('show');
  document.getElementById('themePopoverBackdrop').classList.remove('show');
  button.setAttribute('aria-expanded','false');
  if (wasOpen && restoreFocus) button.focus();
}

function renderThemePopover() {
  const popover = document.getElementById('themePopover');
  popover.innerHTML = THEMES.map(t => `
    <button class="theme-option${t.id === currentTheme ? ' active' : ''}" onclick="setTheme('${t.id}');renderThemePopover();">
      <span class="theme-option-icon theme-swatch" data-swatch="${t.id}" aria-hidden="true"></span>
      <span class="theme-option-info">
        <div class="theme-option-name">${t.name}</div>
        <div class="theme-option-desc">${t.desc}</div>
      </span>
      <span class="theme-option-check">✓</span>
    </button>
  `).join('');
}

function runLibraryTool(action) {
  document.getElementById('libraryTools').hidePopover();
  const tools = { batchAiFillAll, reclassifyAll, requestRecommendations, batchFetchCovers };
  if (tools[action]) tools[action]();
}

// Keep a small-screen closed drawer out of sequential keyboard navigation.
const sidebarMedia = matchMedia('(max-width: 768px)');
const responsiveStatusControls = ['backendStatus','btnCloudMode'].map(id => {
  const control = document.getElementById(id);
  const home = document.createComment(id + ' desktop position');
  control.before(home);
  return {control,home};
});
function syncResponsiveStatus() {
  const target = document.getElementById('sidebarStatus');
  responsiveStatusControls.forEach(({control,home}) => {
    if (sidebarMedia.matches) target.append(control); else home.after(control);
  });
  if (!sidebarMedia.matches) {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('show');
  }
  syncSidebarAccess();
}
function syncSidebarAccess() {
  const sidebar = document.getElementById('sidebar');
  sidebar.inert = sidebarMedia.matches && !sidebar.classList.contains('open');
}
new MutationObserver(syncSidebarAccess).observe(document.getElementById('sidebar'),{attributes:true,attributeFilter:['class']});
sidebarMedia.addEventListener('change',syncResponsiveStatus);
syncResponsiveStatus();
document.getElementById('sidebar').addEventListener('keydown',event=>{
  if(event.key!=='Tab'||!sidebarMedia.matches) return;
  if(AnimeMotion.topModal() || document.getElementById('detailOverlay').style.display !== 'none') return;
  if(document.getElementById('cloudModePopover').classList.contains('show') || document.getElementById('themePopover').classList.contains('show')) return;
  const controls=[...event.currentTarget.querySelectorAll('a[href],button')].filter(el=>el.getClientRects().length&&!el.disabled);
  if(event.shiftKey&&document.activeElement===controls[0]) { event.preventDefault(); controls.at(-1).focus(); }
  else if(!event.shiftKey&&document.activeElement===controls.at(-1)) { event.preventDefault(); controls[0].focus(); }
});

function setTheme(id) {
  if (id === currentTheme) { closeThemePopover(); return; }
  applyTheme(id);
  renderThemePopover();
  const t = THEMES.find(x => x.id === id);
  if (t) showToast(`主题切换：${t.icon} ${t.name} — ${t.desc}`);
  closeThemePopover();
}

function updateThemeButton() {
  const btn = document.getElementById('btnTheme');
  const t = THEMES.find(x => x.id === currentTheme);
  if (btn && t) btn.title = `当前主题：${t.name} — ${t.desc}（点击切换）`;
}
