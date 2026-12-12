// Real public-network acceptance only: no login, saved fixtures, routing mocks, or user records.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const ORIGIN = 'https://anime-tracker-0ptb.onrender.com';
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'logs', 'live-covers');
const files = [
  { file: 'index.html', route: '/' },
  { file: 'js/cover-loader.js', route: '/js/cover-loader.js' },
  { file: 'js/ui-motion.js', route: '/js/ui-motion.js' },
  { file: 'js/library-view.js', route: '/js/library-view.js' },
  { file: 'js/library-core.js', route: '/js/library-core.js' },
  { file: 'public/app.css', route: '/public/app.css' },
  { file: 'js/bootstrap.js', route: '/js/bootstrap.js' },
];
const hash = value => crypto.createHash('sha256').update(value.toString('utf8').replace(/\r\n/g, '\n')).digest('hex');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitForDeployment(expectedSha, report) {
  const expected = new Map(files.map(item => [item.route,
    hash(execFileSync('git', ['show', expectedSha + ':' + item.file], { cwd: root, windowsHide: true }))]));
  report.expectedAssets = files.map(item => ({ ...item, hash: expected.get(item.route) }));
  const deadline = Date.now() + 10 * 60 * 1000;
  while (Date.now() < deadline) {
    const attempt = { at: new Date().toISOString(), assets: [] };
    await Promise.all(files.map(async item => {
      try {
        const response = await fetch(ORIGIN + item.route + '?verify_deploy=' + expectedSha + '&at=' + Date.now(), {
          headers: { 'Cache-Control': 'no-cache' },
          signal: AbortSignal.timeout(Math.max(1, Math.min(20000, deadline - Date.now()))),
        });
        const actualHash = hash(Buffer.from(await response.arrayBuffer()));
        attempt.assets.push({ route: item.route, status: response.status, hash: actualHash,
          matches: response.status === 200 && new URL(response.url).origin === ORIGIN && actualHash === expected.get(item.route) });
      } catch (error) {
        attempt.assets.push({ route: item.route, matches: false, error: error.name });
      }
    }));
    report.deploymentPoll.push(attempt);
    console.log(JSON.stringify({ deploymentAttempt: report.deploymentPoll.length,
      matchingAssets: attempt.assets.filter(item => item.matches).length, expectedAssets: files.length }));
    if (attempt.assets.every(item => item.matches)) return expected;
    await delay(Math.max(0, Math.min(15000, deadline - Date.now())));
  }
  throw new Error('Deployment did not serve all expected commit assets within 10 minutes');
}

