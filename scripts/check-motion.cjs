// Run with Playwright on NODE_PATH and BROWSER_EXE pointing to an installed Chromium browser.
// All data and HTTP endpoints are synthetic; no user profile or backend is used.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'logs', 'motion');
const fixture = Array.from({ length: 120 }, (_, i) => ({
  id: i + 1, title: ['葬送的芙莉莲', '紫罗兰永恒花园', '孤独摇滚！', '命运石之门', '间谍过家家', '夏目友人帐'][i % 6] + ' ' + (i + 1),
  category: 'japanese_anime', status: ['towatch', 'watching', 'watched'][i % 3], totalEpisodes: 12,
  watchedEpisodes: i % 3 === 2 ? Array.from({ length: 12 }, (_, j) => j + 1) : i % 3 === 1 ? [1, 2, 3] : [],
  genres: ['奇幻', '日常'], score: 8 + (i % 20) / 10, synopsis: '动效测试样本', cover: '',
}));

async function main() {
  await fs.mkdir(output, { recursive: true });
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/') || url.pathname === '/health') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(url.pathname === '/health' ? { status: 'ok' } : url.pathname === '/api/config' ? {} : []));
      return;
    }
    const file = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    if (file.includes('..') || !/^(index\.html|js\/[^/]+\.js|public\/[^/]+\.(?:css|webp)|vendor\/supabase\.js)$/.test(file)) { res.writeHead(404); res.end(); return; }
    try {
      res.setHeader('Content-Type', file.endsWith('.webp') ? 'image/webp' : file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'application/javascript' : 'text/html');
      res.end(await fs.readFile(path.join(root, file === 'vendor/supabase.js' ? 'node_modules/@supabase/supabase-js/dist/umd/supabase.js' : file)));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXE });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.route('https://**/*', route => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const modalOpacitySamples = [];
  async function checkOpaqueModal(mode, theme) {
    const samples = await page.evaluate(async mode => {
      if (mode === 'edit') openEditModal(1); else openAddModal();
      const overlay = document.querySelector('#modalOverlay');
      const panel = overlay.querySelector('.edit-modal-box');
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const context = canvas.getContext('2d');
      function sample(stage) {
        const background = getComputedStyle(panel).backgroundColor;
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = background;
        context.fillRect(0, 0, 1, 1);
        return { stage, overlayOpacity: getComputedStyle(overlay).opacity,
          panelOpacity: getComputedStyle(panel).opacity, panelBackground: background,
          panelAlpha: context.getImageData(0, 0, 1, 1).data[3],
          animations: overlay.getAnimations({ subtree: true }).map(animation => ({ currentTime: animation.currentTime, playState: animation.playState })) };
      }
      // Observe the real running animation; never pause or seek past its transparent frames.
      const samples = [sample('initial')];
      await new Promise(requestAnimationFrame);
      samples.push(sample('first-frame'));
      await new Promise(resolve => setTimeout(resolve, 100));
      samples.push(sample('100ms'));
      return samples;
    }, mode);
    modalOpacitySamples.push({ mode, theme, samples });
    await fs.writeFile(path.join(output, 'modal-opacity-probe.json'), JSON.stringify(modalOpacitySamples, null, 2));
    for (const sample of samples) {
      assert.equal(sample.overlayOpacity, '1', `${theme}/${mode}/${sample.stage}: overlay never fades the dialog through`);
      assert.equal(sample.panelOpacity, '1', `${theme}/${mode}/${sample.stage}: panel stays opaque`);
      assert.equal(sample.panelAlpha, 255, `${theme}/${mode}/${sample.stage}: panel has a solid background (${sample.panelBackground})`);
    }
    await page.evaluate(() => closeModal());
    await page.waitForFunction(() => document.querySelector('#modalOverlay').style.display === 'none');
  }
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => typeof AnimeMotion !== 'undefined' && document.querySelector('.empty-state'));
    await page.evaluate(data => { animeList = data; renderCards(); }, fixture);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const entrance = await page.evaluate(() => document.querySelector('#cardGrid').getAnimations({ subtree: true }).map(a => a.effect.getTiming()));
    assert(entrance.length > 0 && entrance.length < 120, 'only viewport cards animate');
    assert(Math.max(...entrance.map(a => a.delay)) <= 180, 'stagger is capped');
    await page.waitForTimeout(650);
    const titleTyping = {};
    for (const mode of ['add', 'edit']) {
      await page.evaluate(mode => mode === 'add' ? openAddModal() : openEditModal(1), mode);
      const before = await page.locator('#mTitle').inputValue();
      await page.keyboard.type('focus-probe');
      titleTyping[mode] = { before, after: await page.locator('#mTitle').inputValue() };
      await page.evaluate(() => closeModal());
      await page.waitForFunction(() => document.querySelector('#modalOverlay').style.display === 'none');
    }
    assert.equal(titleTyping.add.after, 'focus-probe', 'adding accepts immediate keyboard typing in the title field');
    assert.equal(titleTyping.edit.after, titleTyping.edit.before + 'focus-probe', 'editing accepts immediate keyboard typing in the title field');
    await checkOpaqueModal('add', 'anime');
    await checkOpaqueModal('edit', 'anime');
    await page.evaluate(() => { window.firstCard = document.querySelector('.anime-card'); renderCards(); });
    assert.equal(await page.evaluate(() => firstCard === document.querySelector('.anime-card')), true, 'unchanged card DOM is retained');
    assert.equal(await page.evaluate(() => document.querySelector('#cardGrid').getAnimations({ subtree: true }).filter(a => a.playState === 'running').length), 0, 'unchanged list never replays entrances');
    await page.locator('#card-1').focus();
    await page.evaluate(() => { sortBy = 'score'; renderCards(); });
    assert.equal(await page.evaluate(() => document.activeElement.id), 'card-1', 'sorting retains keyboard focus');
    await page.waitForTimeout(400);
    await page.evaluate(() => { setFilter('watching'); setFilter('watched'); setFilter('all'); });
    assert.equal(await page.locator('.anime-card').count(), 120);
    await page.evaluate(() => toggleMainSearch());
    await page.locator('#searchInput').fill('找不到的测试番剧');
    assert.equal(await page.locator('.anime-card').count(), 0);
    assert.match(await page.locator('.empty-state').innerText(), /没有找到/);
    await page.locator('#searchInput').fill('');
    await page.evaluate(() => toggleMainSearch());
    await page.waitForTimeout(650);
    await page.locator('.anime-card').first().focus();
    const openerId = await page.evaluate(() => document.activeElement.id);
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => AnimeMotion.isModalOpen(document.querySelector('#modalOverlay'))), true);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => !!document.activeElement.closest('#modalOverlay')), true, 'Tab stays in dialog');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id), openerId, 'Escape restores opener focus');
    await page.waitForFunction(() => document.querySelector('#modalOverlay').style.display === 'none');
    assert.equal(await page.locator('#modalOverlay').evaluate(el => el.style.display), 'none');
    await page.evaluate(() => {
      openSettingsModal();
      AnimeMotion.setModalOpen(document.querySelector('#logModalOverlay'), true);
    });
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => AnimeMotion.isModalOpen(document.querySelector('#logModalOverlay'))), false, 'Escape closes topmost nested dialog');
    assert.equal(await page.evaluate(() => AnimeMotion.isModalOpen(document.querySelector('#settingsModalOverlay'))), true, 'nested Escape leaves parent open');
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      openAddModal();
      window.pendingMotionRequest = modalRequestGuard.begin('titleSearch', 'stale');
      closeModal();
      openAddModal();
    });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => AnimeMotion.isModalOpen(document.querySelector('#modalOverlay')) && !document.querySelector('#modalOverlay').inert && !modalRequestGuard.isCurrent(pendingMotionRequest)), true, 'reopen cancels stale exit and request');
    await page.evaluate(() => {
      window.originalBackendSearch = backendSearch;
      backendSearch = () => new Promise(resolve => { window.resolveStaleSearch = resolve; });
      document.querySelector('#mTitle').value = '过期请求';
      onTitleInput();
    });
    await page.waitForFunction(() => typeof resolveStaleSearch === 'function');
    assert.match(await page.locator('#searchResults').innerText(), /搜索中/);
    await page.evaluate(() => {
      closeModal(); openAddModal();
      resolveStaleSearch([{ title: '过期请求结果' }]);
      backendSearch = originalBackendSearch;
    });
    await page.waitForTimeout(250);
    assert.equal(await page.locator('#searchResults').evaluate(el => el.classList.contains('show')), false, 'late request never populates reopened modal');
    await page.screenshot({ path: path.join(output, 'modal.png') });
    await page.evaluate(() => closeModal());
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(40);
    assert.equal(await page.locator('#modalOverlay').evaluate(el => el.style.display), 'none', 'reduced motion settles active exit');
    await page.evaluate(() => { openAddModal(); closeModal(); setFilter('watching'); });
    assert.equal(await page.locator('#modalOverlay').evaluate(el => el.style.display), 'none', 'reduced-motion closing is immediate');
    assert.equal(await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length), 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.route('**/api/semantic-search', async route => {
      await new Promise(resolve => setTimeout(resolve, 500));
      await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
    });
    await page.evaluate(() => { openSemanticSearchModal(); document.querySelector('#semanticQueryInput').value = '测试剧情'; window.failedSearch = doSemanticSearch(); });
    assert.equal(await page.locator('#btnSemanticSearch').isDisabled(), true);
    assert.match(await page.locator('#semanticSearchResults').innerText(), /正在搜索/);
    const disabledButton = await page.locator('#btnSemanticSearch').boundingBox();
    await page.mouse.move(disabledButton.x + 10, disabledButton.y + 10);
    await page.mouse.down();
    assert.equal(await page.locator('#btnSemanticSearch').evaluate(el => getComputedStyle(el).scale), '1', 'disabled button has no press motion');
    await page.mouse.up();
    await page.evaluate(() => failedSearch);
    assert.match(await page.locator('#semanticSearchResults').innerText(), /搜索失败/);
    assert.equal(await page.locator('#btnSemanticSearch').isEnabled(), true);
    await page.screenshot({ path: path.join(output, 'error-state.png') });
    await page.evaluate(() => closeSemanticSearchModal());
    await page.waitForFunction(() => document.querySelector('#semanticSearchOverlay').style.display === 'none');
    await page.evaluate(() => setFilter('all'));
    await page.waitForTimeout(650);
    const card = page.locator('.anime-card').first();
    const box = await card.boundingBox();
    await page.mouse.move(box.x + box.width * .8, box.y + box.height * .2);
    await page.waitForTimeout(100);
    assert.notEqual(await card.evaluate(el => el.style.getPropertyValue('--tilt-x')), '', 'fine pointer adds tilt');
    await page.mouse.move(10, 10);
    await page.waitForTimeout(50);
    assert.equal(await card.evaluate(el => el.style.getPropertyValue('--tilt-x')), '', 'tilt resets after leaving');
    await page.evaluate(() => toggleCompactMode());
    await page.waitForTimeout(400);
    await page.evaluate(() => { toggleSidebar(); });
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.main')).marginLeft === '56px');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.evaluate(() => renderCards());
    await page.evaluate(() => new Promise(requestAnimationFrame));
    assert.equal(await page.evaluate(() => document.querySelector('#cardGrid').getAnimations({ subtree: true }).filter(a => a.playState === 'running').length), 0, 'sidebar reflow refreshes cached positions');
    await page.evaluate(() => toggleSidebar());
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.main')).marginLeft === '240px');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(100);
    await page.evaluate(() => renderCards());
    await page.evaluate(() => new Promise(requestAnimationFrame));
    assert.equal(await page.evaluate(() => document.querySelector('#cardGrid').getAnimations({ subtree: true }).filter(a => a.playState === 'running').length), 0, 'scroll-adjusted cache does not create false movement');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(100);
    await page.waitForTimeout(400);
    assert.equal(await page.locator('#cardGrid').evaluate(el => el.classList.contains('compact')), true);
    await page.evaluate(() => toggleCompactMode());
    const themes = await page.evaluate(() => THEMES.map(t => t.id));
    for (const theme of themes) {
      await page.evaluate(id => applyTheme(id), theme);
      await page.waitForTimeout(400);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${theme} desktop overflow`);
      await page.screenshot({ path: path.join(output, `theme-${theme}.png`) });
      await checkOpaqueModal('add', theme);
    }
    await page.evaluate(() => applyTheme('anime'));
    await page.setViewportSize({ width: 769, height: 844 });
    await page.waitForTimeout(400);
    const breakpointScrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    assert(breakpointScrollWidth <= 769, 'desktop layout fits immediately above the mobile breakpoint');
    assert.equal(await page.locator('.anime-card').evaluateAll(cards => cards.some(card => card.getBoundingClientRect().right > innerWidth)), false, '769px cards stay within viewport');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    const mobileScrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    assert(mobileScrollWidth <= 390, 'mobile document fits its 390px viewport');
    const mobileTools = page.getByRole('button', { name: '片库工具', exact: true });
    assert.equal(await mobileTools.isVisible(), true, 'mobile tools retain an accessible name when the text is hidden');
    assert.equal(await mobileTools.getAttribute('id'), 'btnLibraryTools');
    await mobileTools.click();
    assert.equal(await page.locator('#libraryTools').evaluate(el => el.matches(':popover-open')), true, 'named mobile tools button opens the tools');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.anime-card').evaluateAll(cards => cards.some(card => card.getBoundingClientRect().right > innerWidth)), false, 'mobile cards stay within viewport');
    await page.screenshot({ path: path.join(output, 'mobile.png') });
    await page.evaluate(() => { openAddModal(); closeModal(); });
    await page.waitForTimeout(400);
    assert.deepEqual(errors, []);
    const reducedContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    await reducedContext.route('https://**/*', route => route.abort());
    const reducedPage = await reducedContext.newPage();
    await reducedPage.goto(page.url());
    await reducedPage.waitForFunction(() => document.querySelector('.empty-state'));
    await reducedPage.evaluate(data => { animeList = data; renderCards(); openAddModal(); closeModal(); }, fixture);
    await reducedPage.evaluate(() => new Promise(requestAnimationFrame));
    assert.equal(await reducedPage.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length), 0, 'initial reduced-motion preference avoids spatial animations');
    assert.equal(await reducedPage.locator('#modalOverlay').evaluate(el => el.style.display), 'none');
    await reducedContext.close();
    const report = { passed: true, cards: 120, entranceAnimations: entrance.length, maxDelay: Math.max(...entrance.map(a => a.delay)), themes, breakpointScrollWidth, mobileScrollWidth, modalOpacitySamples, errors };
    await fs.writeFile(path.join(output, 'browser-check.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally { await context.close(); await browser.close(); await new Promise(resolve => server.close(resolve)); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
