// Isolated browser acceptance. Synthetic APIs and fresh browser contexts only.
// NODE_PATH must resolve Playwright; BROWSER_EXE may select an installed browser.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'logs', 'library');
const fixture = [
  { id: 1, title: '葬送的芙莉莲', category: 'japanese_anime', status: 'watching', folderId: 10, totalEpisodes: 28, watchedEpisodes: [1, 2, 3], score: 9.4, synopsis: '测试用简介', genres: ['奇幻'], cover: '' },
  { id: 2, title: '孤独摇滚！', category: 'japanese_anime', status: 'watched', folderId: 10, totalEpisodes: 12, watchedEpisodes: Array.from({ length: 12 }, (_, i) => i + 1), score: 8.8, synopsis: '测试用简介', genres: ['音乐'], cover: '' },
  { id: 3, title: '风 "夏" & 星', category: 'movie', status: 'towatch', totalEpisodes: 1, watchedEpisodes: [], score: null, synopsis: '', genres: [], cover: '' },
];

async function main() {
  await fs.mkdir(output, { recursive: true });
  const sourceTests = [];
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/') || url.pathname === '/health') {
      res.setHeader('Content-Type', 'application/json');
      if (url.pathname === '/api/test-search') {
        let body = '';
        for await (const chunk of req) body += chunk;
        sourceTests.push(JSON.parse(body));
        res.end(JSON.stringify({ results: [{ title: 'Synthetic result' }] }));
        return;
      }
      const data = url.pathname === '/health' ? { status: 'ok' }
        : url.pathname === '/api/config' ? {} : [];
      res.end(JSON.stringify(data));
      return;
    }
    const file = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    if (!/^(index\.html|js\/[^/]+\.js|public\/[^/]+\.(?:css|webp)|vendor\/supabase\.js)$/.test(file) || file.includes('..')) {
      res.writeHead(404).end(); return;
    }
    try {
      res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.webp') ? 'image/webp' : 'text/html');
      res.end(await fs.readFile(path.join(root, file === 'vendor/supabase.js' ? 'node_modules/@supabase/supabase-js/dist/umd/supabase.js' : file)));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXE });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const errors = [];
  const report = { checks: [], browser: await browser.version() };
  async function isolatedPage(options = {}, seeded = true) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, ...options });
    await context.route('https://**/*', route => route.abort());
    await context.addInitScript(({ fixture, seeded }) => {
      localStorage.setItem('anime_cloud_mode', 'offline');
      if (seeded && !localStorage.getItem('offline_guest_anime_tracker_data')) {
        localStorage.setItem('offline_guest_anime_tracker_data', JSON.stringify(fixture));
        localStorage.setItem('offline_guest_anime_folders', JSON.stringify([{ id: 10, name: '我的收藏' }]));
        localStorage.setItem('offline_guest_anime_sources_v2', JSON.stringify([
          { id: 991, name: '数字来源', url: 'https://fixture.example/?q={query}', enabled: true },
          { id: 'custom"quoted', name: '带"引号来源', url: 'https://fixture.example/?search={query}', enabled: true },
        ]));
      }
    }, { fixture, seeded });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    await page.goto(origin);
    await page.waitForFunction(() => document.querySelector('#cardGrid').getAttribute('aria-busy') === 'false');
    return { context, page };
  }

  try {
    const { context, page } = await isolatedPage();
    assert.equal(await page.locator('.anime-card').count(), 3);
    assert.equal(await page.locator('#card-3 .card-title').getAttribute('title'), '风 "夏" & 星');
    assert.equal(await page.locator('#card-3').getAttribute('aria-label'), '编辑 风 "夏" & 星');
    assert.equal(await page.locator('#searchInput').isVisible(), true);
    await page.locator('#btnCloudMode').click();
    await page.locator('#cloudModeBackdrop').click({ position: { x: 1, y: 1 } });
    assert.equal(await page.evaluate(() => document.activeElement.id), 'btnCloudMode', 'mode backdrop dismissal returns focus to its trigger');
    await page.locator('#btnTheme').click();
    await page.locator('#themePopoverBackdrop').click({ position: { x: 1, y: 1 } });
    assert.equal(await page.evaluate(() => document.activeElement.id), 'btnTheme', 'theme backdrop dismissal returns focus to its trigger');
    await page.locator('#searchInput').click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'searchInput', 'a real search click keeps keyboard focus');
    await page.keyboard.type('芙莉莲');
    assert.equal(await page.locator('.anime-card').count(), 1);
    await page.keyboard.press('Control+a');
    await page.keyboard.type('没有这样的番剧');
    assert.match(await page.locator('.empty-state').innerText(), /没有找到/);
    await page.locator('#filterReset').click();
    assert.equal(await page.locator('.anime-card').count(), 3);
    const quotedTitle = '风 "夏" & 星';
    await page.locator('#searchInput').click();
    await page.keyboard.type(quotedTitle);
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => searchHistory[0]), quotedTitle);
    await page.locator('#filterReset').click();
    await page.locator('#searchInput').click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'searchInput');
    assert.equal(await page.locator('#searchHistoryDropdown').isVisible(), true, 'history stays open after an actual mouse click');
    await page.getByRole('button', { name: quotedTitle, exact: true }).click();
    assert.equal(await page.locator('#searchInput').inputValue(), quotedTitle);
    assert.equal(await page.locator('.anime-card').count(), 1);
    await page.locator('#filterReset').click();
    await page.keyboard.press('Control+k');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'searchInput');
    await page.evaluate(() => setCategoryFilter('movie'));
    assert.equal(await page.locator('.anime-card').count(), 1);
    assert.match(await page.locator('#libraryTitle').innerText(), /电影/);
    await page.locator('#filterReset').click();
    report.checks.push('search, empty/reset, category context and keyboard shortcut');

    await page.locator('#sidebar [onclick="openSourceManager()"]').click();
    await page.getByRole('button', { name: '禁用 MyAnimeList', exact: true }).click();
    assert.equal(await page.evaluate(() => sourceList.find(source => source.id === 'builtin_mal').enabled), false);
    assert.equal(await page.getByRole('button', { name: '启用 MyAnimeList', exact: true }).evaluate(button => document.activeElement === button), true, 'toggle rerender retains keyboard focus on its replacement');
    await page.getByRole('button', { name: '启用 MyAnimeList', exact: true }).click();
    assert.equal(await page.evaluate(() => sourceList.find(source => source.id === 'builtin_mal').enabled), true);
    assert.equal(await page.getByRole('button', { name: '禁用 MyAnimeList', exact: true }).evaluate(button => document.activeElement === button), true);
    for (const name of ['数字来源', '带"引号来源']) {
      await page.getByRole('button', { name: '禁用 ' + name, exact: true }).click();
      await page.getByRole('button', { name: '启用 ' + name, exact: true }).click();
    }
    assert.equal(await page.evaluate(() => typeof sourceList.find(source => source.id === 991).id), 'number');
    assert.equal(await page.evaluate(() => sourceList.find(source => source.id === 'custom"quoted').enabled), true);
    const sourceTest = page.getByRole('button', { name: '测试 MyAnimeList 连接', exact: true });
    await sourceTest.click();
    await page.waitForFunction(() => !document.querySelector('#sourceManagerList .source-test-btn').disabled);
    assert.deepEqual(sourceTests, [{ searchUrl: 'https://myanimelist.net/anime.php?q={query}', query: 'test' }], 'one real click issues exactly one test with the selected source URL');
    assert.deepEqual(errors, []);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('#sourceManagerOverlay').style.display === 'none');
    report.checks.push('real source toggles and single test request preserve string/numeric IDs without page errors');

    await page.locator('#btnSelectMode').click();
    await page.locator('#card-1').click();
    assert.match(await page.locator('#batchCount').innerText(), /1/);
    await page.evaluate(() => batchSetStatus('watched'));
    assert.equal(await page.evaluate(() => animeList.find(item => item.id === 1).watchedEpisodes.length), 28);
    assert.equal(await page.evaluate(() => selectionMode), false);
    await page.evaluate(() => openFolder(10));
    assert.equal(await page.locator('.anime-card').count(), 2);
    assert.match(await page.locator('#libraryTitle').innerText(), /我的收藏/);
    await page.locator('#filterReset').click();
    report.checks.push('batch progress and folder context');

    await page.locator('#card-2 .card-progress-button').click();
    const shortProgress = await page.locator('#detailPopup').evaluate(popup => {
      const box = popup.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, height: innerHeight, actions: [...popup.querySelectorAll('.episode-action-btn')].map(button => {
        const rect = button.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom };
      }) };
    });
    assert(shortProgress.top >= 0 && shortProgress.bottom <= shortProgress.height);
    assert(shortProgress.actions.every(action => action.top >= shortProgress.top && action.bottom <= shortProgress.bottom), 'all/reset actions are fully visible without scrolling for a 12-episode work');
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      animeList.find(item => item.id === 1).totalEpisodes = 360;
      openDetailPopup(1, document.querySelector('#card-1').getBoundingClientRect());
    });
    await page.locator('#detailPopup').evaluate(popup => Promise.all(popup.getAnimations().map(animation => animation.finished.catch(() => {}))));
    const longProgress = await page.locator('#detailPopup').evaluate(popup => {
      const box = popup.getBoundingClientRect();
      const scrollable = popup.scrollHeight > popup.clientHeight;
      popup.scrollTop = popup.scrollHeight;
      const action = popup.querySelector('[data-focus-key="reset"]').getBoundingClientRect();
      return { scrollable, withinViewport: box.top >= 0 && box.bottom <= innerHeight, actionVisible: action.top >= box.top && action.bottom <= box.bottom };
    });
    assert.deepEqual(longProgress, { scrollable: true, withinViewport: true, actionVisible: true }, 'long progress stays bounded and scrolls all the way to its actions');
    await page.evaluate(() => {
      const item = animeList.find(item => item.id === 1);
      item.totalEpisodes = 28;
      normalizeAnimeProgressStatus(item);
      closeDetailPopup();
      renderCards();
    });

    await page.locator('#card-1 .card-progress-button').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#detailPopup').getAttribute('role'), 'dialog');
    await page.getByRole('button', { name: '第 1 集', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: '第 1 集', exact: true }).getAttribute('aria-pressed'), 'false');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.focusKey), 'episode-1');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#detailPopup').isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.matches('.card-progress-button')), true);
    report.checks.push('keyboard progress controls, rerender focus and Escape return');

    await page.locator('#btnLibraryTools').click();
    assert.equal(await page.locator('#libraryTools').evaluate(el => el.matches(':popover-open')), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#libraryTools').evaluate(el => el.matches(':popover-open')), false);
    await page.locator('.library-heading [onclick="openAddModal()"]').click();
    await page.locator('#mTitle').click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'mTitle', 'a real editor input click keeps keyboard focus');
    await page.keyboard.type('本地新增测试');
    await page.locator('#btnSave').click();
    await page.waitForFunction(() => animeList.some(item => item.title === '本地新增测试'));
    await page.waitForFunction(() => document.querySelector('#modalOverlay').style.display === 'none');
    const addedId = await page.evaluate(() => animeList.find(item => item.title === '本地新增测试').id);
    await page.locator('#card-' + addedId).click();
    await page.locator('#mTitle').click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'mTitle');
    await page.keyboard.press('Control+a');
    await page.keyboard.type('编辑后重载测试');
    await page.locator('#btnSave').click();
    await page.waitForFunction(() => document.querySelector('#modalOverlay').style.display === 'none');
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#cardGrid').getAttribute('aria-busy') === 'false');
    assert.equal(await page.locator('.anime-card').count(), 4);
    assert.match(await page.locator('#card-' + addedId + ' .card-title').innerText(), /编辑后重载测试/);
    assert.equal(await page.evaluate(() => animeList.find(item => item.id === 1).watchedEpisodes.length), 27);
    report.checks.push('native tools popover, add/edit persistence and legacy storage keys');
    await page.screenshot({ path: path.join(output, 'desktop.png'), fullPage: true });
    await page.evaluate(() => openDetailPopup(3, document.querySelector('#card-3').getBoundingClientRect()));
    await page.evaluate(() => deleteAnime(3));
    assert.equal(await page.evaluate(() => document.querySelector('.app').inert), false);
    assert.equal(await page.locator('#detailPopup').isVisible(), false);
    report.checks.push('deleting an open progress item releases focus and scrolling locks');
    await context.close();

    // Mobile and first-use checks follow in a separate context, never a real profile.
    const mobile = await isolatedPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await mobile.page.locator('#card-1 .card-progress-button').tap();
    const progressHitTest = await mobile.page.locator('#detailPopup').evaluate(popup => {
      const popupBox = popup.getBoundingClientRect();
      const card = document.querySelector('#card-1');
      return { popupZ: Number(getComputedStyle(popup).zIndex), cardZ: Number(getComputedStyle(card).zIndex) || 0,
        withinViewport: popupBox.left >= 0 && popupBox.top >= 0 && popupBox.right <= innerWidth && popupBox.bottom <= innerHeight,
        hits: ['.detail-popup-title', '.episode-block'].map(selector => {
          const element = popup.querySelector(selector), box = element.getBoundingClientRect();
          return popup.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
        }) };
    });
    assert(progressHitTest.popupZ > progressHitTest.cardZ, 'progress dialog paints above the inert background card');
    assert.equal(progressHitTest.withinViewport, true);
    assert.deepEqual(progressHitTest.hits, [true, true], 'title and first episode hit the progress panel, not the cover');
    await mobile.page.setViewportSize({ width: 320, height: 700 });
    await mobile.page.evaluate(() => new Promise(requestAnimationFrame));
    assert.equal(await mobile.page.locator('#detailPopup').evaluate(popup => {
      const box = popup.getBoundingClientRect();
      return box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight;
    }), true, 'an already open progress panel repositions inside the resized viewport');
    await mobile.page.setViewportSize({ width: 390, height: 844 });
    await mobile.page.evaluate(() => new Promise(requestAnimationFrame));
    await mobile.page.getByRole('button', { name: '第 4 集', exact: true }).tap();
    assert.equal(await mobile.page.getByRole('button', { name: '第 4 集', exact: true }).getAttribute('aria-pressed'), 'true');
    await mobile.page.getByRole('button', { name: '关闭进度面板' }).tap();
    for (const width of [390, 380, 360, 320]) {
      await mobile.page.setViewportSize({ width, height: 844 });
      await mobile.page.waitForTimeout(350);
      assert.equal(await mobile.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `no horizontal document overflow at ${width}px`);
      const batchAdd = mobile.page.locator('.library-heading [onclick="openBatchAddModal()"]');
      assert.equal(await batchAdd.isVisible(), true, 'batch add is reachable at ' + width + 'px');
      await batchAdd.tap();
      assert.equal(await mobile.page.locator('#batchAddOverlay').isVisible(), true);
      await mobile.page.keyboard.press('Escape');
      await mobile.page.waitForFunction(() => document.querySelector('#batchAddOverlay').style.display === 'none');
      await mobile.page.locator('.hamburger').tap();
      assert.equal(await mobile.page.locator('#backendStatus').isVisible(), true);
      await mobile.page.locator('#btnCloudMode').tap();
      const bounds = await mobile.page.locator('#cloudModePopover').boundingBox();
      assert(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= width && bounds.y + bounds.height <= 844, 'mode popover stays inside the mobile viewport');
      assert.equal(await mobile.page.evaluate(() => !!document.activeElement.closest('#cloudModePopover')), true);
      await mobile.page.keyboard.press('Escape');
      assert.equal(await mobile.page.evaluate(() => document.activeElement.id), 'btnCloudMode');
      await mobile.page.keyboard.press('Escape');
    }
    for (const [action, overlayId] of [['openSourceManager()', 'sourceManagerOverlay'], ['openLogPanel()', 'logModalOverlay'], ['openFolderModal()', 'folderModalOverlay']]) {
      await mobile.page.locator('.hamburger').tap();
      const entry = mobile.page.locator('#sidebar [onclick="' + action + '"]');
      await entry.tap();
      assert.equal(await mobile.page.locator('#' + overlayId).isVisible(), true);
      await mobile.page.keyboard.press('Escape');
      await mobile.page.waitForFunction(id => document.getElementById(id).style.display === 'none', overlayId);
      assert.equal(await mobile.page.locator('#sidebar').evaluate(sidebar => sidebar.classList.contains('open')), true, 'first Escape closes the dialog, not its drawer');
      assert.equal(await entry.evaluate(element => document.activeElement === element), true, 'dialog returns focus to its drawer entry');
      await mobile.page.keyboard.press('Escape');
      assert.equal(await mobile.page.locator('#sidebar').evaluate(sidebar => sidebar.classList.contains('open')), false, 'second Escape closes the drawer');
    }
    await mobile.page.screenshot({ path: path.join(output, 'mobile.png'), fullPage: true });
    await mobile.context.close();
    report.checks.push('touch progress paint order, 390/380/360/320px batch add, mode menu and nested drawer dialogs');

    const empty = await isolatedPage({}, false);
    assert.equal(await empty.page.locator('.anime-card').count(), 0);
    assert.match(await empty.page.locator('.empty-state').innerText(), /添加/);
    assert.equal(await empty.page.locator('.empty-state button').isVisible(), true);
    await empty.page.screenshot({ path: path.join(output, 'empty.png') });
    await empty.context.close();
    report.checks.push('honest first-use empty state and primary action');
    assert.deepEqual(errors, []);
    await fs.writeFile(path.join(output, 'browser-check.json'), JSON.stringify({ ...report, passed: true, errors }, null, 2));
    console.log(JSON.stringify({ ...report, passed: true }));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
