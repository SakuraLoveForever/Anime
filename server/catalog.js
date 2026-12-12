const cheerio = require('cheerio');

function createCatalog({ fetch, log }) {
  // ========== Helpers ==========

  async function fetchHTML(url) {
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return await resp.text();
  }

  function detectSite(url) {
    try {
      const host = new URL(url).hostname.replace('www.', '').replace(/^m\./, '');
      if (host === 'bgm.tv' || host === 'bangumi.tv' || host === 'chii.in') return 'bgm';
      if (host === 'myanimelist.net') return 'mal';
      if (host === 'anilist.co') return 'anilist';
      return 'generic';
    } catch { return null; }
  }

  function resolveUrl(href, baseUrl) {
    if (!href) return '';
    if (href.startsWith('http')) return href;
    if (href.startsWith('//')) return 'https:' + href;
    try { return new URL(href, baseUrl).href; } catch(e) { return ''; }
  }
  // ========== bgm.tv Parser ==========

  async function searchBgm(query) {
    const url = `https://bgm.tv/subject_search/${encodeURIComponent(query)}?cat=2`;
    const html = await fetchHTML(url);
    const $ = cheerio.load(html);
    const results = [];
    $('#browserItemList > li').each((i, el) => {
      if (results.length >= 6) return false;
      const $el = $(el);
      const $a = $el.find('h3 a.l').first();
      const title = $a.text().trim();
      const href = $a.attr('href') || '';
      const idMatch = href.match(/subject\/(\d+)/);
      const id = idMatch ? parseInt(idMatch[1]) : null;
      const $img = $el.find('img.cover').first();
      const cover = ($img.attr('src') || '').replace(/^\/\//, 'https://');
      const $info = $el.find('p.info, span.tip').first();
      const infoText = $info.text().trim();
      const epMatch = infoText.match(/(\d+)\s*话/);
      const episodes = epMatch ? parseInt(epMatch[1]) : 0;
      const $score = $el.find('.rateInfo .fade, .rate_text').first();
      const score = parseFloat($score.text().trim()) || null;
      if (title) results.push({ title, id, cover, episodes, score, source: 'bgm.tv', url: `https://bgm.tv${href}` });
    });
    return results;
  }

  async function parseBgmSubject(id) {
    const html = await fetchHTML(`https://bgm.tv/subject/${id}`);
    const $ = cheerio.load(html);
    const title = $('h1.nameSingle a').first().text().trim()
      || $('#headerSubject h1 a').first().text().trim()
      || $('meta[property="og:title"]').attr('content') || '';
    const cover = ($('img.cover').first().attr('src') || $('meta[property="og:image"]').attr('content') || '').replace(/^\/\//, 'https://');
    let episodes = 0;
    $('#infobox li').each((i, el) => {
      const text = $(el).text();
      const m = text.match(/话数[：:]\s*(\d+)/) || text.match(/(\d+)\s*话/);
      if (m) episodes = parseInt(m[1]);
    });
    const synopsis = $('#subject_summary').text().trim()
      || $('meta[property="og:description"]').attr('content') || '';
    const scoreText = $('.global_rating .number').first().text().trim()
      || $('.rateInfo .fade').first().text().trim();
    const score = parseFloat(scoreText) || null;
    const genres = [];
    $('.subject_tag_section a span, .subject_tag_section span a').each((i, el) => {
      const g = $(el).text().trim();
      if (g && genres.length < 8) genres.push(g);
    });
    // Detect anime type
    let animeType = null;
    $('#infobox li').each((i, el) => {
      const text = $(el).text().replace(/\s+/g, ' ');
      if (text.includes('类型:') || text.includes('類型:')) {
        const val = text.replace(/类型[：:]|類型[：:]/g, '').trim().toLowerCase();
        if (val.includes('tv') || val.includes('テレビ') || val.includes('tv动画')) animeType = 'tv';
        else if (val.includes('剧场') || val.includes('movie') || val.includes('映画') || val.includes('電影')) animeType = 'movie';
        else if (val.includes('ova') || val.includes('oad')) animeType = 'ova';
        else if (val.includes('web')) animeType = 'web';
        return false;
      }
    });
    return { title, id: parseInt(id), cover, episodes, synopsis: synopsis.substring(0, 2000), score, genres, animeType, source: 'bgm.tv', url: `https://bgm.tv/subject/${id}` };
  }

  // ========== MyAnimeList Parser (via Jikan) ==========

  async function searchMal(query) {
    const resp = await fetch(
      `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(query)}&limit=6&sfw=true`,
      { signal: AbortSignal.timeout(10000) }
    );
    const json = await resp.json();
    return (json.data || []).map(item => ({
      title: item.title, id: item.mal_id,
      episodes: item.episodes || 0,
      cover: item.images?.jpg?.large_image_url || '',
      score: item.score || null,
      synopsis: (item.synopsis || '').substring(0, 2000),
      genres: (item.genres || []).map(g => g.name),
      animeType: item.type ? item.type.toLowerCase() : null,
      source: 'myanimelist.net',
      url: item.url || `https://myanimelist.net/anime/${item.mal_id}/`,
    }));
  }

  async function fetchMalFull(id) {
    try {
      const resp = await fetch(
        `https://api.jikan.moe/v4/anime/${id}/full`,
        { signal: AbortSignal.timeout(10000) }
      );
      const json = await resp.json();
      const item = json.data;
      if (!item) return null;
      return {
        title: item.title,
        episodes: item.episodes || 0,
        cover: item.images?.jpg?.large_image_url || '',
        score: item.score || null,
        synopsis: (item.synopsis || '').substring(0, 2000),
        genres: (item.genres || []).map(g => g.name),
        category: item.type ? item.type.toLowerCase() : null,
        source: 'myanimelist.net',
        url: item.url || `https://myanimelist.net/anime/${item.mal_id}/`,
      };
    } catch(e) { return null; }
  }

  // ========== Generic Search (for custom sources) ==========

  async function genericSearch(searchUrlTemplate, query) {
    const url = searchUrlTemplate.replace('{query}', encodeURIComponent(query));
    const html = await fetchHTML(url);
    const $ = cheerio.load(html);
    const results = [];
    const seenUrls = new Set();

    // Try common list-item selectors
    const listSelectors = [
      'li:has(a)', '.item:has(a)', '.result:has(a)', '.card:has(a)',
      'article:has(a)', '.video-item:has(a)', '.anime-item:has(a)',
      '.myui-vodlist__box', '.myui-vodlist__thumb',
      '.module-item', '.module-poster',
      '.stui-vodlist__box', '.stui-vodlist__thumb',
      '.hl-list-item', '.hl-item',
      '[class*="item"]:has(a img)', '[class*="card"]:has(a)',
      '[class*="list"] li:has(a)', '[class*="vod"]:has(a)',
      '.public-list-box .public-list-exp', '.video-block',
      '.search-result', '.result-item',
      'a:has(img):not(:has(a))',
    ];

    let found = false;
    for (const sel of listSelectors) {
      if (found) break;
      const items = $(sel);
      if (items.length === 0) continue;

      items.each((i, el) => {
        if (results.length >= 8) return false;
        const $el = $(el);

        // Find link
        let $a = $el.find('a').first();
        if (!$a.length && $el.is('a')) $a = $el;
        const href = $a.attr('href') || '';
        if (!href) return;

        // Find image
        const $img = $el.find('img').first();
        const cover = $img.attr('src') || $img.attr('data-src') || $img.attr('data-original') || '';

        // Find title: try various selectors
        let title = '';
        const titleSelectors = [
          '.title', '.name', 'h3', 'h4', 'h2', '.video-name',
          '.module-item-title', '.stui-vodlist__title',
          '.hl-item-title', '.myui-vodlist__title',
          '[class*="title"]', '[class*="name"]',
        ];
        for (const tSel of titleSelectors) {
          const $t = $el.find(tSel).first();
          if ($t.length) { title = $t.text().trim(); break; }
        }
        if (!title) title = $a.attr('title') || $a.text().trim() || $img.attr('alt') || '';
        // Clean up title
        title = title.replace(/\s+/g, ' ').substring(0, 100);

        const resolvedUrl = resolveUrl(href, url);
        const resolvedCover = resolveUrl(cover, url);

        if (title && resolvedUrl && !seenUrls.has(resolvedUrl)) {
          seenUrls.add(resolvedUrl);
          found = true;
          results.push({
            title,
            cover: resolvedCover,
            url: resolvedUrl,
            source: new URL(url).hostname,
            episodes: 0,
            id: null,
            score: null,
          });
        }
      });
    }

    return results;
  }

  // ========== Generic Detail Parser ==========

  async function parseGeneric(url) {
    const html = await fetchHTML(url);
    const $ = cheerio.load(html);

    // Title
    let title = $('meta[property="og:title"]').attr('content')
      || $('title').text().trim() || '';
    if (!title) {
      title = $('h1').first().text().trim()
        || $('h2').first().text().trim()
        || $('.title').first().text().trim() || '';
    }
    title = title.replace(/\s+/g, ' ').substring(0, 200);

    // Cover
    let cover = ($('meta[property="og:image"]').attr('content') || '');
    if (!cover) {
      const $img = $('img.poster, img.cover, img.thumb, .detail-poster img, .video-cover img').first();
      cover = $img.attr('src') || $img.attr('data-src') || '';
    }
    cover = resolveUrl(cover, url);

    // Synopsis
    let synopsis = $('meta[property="og:description"]').attr('content')
      || $('meta[name="description"]').attr('content') || '';
    if (!synopsis) {
      synopsis = $('.desc, .description, .summary, .detail-desc, .video-desc, [class*="intro"], [class*="summary"]').first().text().trim() || '';
    }

    // Episodes: try many patterns
    let episodes = 0;
    const bodyText = $('body').text();
    const epPatterns = [
      /集\s*数[：:]\s*(\d+)/, /话\s*数[：:]\s*(\d+)/,
      /共\s*(\d+)\s*集/, /全\s*(\d+)\s*集/, /全\s*(\d+)\s*话/,
      /更新至\s*(\d+)\s*集/, /已更新\s*(\d+)\s*集/,
      /连载至\s*(\d+)\s*集/, /状态[：:][^共全]*(\d+)\s*[集话]/,
      /总共\s*(\d+)\s*[集话]/, /(\d+)\s*集全/,
      /episodes?[：:"\s]*(\d+)/i, /总集数[：:]\s*(\d+)/,
      /[集话]数[：:]\s*总共\s*(\d+)/,
    ];
    for (const pat of epPatterns) {
      const m = bodyText.match(pat);
      if (m) { episodes = parseInt(m[1]); break; }
    }

    // Score
    let score = null;
    const scoreMatch = bodyText.match(/(?:评分|分数|rating|score)[：:\s]*(\d+\.?\d*)/i);
    if (scoreMatch) score = parseFloat(scoreMatch[1]) || null;

    // Genres / tags
    const genres = [];
    $('a[href*="tag"], a[href*="genre"], a[href*="category"], .tags a, .genres a, [class*="tag"] a').each((i, el) => {
      const g = $(el).text().trim();
      if (g && g.length < 10 && genres.length < 8) genres.push(g);
    });

    return {
      title, id: null, episodes, cover,
      synopsis: synopsis.substring(0, 2000),
      score, genres,
      source: new URL(url).hostname, url,
    };
  }

  // ========== Built-in Sources ==========

  const SOURCE_NAMES = {
    'bgm.tv': 'Bangumi 番组计划',
    'myanimelist.net': 'MyAnimeList',
    'anilist.co': 'AniList',
  };

  const SEARCH_FUNCTIONS = {
    'bgm.tv': searchBgm,
    'myanimelist.net': searchMal,
    'anilist.co': searchAniList,
  };

  // Detect if a source key or URL matches a built-in source
  function matchBuiltInSource(key, url) {
    // Direct key match (e.g. "bgm.tv", "anilist.co")
    if (SEARCH_FUNCTIONS[key]) return key;
    if (!url) return null;
    // URL pattern match
    const patterns = {
      'bgm.tv': 'bgm.tv/subject_search',
      'myanimelist.net': 'myanimelist.net/anime',
      'anilist.co': 'anilist.co',
    };
    for (const [k, pat] of Object.entries(patterns)) {
      if (url.includes(pat)) return k;
    }
    return null;
  }

  const PARSE_FUNCTIONS = {
    'bgm': parseBgmSubject,
    'mal': async (id) => {
      const resp = await fetch(`https://api.jikan.moe/v4/anime/${id}/full`, { signal: AbortSignal.timeout(10000) });
      const json = await resp.json();
      const item = json.data;
      return {
        title: item.title, id: item.mal_id, episodes: item.episodes || 0,
        cover: item.images?.jpg?.large_image_url || '',
        score: item.score || null,
        synopsis: (item.synopsis || '').substring(0, 2000),
        genres: (item.genres || []).map(g => g.name),
        animeType: item.type ? item.type.toLowerCase() : null,
        source: 'myanimelist.net', url: item.url || `https://myanimelist.net/anime/${item.mal_id}/`,
      };
    },
  };
  // ========== AniList Cover Search ==========
  async function searchAniList(title) {
    const query = `
      query ($search: String) {
        Page(perPage: 6) {
          media(search: $search, type: ANIME) {
            id
            title { romaji english native }
            coverImage { extraLarge large medium }
            episodes
            averageScore
            description(asHtml: false)
            genres
            format
            siteUrl
          }
        }
      }`;
    try {
      const resp = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ query, variables: { search: title } }),
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) return [];
      const json = await resp.json();
      return (json.data?.Page?.media || []).map(m => ({
        id: m.id,
        title: m.title?.romaji || m.title?.english || m.title?.native || '',
        titleEn: m.title?.english || m.title?.romaji || '',
        episodes: m.episodes || 0,
        score: m.averageScore ? m.averageScore / 10 : null,
        synopsis: (m.description || '').replace(/<[^>]*>/g, ''),
        genres: m.genres || [],
        format: (m.format || '').toLowerCase(),
        cover: m.coverImage?.extraLarge || m.coverImage?.large || m.coverImage?.medium || '',
        url: m.siteUrl || `https://anilist.co/anime/${m.id}`,
        source: 'anilist.co',
      }));
    } catch(e) { return []; }
  }

  // ========== Web Cover Search (fallback) ==========

  // Search Baidu image for cover art of ANY title (anime, tokusatsu, live-action, Chinese).
  // AniList only indexes anime, so this is the fallback that covers everything else.
  async function webCoverSearch(title) {
    try {
      const url = 'https://image.baidu.com/search/acjson?tn=resultjson_com&ipn=rj&word=' +
        encodeURIComponent(title + ' 封面') + '&pn=0&rn=20&ie=utf-8&oe=utf-8';
      const resp = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
          'Referer': 'https://image.baidu.com/',
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!resp.ok) { log.warn('网络图片搜索失败 HTTP ' + resp.status + '：「' + title + '」'); return []; }
      const txt = await resp.text();
      const json = JSON.parse(txt);
      const urls = [];
      for (const d of (json.data || [])) {
        if (d.thumbURL && urls.length < 10) urls.push(d.thumbURL);
      }
      log.debug('webCoverSearch', { title, count: urls.length });
      return urls;
    } catch(e) { log.warn('网络图片搜索出错：「' + title + '」' + e.message); return []; }
  }

  return { SOURCE_NAMES, SEARCH_FUNCTIONS, PARSE_FUNCTIONS, detectSite, matchBuiltInSource, genericSearch, parseGeneric, searchAniList, webCoverSearch };
}

module.exports = { createCatalog };
