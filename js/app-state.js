// Supabase configuration is loaded from /api/config, never embedded in source.
window.SUPABASE_URL = '';
window.SUPABASE_ANON_KEY = '';
// app-state: browser application module. Load order is defined in index.html.
// ===== Config =====
let BACKEND_URL = localStorage.getItem('anime_backend_url') || '';
const CLOUD_MODE_KEY = 'anime_cloud_mode';
let cloudMode = localStorage.getItem(CLOUD_MODE_KEY) !== 'offline';
let localUser = window.LocalAuth ? window.LocalAuth.currentUser() : null;

function isSupabaseConfigured() {
  return !!(window.SUPABASE_URL && window.SUPABASE_ANON_KEY);
}

function isCloudDataMode() {
  return cloudMode && isSupabaseConfigured();
}

function scopedStorageKey(baseKey) {
  if (isCloudDataMode()) return baseKey;
  const userId = localUser && localUser.id ? localUser.id : 'guest';
  if (window.LocalAuthCore && window.LocalAuthCore.createUserStorageKey) {
    return window.LocalAuthCore.createUserStorageKey(userId, baseKey);
  }
  return 'offline_' + userId + '_' + baseKey;
}

function getScopedItem(baseKey, fallback) {
  let value = localStorage.getItem(scopedStorageKey(baseKey));
  // Compatibility with versions that used offline_<key> before local accounts existed.
  if (value === null && !isCloudDataMode() && !localUser) {
    value = localStorage.getItem('offline_' + baseKey);
    if (value === null && ['anime_api_key', 'anime_api_key_server', 'anime_api_provider', 'anime_api_url', 'anime_api_model', 'app-theme', 'anime_compact_mode'].indexOf(baseKey) !== -1) {
      value = localStorage.getItem(baseKey);
    }
  }
  return value === null ? (fallback === undefined ? null : fallback) : value;
}

function setScopedItem(baseKey, value) {
  localStorage.setItem(scopedStorageKey(baseKey), value);
}

function removeScopedItem(baseKey) {
  localStorage.removeItem(scopedStorageKey(baseKey));
}

function syncScopedDataKeys() {
  DATA_KEY = isCloudDataMode() ? _DK : scopedStorageKey(_DK);
  FOLDERS_KEY = isCloudDataMode() ? _FK : scopedStorageKey(_FK);
  SOURCES_KEY = isCloudDataMode() ? _SK : scopedStorageKey(_SK);
  SEARCH_HISTORY_KEY = isCloudDataMode() ? _SHK : scopedStorageKey(_SHK);
}

// ===== Data =====
const _DK = 'anime_tracker_data';
const _FK = 'anime_folders';
const _SK = 'anime_sources_v2';
const _SHK = 'anime_search_history';
const _RAK = 'anime_remembered_accounts';
let DATA_KEY = '';
let FOLDERS_KEY = '';
let SOURCES_KEY = '';
let SEARCH_HISTORY_KEY = '';
syncScopedDataKeys();
let animeList = [];
let folderList = [];
let sourceList = [];
let editingId = null;
let currentFilter = 'all';
let activeCategories = new Set();
let currentFolderId = null;
let currentStatusFilter = null;
let sortBy = null;       // 'score' | 'totalEpisodes' | null
let sortOrder = 'desc';  // 'asc' | 'desc'
let selectionMode = false;
let selectedIds = new Set();
let backendOnline = false;
let backendHealthMonitor = null;
let pendingCoverDataUrl = null;
let sourceResults = [];
let chosenSourceIdx = -1;
let searchTimer = null;
let modalRequestGuard = window.ModalRequestCore.createModalRequestGuard();
let detailPopupId = null;
let _initAuthReady = null;    // Promise that resolves when auth state is settled
let _cloudDataLoadedForUid = null;
const CLOUD_SESSION_MARKER_KEY = 'cloud_synced_session_uid';

// Browser adapters retain the established mutating API; the domain rules stay pure.
const VALID_CATEGORIES = AnimeLibraryCore.VALID_CATEGORIES;
const DEFAULT_CATEGORY = AnimeLibraryCore.DEFAULT_CATEGORY;
const normalizeCategory = AnimeLibraryCore.normalizeCategory;
const getEpisodeTotal = AnimeLibraryCore.getEpisodeTotal;
function normalizeWatchedEpisodes(item) {
  if (!item) return [];
  item.watchedEpisodes = AnimeLibraryCore.getProgress(item).watchedEpisodes;
  return item.watchedEpisodes;
}
function normalizeAnimeProgressStatus(item) {
  if (!item) return 'towatch';
  const progress = AnimeLibraryCore.getProgress(item);
  item.watchedEpisodes = progress.watchedEpisodes;
  item.status = progress.status;
  return item.status;
}
function applyStatusToWatchedEpisodes(item, status) {
  if (!item) return 'towatch';
  const progress = AnimeLibraryCore.withStatus(item, status);
  item.watchedEpisodes = progress.watchedEpisodes;
  item.status = progress.status;
  return item.status;
}
