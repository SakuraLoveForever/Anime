(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AnimeMotion = api.mount(root);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function planGrid(cards, previous, viewport) {
    let arrivals = 0;
    return cards.flatMap(({ id, rect }) => {
      if (rect.bottom < 0 || rect.top > viewport.height || rect.right < 0 || rect.left > viewport.width) return [];
      const old = previous.get(id);
      if (!old) return [{ id, x: 0, y: 14, entering: true, delay: Math.min(arrivals++ * 24, 180) }];
      const x = old.left - rect.left, y = old.top - rect.top;
      return Math.abs(x) + Math.abs(y) > 1 ? [{ id, x, y, entering: false, delay: 0 }] : [];
    });
  }

  function createModalTransition(driver) {
    let open = false, cancel = null, revision = 0;
    function stop() { if (cancel) cancel(); cancel = null; }
    return {
      isOpen: () => open,
      setOpen(next, reduced) {
        if (next === open) return;
        const current = ++revision;
        stop();
        open = next;
        if (open) {
          driver.show();
          if (!reduced) cancel = driver.enter();
        } else {
          driver.closing();
          if (reduced) driver.hide();
          else cancel = driver.exit(() => { if (current === revision && !open) { driver.hide(); cancel = null; } });
        }
      },
      finish() {
        ++revision;
        stop();
        if (!open) driver.hide();
      },
    };
  }

  function mount(win) {
    const doc = win.document;
    const reduced = win.matchMedia('(prefers-reduced-motion: reduce)');
    const fine = win.matchMedia('(hover: hover) and (pointer: fine)');
    const active = new Set(), modals = new Map(), grids = new WeakMap(), cardTemplates = new WeakMap();
    const ease = 'cubic-bezier(.16,1,.3,1)';
    let tilted = null, tiltFrame = 0;
    let scrollX = win.scrollX, scrollY = win.scrollY;
    win.addEventListener('scroll', () => {
      scrollX = win.scrollX; scrollY = win.scrollY;
    }, { passive: true });

    function play(el, frames, options) {
      const animation = el.animate(frames, options);
      active.add(animation);
      animation.finished.then(() => active.delete(animation), () => active.delete(animation));
      return animation;
    }

    function resetTilt() {
      win.cancelAnimationFrame(tiltFrame);
      if (tilted) {
        tilted.style.removeProperty('--tilt-x');
        tilted.style.removeProperty('--tilt-y');
        tilted = null;
      }
    }

    function readGrid(grid) {
      return new Map([...grid.querySelectorAll('.anime-card')].map(card => [card.dataset.aid, card.getBoundingClientRect()]));
    }

    function gridState(grid) {
      let state = grids.get(grid);
      if (!state) {
        state = { rects: new Map(), x: scrollX, y: scrollY, frame: 0, animations: [], width: 0 };
        const observer = new win.ResizeObserver(entries => {
          const width = entries[0].contentRect.width;
          if (width === state.width) return;
          const initialized = state.width !== 0;
          state.width = width;
          // Sidebar and viewport width changes reflow the grid outside renderCards.
          if (initialized && !state.frame) {
            state.animations.forEach(animation => animation.cancel());
            state.animations = [];
            state.rects = readGrid(grid);
            state.x = win.scrollX; state.y = win.scrollY;
          }
        });
        observer.observe(grid);
        grids.set(grid, state);
      }
      return state;
    }

    function captureGrid(grid) {
      resetTilt();
      const state = gridState(grid);
      win.cancelAnimationFrame(state.frame);
      state.frame = 0;
      const dx = state.x - scrollX, dy = state.y - scrollY;
      const previous = new Map([...state.rects].map(([id, r]) => [id, { left: r.left + dx, top: r.top + dy, right: r.right + dx, bottom: r.bottom + dy }]));
      // Rapid actions start at the visible in-flight positions, not stale destinations.
      state.animations.forEach(animation => {
        if (animation.playState === 'running' && animation.effect.target.matches('.anime-card')) {
          const card = animation.effect.target;
          previous.set(card.dataset.aid, card.getBoundingClientRect());
        }
      });
      state.animations.forEach(animation => animation.cancel());
      state.animations = [];
      return previous;
    }

    function animateGrid(grid, previous) {
      const state = gridState(grid);
      state.frame = win.requestAnimationFrame(() => {
        state.frame = 0;
        const cards = [...grid.querySelectorAll('.anime-card')];
        const byId = new Map(cards.map(card => [card.dataset.aid, card]));
        state.rects = readGrid(grid);
        state.x = win.scrollX; state.y = win.scrollY;
        if (reduced.matches) return;
        const plans = planGrid([...state.rects].map(([id, rect]) => ({ id, rect })), previous, { width: win.innerWidth, height: win.innerHeight });
        state.animations = plans.map(plan => {
          const from = { transform: `translate(${plan.x}px, ${plan.y}px)${plan.entering ? ' scale(.985)' : ''}` };
          if (plan.entering) from.opacity = 0;
          return play(byId.get(plan.id), [from, { transform: 'none', opacity: 1 }], { duration: plan.entering ? 360 : 320, delay: plan.delay, easing: ease, fill: 'backwards' });
        });
        const empty = grid.querySelector('.empty-state');
        if (empty) state.animations.push(play(empty, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: ease }));
      });
    }

    function replaceGrid(grid, content, previous) {
      const focused = doc.activeElement;
      const focusedCard = focused.closest('.anime-card');
      const focusId = focusedCard && focusedCard.dataset.aid;
      const focusIndex = focusedCard ? [...focusedCard.querySelectorAll('button')].indexOf(focused) : -1;
      const existing = new Map([...grid.children].map(card => [card.dataset.aid, card]));
      const records = Array.isArray(content) ? content : [{ html: content }];
      const pending = [];
      const nodes = records.map((record, index) => {
        const old = existing.get(record.id == null ? undefined : String(record.id));
        // Compare original templates before parsing, never runtime image URLs or styles.
        if (old && cardTemplates.get(old) === record.html) return old;
        pending.push({ index, html: record.html });
        return null;
      });
      if (pending.length) {
        const template = doc.createElement('template');
        template.innerHTML = pending.map(record => record.html).join('');
        [...template.content.children].forEach((card, index) => {
          const record = pending[index];
          cardTemplates.set(card, record.html);
          nodes[record.index] = card;
        });
      }
      let cursor = grid.firstElementChild;
      nodes.forEach(node => {
        if (node === cursor) cursor = cursor.nextElementSibling;
        else if (cursor && node.dataset.aid === cursor.dataset.aid) {
          const next = cursor.nextElementSibling;
          grid.replaceChild(node, cursor);
          cursor = next;
        }
        else grid.insertBefore(node, cursor);
      });
      while (cursor) { const next = cursor.nextElementSibling; cursor.remove(); cursor = next; }
      if (focusId && !focused.isConnected) {
        const replacement = [...grid.children].find(card => card.dataset.aid === focusId);
        if (replacement) (replacement.querySelectorAll('button')[focusIndex] || replacement).focus({ preventScroll: true });
        else { grid.tabIndex = -1; grid.focus({ preventScroll: true }); }
      } else if (focusId && doc.activeElement !== focused) focused.focus({ preventScroll: true });
      animateGrid(grid, previous);
    }

    function isModalOpen(overlay) {
      const state = modals.get(overlay);
      return state ? state.transition.isOpen() : overlay.style.display !== 'none';
    }

    function topModal() {
      return [...doc.querySelectorAll('.modal-overlay')].filter(isModalOpen)
        .sort((a, b) => Number(win.getComputedStyle(a).zIndex) - Number(win.getComputedStyle(b).zIndex)).at(-1);
    }

    function setModalOpen(overlay, open) {
      let state = modals.get(overlay);
      if (!state) {
        const panel = overlay.querySelector('.edit-modal-box');
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
        panel.tabIndex = -1;
        state = { opener: null };
        state.transition = createModalTransition({
          show() {
            overlay.style.display = 'flex';
            overlay.inert = false;
            overlay.removeAttribute('aria-hidden');
            panel.setAttribute('aria-label', panel.querySelector('h2')?.textContent || '对话框');
          },
          closing() { overlay.inert = true; overlay.setAttribute('aria-hidden', 'true'); },
          hide() { overlay.style.display = 'none'; },
          enter() {
            const backdrop = win.getComputedStyle(overlay).backgroundColor;
            const a = play(overlay, [{ backgroundColor: 'transparent' }, { backgroundColor: backdrop }], { duration: 220, easing: ease });
            const b = play(panel, [{ transform: 'translateY(18px) scale(.975)' }, { transform: 'none' }], { duration: 360, easing: ease });
            return () => { a.cancel(); b.cancel(); };
          },
          exit(done) {
            const backdrop = win.getComputedStyle(overlay).backgroundColor;
            const a = play(overlay, [{ backgroundColor: backdrop }, { backgroundColor: 'transparent' }], { duration: 180, easing: 'ease-in', fill: 'forwards' });
            const b = play(panel, [{ transform: 'none' }, { transform: 'translateY(10px) scale(.985)' }], { duration: 180, easing: 'ease-in' });
            a.finished.then(() => { done(); a.cancel(); }, () => {});
            return () => { a.cancel(); b.cancel(); };
          },
        });
        modals.set(overlay, state);
      }
      if (open === state.transition.isOpen()) return;
      if (open) state.opener = doc.activeElement;
      else if (overlay.contains(doc.activeElement) || doc.activeElement === doc.body) {
        const opener = state.opener;
        if (opener?.isConnected && !opener.closest('[inert]')) opener.focus({ preventScroll: true });
        else doc.activeElement.blur();
      }
      state.transition.setOpen(open, reduced.matches);
      if (open) (overlay.querySelector('input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), button:not([disabled])') || overlay.firstElementChild).focus({ preventScroll: true });
    }

    doc.addEventListener('pointermove', event => {
      if (reduced.matches || !fine.matches || event.pointerType !== 'mouse') return;
      const card = event.target.closest('.anime-card');
      if (!card || card.closest('.compact') || card.getAttribute('aria-disabled') === 'true') { resetTilt(); return; }
      if (tilted !== card) resetTilt();
      tilted = card;
      win.cancelAnimationFrame(tiltFrame);
      tiltFrame = win.requestAnimationFrame(() => {
        const r = card.getBoundingClientRect();
        const x = Math.max(-1, Math.min(1, (event.clientX - r.left) / r.width * 2 - 1));
        const y = Math.max(-1, Math.min(1, (event.clientY - r.top) / r.height * 2 - 1));
        card.style.setProperty('--tilt-x', `${-y * 3}deg`);
        card.style.setProperty('--tilt-y', `${x * 3}deg`);
      });
    }, { passive: true });
    doc.addEventListener('pointerout', event => {
      if (tilted && !tilted.contains(event.relatedTarget)) resetTilt();
    }, { passive: true });
    doc.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const overlay = topModal();
      if (!overlay) return;
      const controls = [...overlay.querySelectorAll('button, input, select, textarea, a[href], [tabindex="0"]')].filter(el => !el.disabled && el.getClientRects().length && !el.closest('[inert]'));
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey ? doc.activeElement === first || !overlay.contains(doc.activeElement) : doc.activeElement === last || !overlay.contains(doc.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    });
    reduced.addEventListener('change', () => {
      if (!reduced.matches) return;
      resetTilt();
      modals.forEach(state => state.transition.finish());
      active.forEach(animation => animation.cancel());
      active.clear();
    });
    fine.addEventListener('change', resetTilt);
    return { captureGrid, animateGrid, replaceGrid, setModalOpen, isModalOpen, topModal };
  }

  return { planGrid, createModalTransition, mount };
});
