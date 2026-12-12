const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createApp } = require('../server/app.js');
const { createAI } = require('../server/ai.js');

// Exercise the real Express app and AI service with temporary storage and an offline provider.
async function loadBackend(t, fetch) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'anime-deepseek-test-'));
  const log = { LOG_FILE: path.join(dataDir, 'test.log'), debug() {}, info() {}, warn() {}, error() {} };
  const app = createApp({ dataDir, env: {}, fetch, log });
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    assert.equal(path.dirname(dataDir), os.tmpdir());
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const ai = createAI({ fetch, resolveApiKey: async () => '' });
  return {
    callAI: ai.callAI,
    async route(url, body) {
      const response = await globalThis.fetch('http://127.0.0.1:' + server.address().port + url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      return { status: response.status, payload: await response.json() };
    },
  };
}

test('fill, classification and connection test send only Flash non-thinking requests', async t => {
  const requests = [];
  const backend = await loadBackend(t, async (url, options) => {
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

test('fill surfaces Flash API errors without retrying a retired model', async t => {
  let calls = 0;
  const backend = await loadBackend(t, async () => {
    calls++;
    return { ok: false, status: 503, json: async () => ({ error: { message: 'fixture unavailable' } }) };
  });
  await assert.rejects(backend.callAI('测试', undefined, 'movie', 'fixture-key', 'deepseek-v4-pro'), /fixture unavailable/);
  assert.equal(calls, 1);
});

test('recommendation keeps its genre-based source and needs no DeepSeek request', async t => {
  const urls = [];
  const backend = await loadBackend(t, async url => {
    urls.push(url);
    return { ok: true, json: async () => ({ data: [{ mal_id: 123, title: 'Candidate', score: 8, genres: [{ name: 'Fantasy' }] }] }) };
  });
  const result = await backend.route('/api/recommend', { animeList: [{ title: 'Owned', genres: ['Fantasy'], score: 9 }] });
  assert.equal(result.status, 200);
  assert.equal(result.payload.recommendations[0].title, 'Candidate');
  assert.equal(urls.length, 1);
  assert.match(urls[0], /^https:\/\/api\.jikan\.moe\//);
});

