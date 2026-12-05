(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AnimeCovers = api.mount(root);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function createAttempt(driver, initialProxy) {
    let settled = false, started = false, directFailed = initialProxy;
    let proxyStarted = initialProxy, proxyFailed = false;
    let directTimer = null, raceTimer = null, proxyTimer = null;
    function clearTimers() {
      [directTimer, raceTimer, proxyTimer].forEach(id => { if (id !== null) driver.clearTimer(id); });
      directTimer = raceTimer = proxyTimer = null;
    }
    function finish(result) {
      if (settled) return;
      settled = true;
      clearTimers();
      driver.cleanup(result);
      if (result === 'failure') driver.failure();
      else if (result !== 'cancel') driver.success(result === 'proxy');
    }
    function checkFailure() {
      if (directFailed && (!driver.canProxy || proxyFailed)) finish('failure');
    }
    function proxyError() {
      if (settled) return;
      proxyFailed = true;
      driver.cancelProxy();
      if (proxyTimer !== null) driver.clearTimer(proxyTimer);
      proxyTimer = null;
      checkFailure();
    }
    function launchProxy() {
      if (settled || proxyStarted || !driver.canProxy) return;
      proxyStarted = true;
      if (raceTimer !== null) driver.clearTimer(raceTimer);
      raceTimer = null;
      proxyTimer = driver.setTimer(proxyError, 10000);
      // The original image keeps loading while this independent request races it.
      driver.proxy();
    }
    return {
      start() {
        if (started || settled) return;
        started = true;
        if (initialProxy) proxyTimer = driver.setTimer(proxyError, 10000);
        else {
          if (!proxyStarted && driver.canProxy) raceTimer = driver.setTimer(launchProxy, 2500);
          if (!directFailed) directTimer = driver.setTimer(() => { directFailed = true; checkFailure(); }, 15000);
        }
      },
      error() {
        if (settled) return;
        if (initialProxy) { proxyError(); return; }
        directFailed = true;
        if (directTimer !== null) driver.clearTimer(directTimer);
        directTimer = null;
        launchProxy();
        checkFailure();
      },
      loaded() { if (initialProxy || !directFailed) finish(initialProxy ? 'proxy' : 'direct'); },
      proxyLoaded() { if (!proxyFailed) finish('proxy'); },
      proxyError,
      cancel() { finish('cancel'); },
    };
  }

  function mount(win) {
    const successfulProxies = new Set(), attached = new WeakSet(), pending = new Map();
    const isProxy = url => new URL(url, win.location.href).pathname === '/api/proxy-image';
    const proxyFor = (url, backend) => (backend || '') + '/api/proxy-image?url=' + encodeURIComponent(new URL(url, win.location.href).href);
    const observer = new win.IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.loading = 'eager';
        pending.get(entry.target)?.start();
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '200px' });

    function attach(grid, backend) {
      pending.forEach((attempt, img) => {
        if (img.isConnected) return;
        attempt.cancel(); observer.unobserve(img); pending.delete(img);
      });
      let priorityCount = 0;
      grid.querySelectorAll('.card-cover-img').forEach(img => {
        if (attached.has(img)) return;
        attached.add(img);
        const original = img.dataset.coverSrc;
        if (successfulProxies.has(original)) img.src = proxyFor(original, backend);
        const placeholder = img.parentElement.querySelector('.card-cover-gradient');
        let proxyImage = null;
        const onLoad = () => attempt.loaded();
        const onError = () => attempt.error();
        const cancelProxy = () => {
          if (!proxyImage) return;
          proxyImage.onload = proxyImage.onerror = null;
          proxyImage.removeAttribute('src');
          proxyImage = null;
        };
        const cleanup = result => {
          observer.unobserve(img); pending.delete(img);
          img.removeEventListener('load', onLoad);
          img.removeEventListener('error', onError);
          cancelProxy();
          if (result === 'cancel') img.removeAttribute('src');
        };
        const attempt = createAttempt({
          canProxy: /^https?:/.test(new URL(original, win.location.href).protocol) && !isProxy(original),
          setTimer: (fn, delay) => win.setTimeout(fn, delay),
          clearTimer: id => win.clearTimeout(id),
          cleanup,
          cancelProxy,
          proxy() {
            proxyImage = new win.Image();
            proxyImage.referrerPolicy = 'no-referrer';
            proxyImage.onload = () => attempt.proxyLoaded();
            proxyImage.onerror = () => attempt.proxyError();
            proxyImage.src = proxyFor(original, backend);
          },
          success(proxied) {
            if (proxied && !isProxy(original)) {
              successfulProxies.add(original);
              img.src = proxyFor(original, backend);
            }
            placeholder.style.display = 'none';
          },
          failure() {
            img.style.display = 'none';
            img.removeAttribute('src');
            placeholder.title = '封面暂时加载失败';
            placeholder.style.display = 'flex';
          },
        }, isProxy(img.src));
        pending.set(img, attempt);
        img.addEventListener('load', onLoad);
        img.addEventListener('error', onError);
        if (img.complete) {
          if (img.naturalWidth > 0) { attempt.loaded(); return; }
          // A cached failure may have fired before the newly inserted card was attached.
          if (img.currentSrc) { attempt.error(); return; }
        }
        const rect = img.getBoundingClientRect();
        if (rect.bottom > 0 && rect.top < win.innerHeight && rect.right > 0 && rect.left < win.innerWidth) {
          img.loading = 'eager';
          if (priorityCount++ < 4) img.fetchPriority = 'high';
          attempt.start();
        } else observer.observe(img);
      });
    }
    return { attach };
  }
  return { createAttempt, mount };
});
