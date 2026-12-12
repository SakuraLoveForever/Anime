// Requires Playwright on NODE_PATH; BROWSER_EXE may point to an installed Chromium browser.
// Synthetic local data/endpoints only. No credentials, cloud writes or paid API calls.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');

async function main() {
  const requests = [];
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/') || url.pathname === '/health') {
      let body = '';
      for await (const chunk of req) body += chunk;
      if (body) requests.push({ path: url.pathname, body: JSON.parse(body) });
      const data = url.pathname === '/health' ? { status: 'ok' }
        : url.pathname === '/api/test-ai' ? { ok: true, model: 'deepseek-flash' }
        : url.pathname === '/api/ai-enrich' ? { data: { title: '测试', synopsis: '简介' } }
        : url.pathname === '/api/reclassify' ? { results: [{ title: '测试', category: 'movie' }] }
        : url.pathname === '/api/recommend' ? { recommendations: [], profile: { topGenres: ['奇幻'] } } : {};
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
      return;
    }
    const file = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    if (!/^(index\.html|js\/[^/]+\.js|public\/[^/]+\.(?:css|webp)|vendor\/supabase\.js)$/.test(file)) { res.writeHead(404).end(); return; }
    try {
      res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.webp') ? 'image/webp' : file.endsWith('.css') ? 'text/css' : 'text/html');
      res.end(await fs.readFile(path.join(root, file === 'vendor/supabase.js' ? 'node_modules/@supabase/supabase-js/dist/umd/supabase.js' : file)));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXE });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.route('https://**/*', route => route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => typeof AnimeMotion !== 'undefined' && backendOnline);
    await page.evaluate(() => {
      setScopedItem('anime_api_provider', 'deepseek');
      setScopedItem('anime_api_model', 'deepseek-v4-pro');
      setScopedItem('anime_api_key', 'fixture-key');
      openSettingsModal();
    });
    assert.deepEqual(await page.locator('#settingsApiModel option').evaluateAll(options => options.map(o => o.value)), ['deepseek-flash']);
    assert.equal(await page.locator('#settingsApiModel').inputValue(), 'deepseek-flash');
    await page.evaluate(() => testAiApi());
    assert.match(await page.locator('#aiTestResult').innerText(), /连接成功/);
    await page.evaluate(() => saveSettings());
    assert.equal(await page.evaluate(() => getScopedItem('anime_api_model')), 'deepseek-flash');
    assert.equal(await page.evaluate(async () => (await aiEnrich('测试', 'movie')).data.synopsis), '简介');
    await page.evaluate(async () => {
      animeList = [{ id: 1, title: '测试', category: 'japanese_anime', status: 'towatch', genres: ['奇幻'], totalEpisodes: 12, watchedEpisodes: [] }];
      renderCards();
      await reclassifyAll();
    });
    assert.equal(await page.evaluate(() => animeList[0].category), 'movie');
    await page.evaluate(() => requestRecommendations());
    assert.match(await page.locator('#recommendProfile').innerText(), /奇幻/);
    for (const route of ['/api/test-ai', '/api/ai-enrich', '/api/reclassify']) {
      assert.equal(requests.find(r => r.path === route).body.model, 'deepseek-flash');
    }
    assert(requests.some(r => r.path === '/api/recommend'));
    await page.evaluate(() => {
      closeRecommendModal();
      openSettingsModal();
      document.getElementById('settingsApiProvider').value = 'custom';
      updateSettingsApiUrl();
      document.getElementById('settingsApiModelCustom').value = 'custom-model';
    });
    assert.equal(await page.locator('#settingsApiModelCustom').isVisible(), true);
    await page.evaluate(() => testAiApi());
    assert.equal(requests.filter(r => r.path === '/api/test-ai').at(-1).body.model, 'custom-model');
    await page.evaluate(() => saveSettings());
    assert.equal(await page.evaluate(() => getConfiguredApiModel()), 'custom-model');
    assert.deepEqual(errors, []);
    await fs.mkdir(path.join(root, 'logs', 'flash'), { recursive: true });
    await page.evaluate(() => { closeRecommendModal(); setScopedItem('anime_api_provider', 'deepseek'); openSettingsModal(); });
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(root, 'logs', 'flash', 'settings.png') });
    console.log('PASS: Flash-only settings, old setting normalization, fill/classify/test/recommend routes, custom setting preservation; no page errors.');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
