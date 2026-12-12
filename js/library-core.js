// Pure library rules shared by list rendering, progress updates and Node tests.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AnimeLibraryCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  const VALID_CATEGORIES = Object.freeze(['chinese_anime', 'japanese_anime', 'theatrical_anime', 'anime_movie', 'movie', 'tv_drama', 'web_drama', 'documentary']);
  const DEFAULT_CATEGORY = 'japanese_anime';

  function normalizeCategory(category) {
    return VALID_CATEGORIES.includes(category) ? category : DEFAULT_CATEGORY;
  }

  function getEpisodeTotal(item) {
    const total = parseInt(item && item.totalEpisodes, 10);
    return total > 0 ? total : 12;
  }

  function getProgress(item) {
    const total = getEpisodeTotal(item);
    const episodes = item && Array.isArray(item.watchedEpisodes) ? item.watchedEpisodes : [];
    const watchedEpisodes = [...new Set(episodes.map(episode => parseInt(episode, 10))
      .filter(episode => episode >= 1 && episode <= total))].sort((a, b) => a - b);
    const status = watchedEpisodes.length === 0 ? 'towatch' : watchedEpisodes.length >= total ? 'watched' : 'watching';
    return { total, watchedEpisodes, status };
  }

  function withStatus(item, status) {
    const progress = getProgress(item);
    let episodes = progress.watchedEpisodes;
    if (status === 'watched') episodes = Array.from({ length: progress.total }, (_, i) => i + 1);
    else if (status === 'towatch') episodes = [];
    else if (status === 'watching') {
      if (!episodes.length) episodes = [1];
      if (episodes.length >= progress.total && progress.total > 1) episodes = episodes.filter(episode => episode < progress.total);
    }
    return getProgress({ totalEpisodes: progress.total, watchedEpisodes: episodes });
  }

  function getContextLibrary(library, options = {}) {
    const { filter, currentFolderId, categories = [] } = options;
    if (filter === 'folder' && currentFolderId) return library.filter(item => item.folderId === currentFolderId);
    const selectedCategories = new Set(categories);
    if (filter === 'category' && selectedCategories.size) return library.filter(item => selectedCategories.has(item.category));
    return library;
  }

  function selectLibrary(library, options = {}) {
    let selected = getContextLibrary(library, options).slice();
    const { filter = 'all', status, pinnedId, query = '', sortBy, sortOrder = 'desc' } = options;
    const pinned = pinnedId == null ? null : library.find(item => item.id === pinnedId);
    const wantedStatus = status || (!['all', 'folder', 'category'].includes(filter) ? filter : null);
    if (wantedStatus) selected = selected.filter(item => item.status === wantedStatus || item === pinned);
    // Keep the open progress item present until its popup closes, even when its status changes.
    if (pinned && !selected.some(item => item.id === pinnedId)) selected.push(pinned);
    const search = query.trim().toLowerCase();
    if (search) selected = selected.filter(item => item.title.toLowerCase().includes(search) || item === pinned);
    if (sortBy) selected.sort((a, b) => {
      const key = sortBy === 'score' ? 'score' : 'totalEpisodes';
      const delta = (a[key] || 0) - (b[key] || 0);
      return sortOrder === 'desc' ? -delta : delta;
    });
    return selected;
  }

  function getContextCounts(library, options = {}) {
    const counts = { all: library.length, towatch: 0, watching: 0, watched: 0, categories: {} };
    for (const item of getContextLibrary(library, options)) counts[item.status] = (counts[item.status] || 0) + 1;
    for (const item of library) counts.categories[item.category] = (counts.categories[item.category] || 0) + 1;
    return counts;
  }

  return Object.freeze({ VALID_CATEGORIES, DEFAULT_CATEGORY, normalizeCategory, getEpisodeTotal, getProgress, withStatus, selectLibrary, getContextCounts });
});
