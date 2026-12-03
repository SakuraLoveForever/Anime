const test = require('node:test');
const assert = require('node:assert/strict');
const { planGrid, createModalTransition } = require('../js/ui-motion.js');

const rect = (left, top) => ({ left, top, right: left + 200, bottom: top + 300 });

test('large libraries stagger only visible arrivals and never delay beyond 180 ms', () => {
  const cards = Array.from({ length: 120 }, (_, i) => ({ id: String(i), rect: rect((i % 6) * 210, Math.floor(i / 6) * 310) }));
  const plans = planGrid(cards, new Map(), { width: 1440, height: 1000 });
  assert.equal(plans.length, 24);
  assert.equal(Math.max(...plans.map(p => p.delay)), 180);
});

test('retained cards move from their old location without fading or replaying entrances', () => {
  const plans = planGrid([{ id: 'a', rect: rect(220, 0) }, { id: 'b', rect: rect(0, 0) }], new Map([['a', rect(0, 0)], ['b', rect(0, 0)]]), { width: 1000, height: 700 });
  assert.deepEqual(plans, [{ id: 'a', x: -220, y: 0, entering: false, delay: 0 }]);
});

test('reopening cancels an obsolete exit without hiding the new dialog', () => {
  const events = [];
  const callbacks = [];
  const transition = createModalTransition({
    show: () => events.push('show'),
    hide: () => events.push('hide'),
    closing: () => events.push('closing'),
    enter: () => () => events.push('cancel enter'),
    exit: done => { callbacks.push(done); return () => events.push('cancel exit'); },
  });
  transition.setOpen(true, false);
  transition.setOpen(false, false);
  transition.setOpen(true, false);
  callbacks[0]();
  assert.deepEqual(events, ['show', 'cancel enter', 'closing', 'cancel exit', 'show']);
  assert.equal(transition.isOpen(), true);
});

test('reduced motion cancels an active exit and hides the dialog', () => {
  const events = [];
  const transition = createModalTransition({
    show() {}, closing() {}, hide: () => events.push('hide'), enter: () => () => {},
    exit: () => () => events.push('cancel exit'),
  });
  transition.setOpen(true, false);
  transition.setOpen(false, false);
  transition.finish();
  assert.deepEqual(events, ['cancel exit', 'hide']);
  assert.equal(transition.isOpen(), false);
  transition.setOpen(true, true);
  assert.equal(transition.isOpen(), true);
});
