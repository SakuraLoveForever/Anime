const test = require('node:test');
const assert = require('node:assert/strict');
const { createAttempt } = require('../js/cover-loader');

function fixture(proxy = false, canProxy = true) {
  const timers = new Map(), events = []; let id = 0;
  const attempt = createAttempt({
    canProxy, cleanup() {}, cancelProxy() {},
    setTimer(fn, ms) { timers.set(++id, { fn, ms }); return id; },
    clearTimer(id) { timers.delete(id); },
    proxy() { events.push('proxy'); }, failure() { events.push('failure'); },
    success(proxied) { events.push(proxied ? 'proxy success' : 'direct success'); },
  }, proxy);
  const tick = () => { const [key, { fn }] = timers.entries().next().value; timers.delete(key); fn(); };
  return { attempt, timers, events, tick };
}

test('stalled direct covers race one bounded proxy without discarding the original', () => {
  const f = fixture(); f.attempt.start();
  assert.deepEqual([...f.timers.values()].map(t => t.ms), [2500, 15000]);
  f.tick(); assert.deepEqual(f.events, ['proxy']);
  f.attempt.proxyError();
  assert.deepEqual(f.events, ['proxy'], 'a failed proxy alone is not a final failure');
  f.attempt.loaded();
  assert.deepEqual(f.events, ['proxy', 'direct success']); assert.equal(f.timers.size, 0);
});

test('successful direct covers cancel the fallback timer', () => {
  const f = fixture(); f.attempt.start(); f.attempt.loaded();
  assert.deepEqual(f.events, ['direct success']); assert.equal(f.timers.size, 0);
});

test('an error before visibility starts only one proxy timeout', () => {
  const f = fixture(); f.attempt.error(); f.attempt.start();
  assert.equal(f.timers.size, 1);
  f.attempt.proxyLoaded();
  assert.deepEqual(f.events, ['proxy', 'proxy success']); assert.equal(f.timers.size, 0);
});

test('both stalled sources reach one final placeholder within their deadlines', () => {
  const f = fixture(); f.attempt.start(); f.tick();
  f.tick(); f.tick();
  f.attempt.error(); f.attempt.loaded(); f.attempt.proxyLoaded();
  assert.deepEqual(f.events, ['proxy', 'failure']); assert.equal(f.timers.size, 0);
});

test('failed direct and proxy responses settle once without nesting', () => {
  const f = fixture(); f.attempt.error(); f.attempt.proxyError(); f.attempt.error();
  assert.deepEqual(f.events, ['proxy', 'failure']); assert.equal(f.timers.size, 0);
});

test('already proxied URLs and non-network images never nest another proxy', () => {
  for (const f of [fixture(true), fixture(false, false)]) {
    f.attempt.start(); f.attempt.error();
    assert.deepEqual(f.events, ['failure']); assert.equal(f.timers.size, 0);
  }
});

test('removed cards cancel pending fallback and late events', () => {
  const f = fixture(); f.attempt.start(); f.attempt.cancel(); f.attempt.error(); f.attempt.loaded(); f.attempt.proxyLoaded();
  assert.deepEqual(f.events, []); assert.equal(f.timers.size, 0);
});
