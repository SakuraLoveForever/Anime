const VALID_CATEGORIES = new Set([
  'chinese_anime', 'japanese_anime', 'theatrical_anime', 'anime_movie',
  'movie', 'tv_drama', 'web_drama', 'documentary',
]);
const ANIME_SOURCE_CATEGORIES = new Set(['chinese_anime', 'japanese_anime', 'theatrical_anime', 'anime_movie', 'movie', 'tv_drama', 'web_drama', 'documentary']);
const CATEGORY_LABELS = {
  chinese_anime: '国漫/国产动画',
  japanese_anime: '日漫/TV番剧',
  theatrical_anime: '剧场版动画',
  anime_movie: '动画电影',
  movie: '真人电影',
  tv_drama: '电视剧',
  web_drama: '网剧',
  documentary: '纪录片',
};

function normalizeCategory(category) {
  return VALID_CATEGORIES.has(category) ? category : null;
}

function shouldUseAnimeSources(category) {
  return !category || ANIME_SOURCE_CATEGORIES.has(category);
}

module.exports = { normalizeCategory, shouldUseAnimeSources, CATEGORY_LABELS };
