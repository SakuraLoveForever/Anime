const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../js/library-core.js');

const library = [
  { id: 1, title: 'Frieren 芙莉莲', category: 'japanese_anime', folderId: 10, status: 'watching', score: 9, totalEpisodes: 28, watchedEpisodes: [1, 2] },
  { id: 2, title: '孤独摇滚', category: 'japanese_anime', folderId: 10, status: 'watched', score: 8.8, totalEpisodes: 12 },
  { id: 3, title: '电影', category: 'movie', folderId: 20, status: 'towatch', score: null, totalEpisodes: 1 },
  { id: 4, title: '国漫', category: 'chinese_anime', folderId: null, status: 'towatch', score: 8.8, totalEpisodes: 24 },
];

test('library selection composes category, status, folder and case-insensitive search without mutation', () => {
  const before = structuredClone(library);
  assert.deepEqual(core.selectLibrary(library, { filter: 'category', categories: new Set(['japanese_anime']), status: 'watching', query: ' FRIEREN ' }).map(item => item.id), [1]);
  assert.deepEqual(core.selectLibrary(library, { filter: 'folder', currentFolderId: 10, status: 'watched' }).map(item => item.id), [2]);
  assert.deepEqual(core.selectLibrary(library, { filter: 'towatch' }).map(item => item.id), [3, 4]);
  assert.deepEqual(core.selectLibrary(library, { filter: 'all', query: '不存在' }), []);
  assert.deepEqual(library, before);
  assert.notEqual(core.selectLibrary(library), library);
});

test('an open progress item stays visible across context, status and search changes', () => {
  const before = structuredClone(library);
  const selected = core.selectLibrary(library, { filter: 'folder', currentFolderId: 20, status: 'watched', query: '不匹配', pinnedId: 1 });
  assert.deepEqual(selected.map(item => item.id), [1]);
  assert.deepEqual(core.selectLibrary(library, { filter: 'watching', pinnedId: 1 }).map(item => item.id), [1]);
  assert.deepEqual(core.selectLibrary(library, { filter: 'watched', pinnedId: 999 }).map(item => item.id), [2]);
  assert.deepEqual(library, before);
});

test('sorting is stable, handles absent values and never changes stored order', () => {
  assert.deepEqual(core.selectLibrary(library, { sortBy: 'score' }).map(item => item.id), [1, 2, 4, 3]);
  assert.deepEqual(core.selectLibrary(library, { sortBy: 'score', sortOrder: 'asc' }).map(item => item.id), [3, 2, 4, 1]);
  assert.deepEqual(core.selectLibrary(library, { sortBy: 'totalEpisodes' }).map(item => item.id), [1, 4, 2, 3]);
  assert.deepEqual(library.map(item => item.id), [1, 2, 3, 4]);
});

test('context counts ignore search and status overlays but retain global category totals', () => {
  assert.deepEqual(core.getContextCounts(library, { filter: 'folder', currentFolderId: 10, status: 'watched', query: '没有' }), {
    all: 4, towatch: 0, watching: 1, watched: 1,
    categories: { japanese_anime: 2, movie: 1, chinese_anime: 1 },
  });
  assert.equal(core.getContextCounts(library, { filter: 'category', categories: ['movie', 'chinese_anime'] }).towatch, 2);
  assert.deepEqual(core.getContextCounts([], { filter: 'all' }), { all: 0, towatch: 0, watching: 0, watched: 0, categories: {} });
});

test('progress normalization deduplicates legacy episodes and derives status without modifying records', () => {
  const item = { totalEpisodes: '4', status: 'watched', watchedEpisodes: ['2', 1, 2, 0, -1, 5, 'bad', 4] };
  const before = structuredClone(item);
  assert.deepEqual(core.getProgress(item), { total: 4, watchedEpisodes: [1, 2, 4], status: 'watching' });
  assert.deepEqual(item, before);
  assert.deepEqual(core.getProgress({}), { total: 12, watchedEpisodes: [], status: 'towatch' });
  assert.equal(core.getEpisodeTotal({ totalEpisodes: 0 }), 12);
  assert.equal(core.getProgress({ totalEpisodes: 1, watchedEpisodes: [1] }).status, 'watched');
});

test('status changes preserve established progress semantics including one-episode works', () => {
  const item = { totalEpisodes: 3, watchedEpisodes: [1, 2, 3] };
  assert.deepEqual(core.withStatus(item, 'watching'), { total: 3, watchedEpisodes: [1, 2], status: 'watching' });
  assert.deepEqual(core.withStatus(item, 'towatch').watchedEpisodes, []);
  assert.deepEqual(core.withStatus({ totalEpisodes: 3 }, 'watched').watchedEpisodes, [1, 2, 3]);
  assert.deepEqual(core.withStatus({ totalEpisodes: 3 }, 'watching').watchedEpisodes, [1]);
  assert.equal(core.withStatus({ totalEpisodes: 1 }, 'watching').status, 'watched');
  assert.deepEqual(item.watchedEpisodes, [1, 2, 3]);
});

test('category normalization preserves valid keys and migrates absent or legacy keys', () => {
  assert.equal(core.normalizeCategory('movie'), 'movie');
  assert.equal(core.normalizeCategory('anime'), 'japanese_anime');
  assert.equal(core.normalizeCategory(''), core.DEFAULT_CATEGORY);
  assert.equal(core.VALID_CATEGORIES.length, 8);
});
