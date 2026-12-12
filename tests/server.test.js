const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createApp } = require('../server/app.js');

// Every fixture owns its files and outbound transport. No real config, account or provider is used.
async function fixture(t, options = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'anime-server-test-'));
  if (options.config) fs.writeFileSync(path.join(dataDir, 'config.json'), JSON.stringify(options.config));
  const LOG_FILE = path.join(dataDir, 'ai.log');
  const log = { LOG_FILE, debug() {}, info() {}, warn() {}, error() {} };
  const app = createApp({
    dataDir, env: options.env || {}, log, createClient: options.createClient,
    fetch: options.fetch || (async url => { throw new Error('Unexpected outbound request: ' + url); }),
  });
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    assert.equal(path.dirname(dataDir), os.tmpdir());
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  return {
    dataDir, LOG_FILE, app,
    raw: (url, init) => fetch(base + url, init),
    async request(url, { method = 'GET', body, headers = {} } = {}) {
      const response = await fetch(base + url, {
        method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const payload = (response.headers.get('content-type') || '').includes('application/json')
        ? await response.json() : await response.text();
      return { status: response.status, payload, headers: response.headers };
    },
  };
}

test('createApp is exported without listening; health, CORS and browser assets work', async t => {
  assert.equal(require('../server.js').createApp, createApp);
  const backend = await fixture(t);
  const health = await backend.request('/health');
  assert.equal(health.status, 200);
  assert.deepEqual(health.payload, { status: 'ok' });
  assert.equal(health.headers.get('access-control-allow-origin'), '*');
  const ping = await backend.request('/api/ping');
  assert.equal(ping.payload.ok, true);
  assert.equal(typeof ping.payload.uptime, 'number');
  const home = await backend.request('/');
  assert.equal(home.status, 200);
  assert.match(home.payload, /<html\b[^>]*lang="zh-CN"/);
  assert.equal((await backend.request('/index.html')).payload, home.payload);
  const resources = [...home.payload.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="((?:js|public|vendor)\/[^"?]+)"/g)].map(m => m[1]);
  assert(resources.includes('public/output.css'));
  for (const resource of new Set([...resources, 'vendor/supabase.js'])) {
    const result = await backend.raw('/' + resource);
    assert.equal(result.status, 200, resource + ' is served');
    assert.match(result.headers.get('content-type'), /(?:javascript|css)/, resource + ' has a usable MIME type');
    await result.arrayBuffer();
  }
});

test('static boundaries deny config, data, backend, logs, dependency trees and encoded logger aliases', async t => {
  const backend = await fixture(t);
  for (const url of [
    '/config.json', '/custom-sources.json', '/users.json', '/logs/ai.log', '/server.js', '/server/app.js',
    '/package.json', '/package-lock.json', '/.git/config', '/node_modules/express/index.js',
    '/node_modules/@supabase/supabase-js/dist/umd/supabase.js', '/vendor/other.js',
    '/js/logger.js', '/js/LOGGER.js', '/js/%6cogger.js', '/js/%4Cogger.js', '/js/%2e%2e%2fserver.js',
    '/js/', '/public/', '/src/input.css',
  ]) {
    const response = await backend.raw(url);
    assert.equal(response.status, 404, url + ' stays private');
    await response.arrayBuffer();
  }
  for (const url of ['/public/%2e%2e%2fconfig.json', '/public/..%5cconfig.json']) {
    const response = await backend.raw(url);
    assert(response.status === 403 || response.status === 404, url + ' cannot escape public');
    await response.arrayBuffer();
  }
});

test('public config preserves file fallback and environment priority without disclosing credentials', async t => {
  const config = {
    deepseekApiKey: 'file-private-ai',
    supabase: { url: 'https://file.fixture.invalid', anonKey: 'file-public-anon', serviceRoleKey: 'file-private-service' },
  };
  const fileBackend = await fixture(t, { config });
  assert.deepEqual((await fileBackend.request('/api/config')).payload, {
    supabaseUrl: config.supabase.url, supabaseAnonKey: 'file-public-anon',
  });
  const envBackend = await fixture(t, { config, env: {
    DEEPSEEK_API_KEY: 'env-private-ai', SUPABASE_URL: 'https://env.fixture.invalid',
    SUPABASE_ANON_KEY: 'env-public-anon', SUPABASE_SERVICE_ROLE_KEY: 'env-private-service',
  } });
  assert.deepEqual((await envBackend.request('/api/config')).payload, {
    supabaseUrl: 'https://env.fixture.invalid', supabaseAnonKey: 'env-public-anon',
  });
  assert.equal((await fileBackend.request('/api/config', { method: 'POST', body: {
    deepseekApiKey: ' saved-private-ai ', supabase: { url: 'https://saved.fixture.invalid', anonKey: 'saved-public-anon' },
  } })).status, 200);
  const saved = JSON.parse(fs.readFileSync(path.join(fileBackend.dataDir, 'config.json'), 'utf8'));
  assert.equal(saved.deepseekApiKey, 'saved-private-ai');
  assert.equal(saved.supabase.serviceRoleKey, 'file-private-service');
  assert.equal((await fileBackend.request('/api/config')).payload.supabaseUrl, 'https://saved.fixture.invalid');
  assert.equal((await envBackend.request('/api/config')).payload.supabaseUrl, 'https://env.fixture.invalid');
});