async function publicCovers(report) {
  const selected = [], used = new Set();
  for (const query of ['Kimetsu no Yaiba', 'Sousou no Frieren']) {
    const endpoint = new URL('/api/search', ORIGIN);
    endpoint.search = new URLSearchParams({ q: query, sources: 'bgm.tv,myanimelist.net,anilist.co', category: 'japanese_anime' });
    const start = Date.now();
    let response;
    try { response = await fetch(endpoint, { signal: AbortSignal.timeout(45000) }); }
    catch (error) { throw new Error('Public search request failed for ' + query + ': ' + error.name); }
    const search = { query, status: response.status, elapsedMs: Date.now() - start, selected: [] };
    report.searches.push(search);
    assert(response.ok, 'Public search HTTP failure for ' + query + ': ' + response.status);
    const body = await response.json();
    assert(Array.isArray(body.results), 'Public search did not return a results array for ' + query);
    for (const result of body.results) {
      if (typeof result.cover !== 'string' || !/^https?:\/\//.test(result.cover) || used.has(result.cover)) continue;
      const cover = { title: String(result.title || query), cover: result.cover, source: String(result.source || ''), query };
      selected.push(cover); search.selected.push(cover); used.add(result.cover);
      if (search.selected.length === 2) break;
    }
    assert(search.selected.length > 0, 'Public search returned no usable real covers for ' + query);
  }
  assert(selected.length >= 2 && selected.length <= 4, 'Expected two to four public cover samples');
  return selected;
}

async function verifyBrowser(expected, samples, report) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const assetReads = [], seenAssets = new Map(), requests = [], directUrls = new Set(samples.map(item => item.cover));
  let pageErrorCount = 0;
  page.on('pageerror', () => { pageErrorCount++; });
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.origin !== ORIGIN || !expected.has(url.pathname)) return;
    assetReads.push(response.body().then(body => {
      seenAssets.set(url.pathname, { route: url.pathname, status: response.status(), hash: hash(body) });
    }).catch(error => { seenAssets.set(url.pathname, { route: url.pathname, error: error.name }); }));
  });
  page.on('request', request => {
    const url = new URL(request.url());
    const target = url.origin === ORIGIN && url.pathname === '/api/proxy-image' ? url.searchParams.get('url') : null;
    if (target) {
      const nested = new URL(target, ORIGIN).pathname === '/api/proxy-image';
      requests.push({ kind: 'proxy', url: request.url(), target, nested, at: Date.now() });
    } else if (directUrls.has(request.url())) requests.push({ kind: 'direct', url: request.url(), at: Date.now() });
  });
  try {
    const response = await page.goto(ORIGIN + '/?verify_deploy=' + report.expectedSha, { waitUntil: 'domcontentloaded', timeout: 60000 });
    assert.equal(response.status(), 200, 'Live homepage must return HTTP 200');
    await page.waitForFunction(() => typeof AnimeCovers !== 'undefined' && typeof AnimeMotion !== 'undefined' && document.querySelector('.empty-state'), null, { timeout: 30000 });
    await Promise.all(assetReads);
    report.browserAssets = [...seenAssets.values()];
    for (const item of files) {
      const actual = seenAssets.get(item.route);
      assert(actual && actual.status === 200 && actual.hash === expected.get(item.route), 'Browser loaded a mismatching commit asset: ' + item.route);
    }
    assert.equal(await page.evaluate(() => !!window.AnimeCloud?.loggedIn || !!localUser), false, 'Browser must remain anonymous');
    const data = samples.map((sample, i) => ({ id: i + 900000, title: sample.title, cover: sample.cover,
      status: 'towatch', category: 'japanese_anime', totalEpisodes: 12, watchedEpisodes: [], score: i + 1,
      synopsis: 'Public live cover verification; memory only.' }));
    await page.evaluate(data => {
      window.__liveCoverStart = performance.now(); window.__liveCoverLoads = [];
      document.querySelector('#cardGrid').addEventListener('load', event => {
        if (event.target.matches('.card-cover-img')) __liveCoverLoads.push({ id: event.target.closest('.anime-card').dataset.aid,
          elapsedMs: Math.round(performance.now() - __liveCoverStart), src: event.target.currentSrc });
      }, true);
      animeList = data;
      sortBy = null;
      renderCards();
    }, data);
    await page.waitForFunction(() => [...document.querySelectorAll('.card-cover-img')].every(img =>
      (img.complete && img.naturalWidth > 0) || getComputedStyle(img).display === 'none'), null, { timeout: 25000 });
    report.images = await page.locator('.card-cover-img').evaluateAll(imgs => imgs.map(img => {
      const id = img.closest('.anime-card').dataset.aid;
      const loaded = window.__liveCoverLoads.find(item => item.id === id);
      return { id, title: img.alt, original: img.dataset.coverSrc, displayed: img.currentSrc || img.src,
        naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight, loaded: img.complete && img.naturalWidth > 0,
        proxied: new URL(img.currentSrc || img.src, location.href).pathname === '/api/proxy-image', elapsedMs: loaded?.elapsedMs ?? null };
    }));
    await page.screenshot({ path: path.join(output, 'live-covers.png'), fullPage: true });
    assert(report.images.every(item => item.loaded), 'One or more real public cover samples did not load; see artifact JSON and screenshot');
    const originalOrder = await page.locator('.anime-card').evaluateAll(cards => cards.map(card => card.dataset.aid));
    await page.evaluate(() => {
      window.__liveCoverNodes = new Map([...document.querySelectorAll('.anime-card')].map(card => [card.dataset.aid, card.querySelector('.card-cover-img')]));
      sortBy = 'score'; sortOrder = 'desc'; renderCards();
    });
    await page.waitForTimeout(500);
    report.sort = await page.evaluate(() => ({
      order: [...document.querySelectorAll('.anime-card')].map(card => card.dataset.aid),
      retained: [...document.querySelectorAll('.anime-card')].every(card => __liveCoverNodes.get(card.dataset.aid) === card.querySelector('.card-cover-img')),
    }));
    assert.notDeepEqual(report.sort.order, originalOrder, 'Sorting must actually reorder the public sample cards');
    assert.equal(report.sort.retained, true, 'Sorting must retain loaded image nodes');
    assert.equal(requests.some(item => item.nested), false, 'Recursive proxy URL detected');
    report.pageErrorCount = pageErrorCount;
    assert.equal(pageErrorCount, 0, 'Browser emitted JavaScript errors');
    console.log(JSON.stringify({ expectedSha: report.expectedSha, images: report.images, sort: report.sort }));
  } finally {
    report.coverRequests = requests;
    if (!report.images.length) {
      await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }).catch(() => {});
    }
    await context.close(); await browser.close();
  }
}

async function main() {
  if (process.argv.includes('--help')) {
    console.log('Usage: node scripts/check-live-covers.cjs\nVerifies the fixed public Render origin against EXPECTED_SHA (default: checkout HEAD), then loads two to four public search covers in an anonymous Chromium browser.');
    return;
  }
  await fs.mkdir(output, { recursive: true });
  const expectedSha = process.env.EXPECTED_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  assert(/^[a-f0-9]{40}$/i.test(expectedSha), 'EXPECTED_SHA must be a full commit SHA');
  const report = { origin: ORIGIN, expectedSha, startedAt: new Date().toISOString(), deploymentPoll: [], searches: [], images: [], passed: false };
  try {
    const expected = await waitForDeployment(expectedSha, report);
    const samples = await publicCovers(report);
    await verifyBrowser(expected, samples, report);
    report.passed = true;
  } catch (error) {
    report.error = error.message;
    throw error;
  } finally {
    report.finishedAt = new Date().toISOString();
    await fs.writeFile(path.join(output, 'result.json'), JSON.stringify(report, null, 2));
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
