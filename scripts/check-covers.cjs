// Synthetic cover origins and data only. Uses the same installed Playwright as check-motion.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
const baseline = process.argv.includes('--baseline');
const requests = [];
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/image/')) {
    requests.push({ type: 'direct', url: req.url, at: Date.now() });
    if (/slow|rescue/.test(url.pathname)) { await new Promise(r => { const timer = setTimeout(r, url.pathname.includes('rescue') ? 3300 : 12000); req.on('close', () => { clearTimeout(timer); r(); }); }); }
    if (/bad|fallback/.test(url.pathname)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' }); res.end(png); return;
  }
  if (url.pathname === '/api/proxy-image') {
    requests.push({ type: 'proxy', url: url.searchParams.get('url'), at: Date.now() });
    await new Promise(r => setTimeout(r, 80));
    if (/bad|rescue/.test(url.searchParams.get('url'))) { res.writeHead(502); res.end(); return; }
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' }); res.end(png); return;
  }
  if (url.pathname.startsWith('/api/') || url.pathname === '/health') {
    res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(url.pathname === '/api/config' ? {} : [])); return;
  }
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!/^(index\.html|js\/[^/]+\.js|public\/[^/]+\.(?:css|webp)|vendor\/supabase\.js)$/.test(file)) { res.writeHead(404); res.end(); return; }
  try {
    res.setHeader('Content-Type', file.endsWith('.webp') ? 'image/webp' : file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'application/javascript' : 'text/html');
    const body = baseline && ['index.html', 'js/ui-motion.js'].includes(file)
      ? execFileSync('git', ['show', 'HEAD:' + file], { cwd: root, windowsHide: true })
      : await fs.readFile(path.join(root, file === 'vendor/supabase.js' ? 'node_modules/@supabase/supabase-js/dist/umd/supabase.js' : file));
    res.end(body);
  }
  catch { res.writeHead(404); res.end(); }
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  // Image CDN and application must be different origins, as in production; otherwise
  // deliberately stalled CDN requests consume the app's HTTP/1 connection slots too.
  const imageOrigin = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXE });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.route('https://**/*', r => r.abort());
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto(origin);
    await page.waitForFunction(() => typeof renderCards === 'function' && document.querySelector('.empty-state'));
    const data = ['slow', 'bad', 'fast', 'data', 'fallback'].map((kind, i) => ({ id: i + 1, title: kind, cover: kind === 'data' ? 'data:image/png;base64,' + png.toString('base64') : imageOrigin + '/image/' + kind + '.png', status: 'towatch', category: 'japanese_anime', totalEpisodes: 12, synopsis: 'fixture', covers: [{ url: imageOrigin + '/image/alternate.png', source: 'fixture' }] }));
    const start = Date.now();
    await page.evaluate(data => {
      window.coverStart = performance.now(); window.coverLoadTimes = [];
      document.querySelector('#cardGrid').addEventListener('load', event => {
        if (event.target.matches('.card-cover-img')) coverLoadTimes.push({ title: event.target.alt, ms: Math.round(performance.now() - coverStart) });
      }, true);
      animeList = data; renderCards();
    }, data);
    await page.waitForTimeout(3500);
    const state = await page.locator('.card-cover-img').evaluateAll(imgs => imgs.map(img => ({ loaded: img.complete && img.naturalWidth > 0, loading: img.loading, priority: img.fetchPriority, hidden: img.hidden || getComputedStyle(img).display === 'none', source: img.getAttribute('src'), placeholderVisible: getComputedStyle(img.parentElement.querySelector('.card-cover-gradient')).display !== 'none' })));
    await page.evaluate(() => { window.savedCover = document.querySelector('#card-5 img'); sortBy = 'title'; renderCards(); });
    await page.waitForTimeout(200);
    const retained = await page.evaluate(() => savedCover === document.querySelector('#card-5 img'));
    const evidence = { elapsed: Date.now() - start, state, retained, loadTimes: await page.evaluate(() => coverLoadTimes), requests: [...requests], errors };
    await fs.mkdir(path.join(root, 'logs/covers'), { recursive: true });
    await fs.writeFile(path.join(root, `logs/covers/${baseline ? 'baseline' : 'candidate'}.json`), JSON.stringify(evidence, null, 2));
    console.log(JSON.stringify({ elapsed: evidence.elapsed, loaded: state.map(s => s.loaded), hidden: state.map(s => s.hidden), retained, loadTimes: evidence.loadTimes, directRequests: requests.filter(r => r.type === 'direct').length, proxyRequests: requests.filter(r => r.type === 'proxy').length, nestedProxy: requests.some(r => r.type === 'proxy' && r.url.includes('/api/proxy-image')), errors }, null, 2));
    if (baseline) return;
    assert.equal(state[0].loaded, true, 'a stalled direct source switches to the responsive proxy within 3.5 seconds');
    assert.equal(state[1].hidden, true, 'failed direct and proxy requests show a final placeholder');
    assert.equal(state[1].placeholderVisible, true);
    assert.equal(requests.filter(r => r.type === 'proxy' && r.url.includes('bad')).length, 1, 'one proxy attempt, never recursive');
    assert.equal(requests.some(r => r.type === 'proxy' && r.url.includes('/api/proxy-image')), false);
    assert.equal(state[2].loaded, true); assert.equal(state[3].loaded, true);
    assert.equal(requests.filter(r => r.type === 'proxy' && r.url.includes('fast')).length, 0);
    assert.equal(state[0].loading, 'eager');
    assert.equal(state[0].priority, 'high');
    assert.equal(retained, true, 'sorting keeps a successful proxy image node');
    const before = requests.length;
    await page.evaluate(() => renderCards()); await page.waitForTimeout(100);
    assert.equal(requests.length, before, 'unchanged renders do not restart cover requests');
    const fallbackDirectCount = requests.filter(r => r.type === 'direct' && r.url.includes('fallback')).length;
    await page.evaluate(() => { setFilter('watched'); setFilter('all'); });
    await page.waitForFunction(() => document.querySelector('#card-5 img')?.naturalWidth > 0);
    assert.equal(requests.filter(r => r.type === 'direct' && r.url.includes('fallback')).length, fallbackDirectCount, 'returning from a filter reuses the successful proxy route');
    await page.evaluate(async () => { await selectCoverForAnime(1, 0); animeList[0].title = 'changed'; renderCards(); });
    await page.waitForFunction(() => document.querySelector('#card-1 img').naturalWidth > 0 && document.querySelector('#card-1 img').src.includes('alternate'));
    assert.equal(await page.locator('#card-1 .card-title').textContent(), 'changed', 'actual card changes are rendered');
    await page.screenshot({ path: path.join(root, 'logs/covers/candidate.png') });
    const rescueStart = Date.now();
    await page.evaluate(imageOrigin => {
      animeList = [{ id: 50, title: 'rescue', cover: imageOrigin + '/image/rescue.png', status: 'towatch', category: 'japanese_anime', synopsis: 'fixture' }]; renderCards();
    }, imageOrigin);
    await page.waitForTimeout(4000);
    const rescue = await page.locator('#card-50 img').evaluate(img => ({ loaded: img.complete && img.naturalWidth > 0, hidden: getComputedStyle(img).display === 'none', src: img.src }));
    await fs.writeFile(path.join(root, 'logs/covers/rescue.json'), JSON.stringify({ ...rescue, elapsed: Date.now() - rescueStart, requests: requests.filter(r => r.url.includes('rescue')) }, null, 2));
    assert.equal(rescue.loaded, true, 'a slow direct success survives a failed proxy race');
    assert.equal(rescue.hidden, false);
    assert(rescue.src.includes('/image/rescue.png'), 'the successful original source stays in use');
    await page.evaluate(origin => {
      closeDetailPopup();
      animeList = Array.from({ length: 80 }, (_, i) => ({ id: i + 100, title: 'offscreen ' + i, cover: origin + '/image/offscreen-slow.png?id=' + i, status: 'towatch', category: 'japanese_anime', synopsis: 'fixture' }));
      renderCards();
    }, imageOrigin);
    assert.equal(await page.locator('#card-179 img').getAttribute('loading'), 'lazy', 'far offscreen covers remain deferred');
    await page.waitForTimeout(2800);
    assert.equal(requests.some(r => r.type === 'proxy' && r.url.endsWith('id=79')), false, 'offscreen covers do not launch fallback traffic');
    await page.locator('#card-179').scrollIntoViewIfNeeded();
    try { await page.waitForFunction(() => document.querySelector('#card-179 img').naturalWidth > 0, null, { timeout: 5000 }); }
    catch (e) {
      console.log('Offscreen probe failure', JSON.stringify({ image: await page.locator('#card-179 img').evaluate(img => ({ src: img.src, loading: img.loading, complete: img.complete, rect: img.getBoundingClientRect().toJSON(), display: getComputedStyle(img).display })), requests: requests.filter(r => r.url.endsWith('id=79')) }));
      throw e;
    }
    assert.equal(requests.filter(r => r.type === 'proxy' && r.url.endsWith('id=79')).length, 1, 'scrolling starts the bounded fallback for the newly visible cover');
    assert.deepEqual(errors, []);
    console.log('Cover browser regressions PASS');
  } finally { await browser.close(); server.closeAllConnections(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
