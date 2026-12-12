'use strict';

const { normalizeCategory, shouldUseAnimeSources } = require('../categories.js');

module.exports = function registerSourcesRoutes(app, { storage, catalog }) {
  const { customSources, saveCustomSources } = storage;
  const { SOURCE_NAMES, SEARCH_FUNCTIONS, PARSE_FUNCTIONS, detectSite, matchBuiltInSource, genericSearch, parseGeneric } = catalog;

  // GET /api/sources — list all sources (built-in + custom)
  const BUILTIN_DEFAULT_URLS = {
    'bgm.tv': 'https://bgm.tv/subject_search/{query}?cat=2',
    'myanimelist.net': 'https://myanimelist.net/anime.php?q={query}',
    'anilist.co': 'https://anilist.co/search/anime/{query}',
  };

  app.get('/api/sources', (_req, res) => {
    const builtIn = Object.keys(SOURCE_NAMES).map(key => ({
      key,
      name: SOURCE_NAMES[key],
      type: 'builtin',
      searchUrl: BUILTIN_DEFAULT_URLS[key] || '',
      supportsSearch: true,
      supportsParse: true,
    }));
    const custom = customSources.map(cs => ({
      key: cs.id,
      name: cs.name,
      type: 'custom',
      searchUrl: cs.searchUrl,
      supportsSearch: true,
      supportsParse: true,
    }));
    res.json({ builtIn, custom });
  });

  // GET /api/search?q=xxx&sources=a,b,c
  app.get('/api/search', async (req, res) => {
    const q = (req.query.q || '').trim();
    const sourceKeys = (req.query.sources || '').split(',').filter(Boolean);
    const category = normalizeCategory(req.query.category || '');
    const allowAnimeSources = shouldUseAnimeSources(category);

    if (!q) return res.json({ results: [] });

    const allResults = [];
    const promises = [];

    // Built-in sources (use custom URL if provided, otherwise use built-in search)
    for (const key of sourceKeys) {
      const customUrl = req.query[`url_${key}`];
      // Detect built-in source by URL pattern or key match
      const builtInKey = matchBuiltInSource(key, customUrl);
      if (builtInKey && SEARCH_FUNCTIONS[builtInKey] && allowAnimeSources) {
        promises.push(
          SEARCH_FUNCTIONS[builtInKey](q).then(r => { allResults.push(...r); }).catch(e => console.error(`[${builtInKey}]`, e.message))
        );
      } else if (!builtInKey && customUrl && customUrl.includes('{query}')) {
        // Custom URL override → use generic search
        promises.push(
          genericSearch(customUrl, q).then(r => {
            allResults.push(...r.map(item => ({ ...item, source: SOURCE_NAMES[key] || key })));
          }).catch(e => console.error(`[${key}:custom]`, e.message))
        );
      }
    }

    // Custom sources
    for (const cs of customSources) {
      if (sourceKeys.includes(cs.id)) {
        if (!allowAnimeSources && matchBuiltInSource(cs.id, cs.searchUrl)) continue;
        promises.push(
          genericSearch(cs.searchUrl, q).then(r => {
            allResults.push(...r.map(item => ({ ...item, source: cs.name })));
          }).catch(e => console.error(`[${cs.name}]`, e.message))
        );
      }
    }

    await Promise.allSettled(promises);

    // Deduplicate
    const seen = new Set();
    const deduped = allResults.filter(r => {
      const key = r.title.toLowerCase().replace(/[^a-z0-9一-鿿ぁ-ゟァ-ヿ]/g, '');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 10);

    res.json({ results: deduped });
  });

  // POST /api/fetch-url — parse a single URL
  app.post('/api/fetch-url', async (req, res) => {
    const { url } = req.body;
    if (!url) return res.status(400).json({ error: 'URL required' });

    try {
      const site = detectSite(url);
      let data;

      if (site === 'bgm') {
        const m = url.match(/subject\/(\d+)/);
        if (m) data = await PARSE_FUNCTIONS['bgm'](parseInt(m[1]));
      } else if (site === 'mal') {
        const m = url.match(/anime\/(\d+)/);
        if (m) data = await PARSE_FUNCTIONS['mal'](parseInt(m[1]));
      } else {
        data = await parseGeneric(url);
      }

      res.json({ data: data || null });
    } catch (e) {
      console.error('Fetch URL error:', e.message);
      res.status(500).json({ error: e.message });
    }
  });

  // POST /api/fetch-urls — batch fetch
  app.post('/api/fetch-urls', async (req, res) => {
    const { urls } = req.body;
    if (!urls || !Array.isArray(urls)) return res.status(400).json({ error: 'URLs array required' });

    const results = [];
    for (const url of urls) {
      try {
        const site = detectSite(url);
        let data;
        if (site === 'bgm') {
          const m = url.match(/subject\/(\d+)/);
          if (m) data = await PARSE_FUNCTIONS['bgm'](parseInt(m[1]));
        } else if (site === 'mal') {
          const m = url.match(/anime\/(\d+)/);
          if (m) data = await PARSE_FUNCTIONS['mal'](parseInt(m[1]));
        } else {
          data = await parseGeneric(url);
        }
        if (data) { data._url = url; results.push(data); }
      } catch (e) { results.push({ _url: url, _error: e.message }); }
    }
    res.json({ results });
  });

  // ========== Custom Sources CRUD ==========

  app.get('/api/custom-sources', (_req, res) => {
    res.json(customSources);
  });

  app.post('/api/custom-sources', (req, res) => {
    const { name, searchUrl } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: '名称不能为空' });
    if (!searchUrl || !searchUrl.includes('{query}')) {
      return res.status(400).json({ error: '搜索链接必须包含 {query} 占位符' });
    }
    const source = {
      id: 'custom_' + Date.now(),
      name: name.trim(),
      searchUrl: searchUrl.trim(),
      createdAt: new Date().toISOString(),
    };
    customSources.push(source);
    saveCustomSources(customSources);
    res.json(source);
  });

  app.put('/api/custom-sources/:id', (req, res) => {
    const idx = customSources.findIndex(s => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: '来源不存在' });
    const { name, searchUrl } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: '名称不能为空' });
    if (!searchUrl || !searchUrl.includes('{query}')) {
      return res.status(400).json({ error: '搜索链接必须包含 {query} 占位符' });
    }
    customSources[idx] = {
      ...customSources[idx],
      name: name.trim(),
      searchUrl: searchUrl.trim(),
      updatedAt: new Date().toISOString(),
    };
    saveCustomSources(customSources);
    res.json(customSources[idx]);
  });

  app.delete('/api/custom-sources/:id', (req, res) => {
    const idx = customSources.findIndex(s => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: '来源不存在' });
    customSources.splice(idx, 1);
    saveCustomSources(customSources);
    res.json({ ok: true });
  });
  // ========== Test endpoint ==========
  app.post('/api/test-search', async (req, res) => {
    const { searchUrl, query } = req.body;
    if (!searchUrl || !query) return res.status(400).json({ error: '需要 searchUrl 和 query' });
    try {
      const results = await genericSearch(searchUrl, query);
      res.json({ results });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
};
