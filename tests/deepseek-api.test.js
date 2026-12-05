const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');

// Load the real route handlers without opening a port, reading credentials or contacting services.
function loadBackend(fetch) {
  const root = path.resolve(__dirname, '..');
  const requireProject = createRequire(path.join(root, 'server.js'));
  const routes = new Map();
  const app = { use() {}, get() {}, put() {}, delete() {}, post(url, ...handlers) { routes.set(url, handlers.at(-1)); }, listen() {} };
  const express = Object.assign(() => app, { json() {}, static() {} });
  const context = vm.createContext({
    require(name) {
      if (name === 'express') return express;
      if (name === 'cors') return () => undefined;
      if (name === 'fs') return { existsSync: () => false };
      if (name === './js/logger.js') return { debug() {}, info() {}, warn() {}, error() {} };
      return requireProject(name);
    },
    __dirname: root, process: { env: {} }, console, fetch, AbortSignal, URL, Buffer,
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'server.js'), 'utf8'), context);
  return {
    callAI: (...args) => context.callAI(...args),
    async route(url, body) {
      let status = 200;
      let payload;
      const res = { status(value) { status = value; return this; }, json(value) { payload = value; return this; } };
      await routes.get(url)({ body }, res);
      return { status, payload };
    },
  };
}

test('fill, classification and connection test send only Flash non-thinking requests', async () => {
  const requests = [];
  const backend = loadBackend(async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    const content = requests.length === 2 ? '[{"index":1,"category":"movie"}]' : '{"title":"测试","synopsis":"简介"}';
    return { ok: true, json: async () => ({ model: 'deepseek-flash', choices: [{ message: { content } }] }) };
  });
  assert.equal((await backend.callAI('测试', undefined, 'movie', 'fixture-key', 'deepseek-v4-pro')).synopsis, '简介');
  const classified = await backend.route('/api/reclassify', { titles: ['测试'], apiKey: 'fixture-key', model: 'deepseek-chat' });
  assert.equal(classified.status, 200);
  assert.equal(classified.payload.results[0].category, 'movie');
  const connected = await backend.route('/api/test-ai', { apiKey: 'fixture-key', model: 'deepseek-v4-flash-vision-exp' });
  assert.equal(connected.status, 200);
  assert.equal(connected.payload.ok, true);
  assert.equal(requests.length, 3);
  for (const { url, body } of requests) {
    assert.equal(url, 'https://api.deepseek.com/v1/chat/completions');
    assert.equal(body.model, 'deepseek-flash');
    assert.deepEqual(body.thinking, { type: 'disabled' });
  }
});

test('fill surfaces Flash API errors without retrying a retired model', async () => {
  let calls = 0;
  const backend = loadBackend(async () => {
    calls++;
    return { ok: false, status: 503, json: async () => ({ error: { message: 'fixture unavailable' } }) };
  });
  await assert.rejects(backend.callAI('测试', undefined, 'movie', 'fixture-key', 'deepseek-v4-pro'), /fixture unavailable/);
  assert.equal(calls, 1);
});

test('recommendation keeps its genre-based source and needs no DeepSeek request', async () => {
  const urls = [];
  const backend = loadBackend(async url => {
    urls.push(url);
    return { ok: true, json: async () => ({ data: [{ mal_id: 123, title: 'Candidate', score: 8, genres: [{ name: 'Fantasy' }] }] }) };
  });
  const result = await backend.route('/api/recommend', { animeList: [{ title: 'Owned', genres: ['Fantasy'], score: 9 }] });
  assert.equal(result.status, 200);
  assert.equal(result.payload.recommendations[0].title, 'Candidate');
  assert.equal(urls.length, 1);
  assert.match(urls[0], /^https:\/\/api\.jikan\.moe\//);
});