test('custom source CRUD keeps API validation and persists only in its own app storage', async t => {
  const backend = await fixture(t);
  const other = await fixture(t);
  assert.deepEqual((await backend.request('/api/custom-sources')).payload, []);
  const sources = (await backend.request('/api/sources')).payload;
  assert.equal(sources.builtIn.length, 3);
  assert(sources.builtIn.every(source => source.supportsSearch && source.supportsParse));
  assert.equal((await backend.request('/api/custom-sources', { method: 'POST', body: { name: '', searchUrl: 'bad' } })).status, 400);
  assert.equal((await backend.request('/api/custom-sources', { method: 'POST', body: { name: 'test', searchUrl: 'bad' } })).status, 400);
  const created = await backend.request('/api/custom-sources', { method: 'POST', body: {
    name: ' Fixture ', searchUrl: 'https://fixture.invalid/search?q={query}',
  } });
  assert.equal(created.status, 200);
  assert.equal(created.payload.name, 'Fixture');
  const id = created.payload.id;
  assert.match(id, /^custom_\d+$/);
  assert.equal((await backend.request('/api/sources')).payload.custom[0].key, id);
  assert.deepEqual((await other.request('/api/custom-sources')).payload, []);
  const updated = await backend.request('/api/custom-sources/' + id, { method: 'PUT', body: {
    name: 'Updated', searchUrl: 'https://fixture.invalid/new/{query}',
  } });
  assert.equal(updated.payload.name, 'Updated');
  assert.equal(JSON.parse(fs.readFileSync(path.join(backend.dataDir, 'custom-sources.json'), 'utf8'))[0].name, 'Updated');
  assert.equal((await backend.request('/api/custom-sources/missing', { method: 'PUT', body: {} })).status, 404);
  assert.equal((await backend.request('/api/custom-sources/' + id, { method: 'DELETE' })).payload.ok, true);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(backend.dataDir, 'custom-sources.json'), 'utf8')), []);
  assert.equal((await backend.request('/api/custom-sources/' + id, { method: 'DELETE' })).status, 404);
});

test('source routes search, deduplicate and parse built-in and generic fixtures offline', async t => {
  const calls = [];
  const backend = await fixture(t, { fetch: async url => {
    calls.push(url);
    if (url.includes('api.jikan.moe/v4/anime?')) return { json: async () => ({ data: [
      { mal_id: 7, title: 'Fixture', episodes: 12, images: { jpg: { large_image_url: 'https://images.invalid/7.jpg' } }, genres: [] },
      { mal_id: 8, title: 'Fixture', episodes: 12, genres: [] },
    ] }) };
    if (url.includes('api.jikan.moe/v4/anime/7/full')) return { json: async () => ({ data: {
      mal_id: 7, title: 'Fixture', episodes: 12, score: 8.5, type: 'TV', genres: [{ name: 'Fantasy' }], synopsis: 'Fixture story',
    } }) };
    if (url.includes('bgm.tv/subject/9')) return { ok: true, text: async () => '<h1 class="nameSingle"><a>番剧</a></h1><ul id="infobox"><li>话数: 24</li></ul><div id="subject_summary">简介</div>' };
    if (url.includes('/search?q=')) return { ok: true, text: async () => '<article><a href="/show"><img src="/cover.jpg"/><h3>Custom fixture</h3></a></article>' };
    return { ok: true, text: async () => '<html><head><meta property="og:title" content="Generic fixture"><meta property="og:description" content="Story"></head><body>共 16 集</body></html>' };
  } });
  assert.deepEqual((await backend.request('/api/search?q=')).payload, { results: [] });
  const found = await backend.request('/api/search?q=Fixture&sources=myanimelist.net');
  assert.equal(found.status, 200);
  assert.equal(found.payload.results.length, 1);
  assert.equal(found.payload.results[0].title, 'Fixture');
  const mal = await backend.request('/api/fetch-url', { method: 'POST', body: { url: 'https://myanimelist.net/anime/7' } });
  assert.equal(mal.payload.data.episodes, 12);
  assert.equal(mal.payload.data.animeType, 'tv');
  const bgm = await backend.request('/api/fetch-url', { method: 'POST', body: { url: 'https://bgm.tv/subject/9' } });
  assert.equal(bgm.payload.data.title, '番剧');
  assert.equal(bgm.payload.data.episodes, 24);
  const generic = await backend.request('/api/fetch-url', { method: 'POST', body: { url: 'https://fixture.invalid/show' } });
  assert.equal(generic.payload.data.title, 'Generic fixture');
  assert.equal(generic.payload.data.episodes, 16);
  const custom = await backend.request('/api/test-search', { method: 'POST', body: {
    searchUrl: 'https://fixture.invalid/search?q={query}', query: 'space show',
  } });
  assert.equal(custom.payload.results[0].title, 'Custom fixture');
  assert(calls.includes('https://fixture.invalid/search?q=space%20show'));
  const batch = await backend.request('/api/fetch-urls', { method: 'POST', body: { urls: ['https://fixture.invalid/show'] } });
  assert.equal(batch.payload.results[0]._url, 'https://fixture.invalid/show');
  assert.equal((await backend.request('/api/fetch-url', { method: 'POST', body: {} })).status, 400);
  assert.equal((await backend.request('/api/fetch-urls', { method: 'POST', body: { urls: 'bad' } })).status, 400);
  assert.equal((await backend.request('/api/test-search', { method: 'POST', body: {} })).status, 400);
});

