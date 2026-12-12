// bootstrap: browser application module. Load order is defined in index.html.
// ===== Init =====
(async function() {
  // Backend 检测与认证、配置加载并行，后端休眠唤醒时无需用户手动点击。
  checkBackend().catch(function (error) {
    console.error('后端检测失败：', error);
  });
  await loadSupabaseConfig(); // load Supabase config from server config.json
  syncScopedDataKeys();
  currentTheme = getScopedItem('app-theme', 'anime') || 'anime';
  compactMode = getScopedItem('anime_compact_mode', '') === '1';
  updateCloudModeUI();
  loadData();
  loadFolders();
  loadSearchHistory();
  applyTheme(currentTheme);
  initAuth();
  await _initAuthReady;
  if (!backendOnline) await loadSourceList();
  renderFolderList();
  renderSourceList();
  renderCards();
  applyCompactMode();
  document.getElementById('cardGrid').setAttribute('aria-busy', 'false');
})();
