# Smooth Motion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Add polished, interruptible motion to existing cards and dialogs without changing application data behavior.

**Architecture:** Keep the existing page and theme system. Add a small native browser motion controller for keyed grid transitions, pointer hover and modal lifecycles; use CSS for shared feedback and reduced motion.

**Tech Stack:** Vanilla JavaScript, CSS, Web Animations API, existing Node test runner; existing installed Playwright for browser validation.

**Spec:** `design-system/anime/MOTION.md`

## Global Constraints
- Existing checkout baseline: `4cc8e7fdfd23327b192f64d8b9eb2e0e3a7dcc26`; clean before documentation. Existing `npm test`: 16/16 pass.
- User requested direct execution. No further design/plan approval gate.
- Do not modify backend, auth/sync, secrets, existing theme palettes, dependency files, or real user data. No commits or publishing requested.
- Reuse current checkout. No new dependencies; isolated test browser only.
- Independent implementer then fresh reviewer, maximum three review rounds.

## Review Focus
1. Rapid filter/sort and close/reopen sequences must leave the latest state usable.
2. Reduced-motion changes during active animations must not strand hidden elements.
3. Compact and touch layouts must not inherit inappropriate tilt or overflow.
4. Keyboard focus must survive rerenders and return after modal dismissal.
5. Large lists must have bounded delays and viewport-limited animation work.

## Task 1: Motion controller and integration
**Files:** Modify `index.html`; create `js/ui-motion.js`, `public/motion.css`, `tests/ui-motion.test.js` as needed; preserve existing module conventions.

**Interfaces:** A browser-global `AnimeMotion` exposes `captureGrid(grid)`, `animateGrid(grid, previous)` and `setModalOpen(overlay, open)`; argument and return details may be narrowed to existing DOM needs. Hooks remain presentation-only.

- [x] Write focused failing tests for capped stagger, unchanged cards, retained card movement, modal cancellation/reopen, reduced-motion final state, and cleanup. Use existing Node test runner, with lightweight test doubles only where appropriate.
- [x] Run the new tests and record the expected failures before implementation.
- [x] Implement native CSS/WAAPI transitions and minimal existing render/dialog hook changes. Add keyboard semantics for newly enhanced interactive cards; preserve existing data updates and modal request guards.
- [x] Run `npm test`, JS syntax checks and `git diff --check`; all must pass.

## Task 2: Browser validation
**Files:** Optional repeatable `scripts/check-motion.cjs`; keep screenshots and measurements in ignored `logs/motion/`.

- [x] Use installed Playwright at `C:/Users/10524/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright`; no install.
- [x] Exercise every acceptance case from the spec with isolated synthetic data and mocked external APIs. Include loading, empty/error, disabled, focus and hover states touched by the change.
- [x] Capture and inspect desktop, modal, light/dark themes and mobile screenshots. Measure the same 120-card filter/sort workload before/after; inspect post-settle animation count and delay bounds.
- [x] Report exact commands, results and omissions; hand complete working-tree candidate to a fresh read-only reviewer.


## Implementation evidence (candidate, independent review pending)
- Added `js/ui-motion.js`, `public/motion.css`, `tests/ui-motion.test.js`, and repeatable `scripts/check-motion.cjs`; integrated presentation hooks in `index.html`.
- Ruling: actual modal elements animate out with `inert` and logical visibility; synchronous request-guard cleanup stays in existing close functions. Existing visibility reads now use `isModalOpen`. No exit clones are used.
- Ruling: keyed card nodes are reused, previous geometry is cached and scroll-adjusted, in-flight reads are batched before cancellation, and final layout reads/animation setup run once per animation frame. Snapshot runs at render entry before stats text writes. A ResizeObserver refreshes geometry after sidebar/viewport width changes.
- TDD: initial `node --test tests/ui-motion.test.js` failed because the motion module did not exist; subsequent tests passed. A real nested Escape browser assertion failed before fixing topmost-dialog dismissal.
- Final `npm test`: 20/20 pass. `node --check js/ui-motion.js`, `node --check scripts/check-motion.cjs`, both inline script parses via `vm.Script`, and `git diff --check` pass.
- Final browser command: `$env:NODE_PATH='C:\Users\10524\AppData\Roaming\npm\node_modules\@playwright\cli\node_modules'; $env:BROWSER_EXE='C:\Program Files\Google\Chrome\Application\chrome.exe'; node scripts/check-motion.cjs`.
- Final browser run passes: 120 cards, 10 viewport entrance animations, maximum delay 180ms, unchanged DOM/focus, rapid filtering, search/empty state, keyboard card opening, Tab containment, nested Escape/focus restoration, close/reopen, an actual late title request, loading/error/disabled control states, initial/runtime reduced motion, hover reset, compact mode, sidebar reflow, scroll-adjusted cache, seven existing themes, and mobile cards. No page JavaScript errors.
- Screenshots saved under ignored `logs/motion/`; modal and Tesla-theme screenshots inspected by implementer. Root also owns baseline/after visual inspection and benchmarking.
- Failed checks retained in history: the initial browser harness attempted to fill the collapsed search field (fixed by opening it); a fixed 240ms exit wait was replaced with waiting for actual hidden state; mobile overflow failed and was investigated against baseline; one fixed 350ms sidebar wait raced the still-running layout transition (now waits for final margin plus a layout frame).
- Known baseline limitation: at a 390px viewport, auth/settings controls already make document scrollWidth 503px. Candidate is also 503px; cards remain within viewport. This motion-only scope does not redesign that topbar.
- Root's final 120-card/12-action observation (`logs/motion/candidate-latency-check.json`): render median 16ms versus baseline 11.4ms; frame p95 16.9ms versus 33.2ms; maximum active animations 13 versus 134; active after 450ms 0 versus 119. This is a motion-continuity improvement with some synchronous render overhead, not an overall speed claim or FPS guarantee.
- External AI/cloud/auth services, real user data, physical touchscreen behavior and other browser engines were not exercised. All browser data/endpoints were isolated fixtures. No dependencies, backend files, user data, commits, or deployment changed.


## Independent review r1 and targeted rework
- Reviewer r1 returned **FAIL**: the shared combined focus selector picked the first DOM-order match (Cancel), regressing add/edit modal title autofocus. Its real keyboard probe typed no title text. Evidence remains unchanged at `logs/motion/reviewer-r1/independent-results.json` and `independent.cjs`.
- Added browser regressions that open add and edit dialogs and call `page.keyboard.type('focus-probe')` without clicking/focusing the title. Before the fix, the run failed with add title `'' !== 'focus-probe'`; both dialog modes were exercised by the loop.
- Minimal correction: `openAddModal` and `openEditModal` now explicitly focus `mTitle` synchronously with `preventScroll: true` after the motion controller opens the dialog. No generic dialog lifecycle, data behavior, or other candidate code changed.
- Rework validation: `npm test` **20/20**, full `node scripts/check-motion.cjs` with the documented environment **passes**, including both actual typing assertions plus existing close restoration, nested Escape, rapid reopen, request, reduced-motion, sidebar/scroll and visual checks. `node --check` for motion JS and browser script, both inline script parses and `git diff --check` pass.
- Reworked candidate frozen for a fresh r2 reviewer; no independent approval is asserted here.