test('AI enrichment keeps text, category and multi-source covers through the real route', async t => {
  const calls = [];
  const backend = await fixture(t, { fetch: async (url, options) => {
    calls.push({ url, options });
    if (url.includes('api.deepseek.com')) return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({
      titleEn: 'Fixture', episodes: 12, synopsis: 'Fixture story', genres: ['Fantasy'], score: 8,
    }) } }] }) };
    if (url.includes('graphql.anilist.co')) return { ok: true, json: async () => ({ data: { Page: { media: [{
      id: 7, title: { romaji: 'Fixture', english: 'Fixture' }, coverImage: { large: 'https://images.invalid/anilist.jpg' }, episodes: 12, format: 'TV',
    }] } } }) };
    if (url.includes('image.baidu.com')) return { ok: true, text: async () => JSON.stringify({ data: [{ thumbURL: 'https://images.invalid/web.jpg' }] }) };
    throw new Error('Unexpected fixture URL');
  } });
  const result = await backend.request('/api/ai-enrich', { method: 'POST', body: { query: 'Fixture', category: 'japanese_anime', apiKey: 'fixture-private-key' } });
  assert.equal(result.status, 200);
  assert.equal(result.payload.data.synopsis, 'Fixture story');
  assert.equal(result.payload.data.category, 'japanese_anime');
  assert.equal(result.payload.data.episodes, 12);
  assert.deepEqual(result.payload.data.covers.map(cover => cover.source), ['AniList', '网络图片']);
  const ai = calls.filter(call => call.url.includes('api.deepseek.com'));
  assert.equal(ai.length, 1);
  const body = JSON.parse(ai[0].options.body);
  assert.equal(body.model, 'deepseek-flash');
  assert.deepEqual(body.thinking, { type: 'disabled' });
  assert.equal((await backend.request('/api/ai-enrich', { method: 'POST', body: {} })).status, 400);
  assert.equal((await backend.request('/api/test-ai', { method: 'POST', body: {} })).status, 400);
  assert.equal((await backend.request('/api/reclassify', { method: 'POST', body: {} })).status, 400);
});

test('semantic search and recommendation keep ranking and empty-state contracts', async t => {
  const backend = await fixture(t, { fetch: async () => ({ ok: true, json: async () => ({ data: [
    { mal_id: 7, title: 'Space Fixture', synopsis: 'space adventure', score: 8, genres: [{ name: 'Fantasy' }], url: 'https://fixture.invalid/7' },
    { mal_id: 8, title: 'Other', synopsis: 'space adventure', score: 9, genres: [{ name: 'Fantasy' }], url: 'https://fixture.invalid/8' },
  ] }) }) });
  assert.deepEqual((await backend.request('/api/semantic-search', { method: 'POST', body: {} })).payload, { results: [] });
  const semantic = await backend.request('/api/semantic-search', { method: 'POST', body: { query: 'space' } });
  assert.equal(semantic.payload.results[0].title, 'Space Fixture');
  assert(semantic.payload.results[0].relevance > semantic.payload.results[1].relevance);
  assert.deepEqual((await backend.request('/api/recommend', { method: 'POST', body: { animeList: [] } })).payload, { recommendations: [] });
  const recommend = await backend.request('/api/recommend', { method: 'POST', body: { animeList: [{ title: 'Owned', score: 8, genres: ['Fantasy'] }], limit: 1 } });
  assert.deepEqual(recommend.payload.profile.topGenres, ['fantasy']);
  assert.equal(recommend.payload.recommendations.length, 1);
  assert.equal(recommend.payload.recommendations[0].title, 'Other');
});

test('authentication keeps required and optional auth behavior with an isolated Supabase client', async t => {
  let saved;
  const row = { user_id: 'fixture-user', api_key: 'fixture-personal-key', api_provider: 'deepseek', api_model: 'deepseek-chat' };
  const backend = await fixture(t, {
    config: { supabase: { url: 'https://fixture.invalid', serviceRoleKey: 'fixture-private-service' } },
    createClient(url, key, options) {
      assert.equal(url, 'https://fixture.invalid');
      assert.equal(key, 'fixture-private-service');
      assert.deepEqual(options.auth, { autoRefreshToken: false, persistSession: false });
      const builder = {
        select() { return this; }, eq() { return this; },
        maybeSingle: async () => ({ data: row }), single: async () => ({ data: row }),
        update(value) { saved = value; return this; },
      };
      return {
        auth: { getUser: async token => ({ data: { user: token === 'fixture-token' ? { id: row.user_id, email: 'fixture@example.invalid', user_metadata: { username: 'Fixture' } } : null } }) },
        from: () => builder,
      };
    },
  });
  assert.equal((await backend.request('/api/auth/me')).status, 401);
  assert.equal((await backend.request('/api/auth/me', { headers: { Authorization: 'Bearer invalid' } })).status, 401);
  const headers = { Authorization: 'Bearer fixture-token' };
  assert.deepEqual((await backend.request('/api/auth/me', { headers })).payload, { username: 'Fixture', email: 'fixture@example.invalid' });
  const settings = (await backend.request('/api/auth/api-key', { headers })).payload;
  assert.equal(settings.apiKeySet, true);
  assert.equal(settings.apiModel, 'deepseek-flash');
  assert.equal(settings.apiKeyMasked, 'fixtur****-key');
  assert.equal(JSON.stringify(settings).includes(row.api_key), false);
  assert.equal((await backend.request('/api/auth/api-key', { method: 'POST', headers, body: { apiKey: ' new-key ', apiProvider: 'deepseek', apiModel: 'deepseek-v4-pro' } })).payload.ok, true);
  assert.equal(saved.api_key, 'new-key');
  assert.equal(saved.api_model, 'deepseek-flash');
  assert.equal((await backend.request('/api/auth/logout', { method: 'POST', headers, body: {} })).payload.ok, true);
  const optional = await backend.request('/api/test-ai', { method: 'POST', headers: { Authorization: 'Bearer invalid' }, body: {} });
  assert.equal(optional.status, 400, 'invalid optional auth continues to route validation instead of returning 401');
  assert.match(optional.payload.error, /DeepSeek API Key/);
});

test('image proxy and log APIs use only fixture bytes and temporary logs', async t => {
  const backend = await fixture(t, { fetch: async () => ({
    ok: true, headers: new Headers({ 'content-type': 'image/png' }), arrayBuffer: async () => Uint8Array.from([137, 80, 78, 71]).buffer,
  }) });
  const image = await backend.raw('/api/proxy-image?url=https%3A%2F%2Ffixture.invalid%2Fcover.png');
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.equal(image.headers.get('cache-control'), 'public, max-age=86400');
  assert.deepEqual([...new Uint8Array(await image.arrayBuffer())], [137, 80, 78, 71]);
  assert.equal((await backend.request('/api/proxy-image')).status, 400);
  assert.deepEqual((await backend.request('/api/logs')).payload.logs, []);
  fs.writeFileSync(backend.LOG_FILE, '[t] [info] one\n[t] [warn] two\n[t] [info] three\n');
  const log = await backend.request('/api/logs?lines=1&level=info');
  assert.equal(log.payload.total, 2);
  assert.deepEqual(log.payload.logs, ['[t] [info] three']);
  assert.equal((await backend.request('/api/logs/clear', { method: 'POST', body: {} })).payload.ok, true);
  assert.equal(fs.readFileSync(backend.LOG_FILE, 'utf8'), '');
});
