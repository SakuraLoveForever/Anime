const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const core = require('../js/library-core.js');

test('status chips narrow the current search without discarding it', () => {
  const input = { value: 'Arcadia' };
  const navItems = [];
  const document = {
    addEventListener() {},
    getElementById(id) {
      if (id === 'searchInput') return input;
      if (id === 'searchWrap') return { addEventListener() {} };
      return { addEventListener() {}, classList: { add() {}, remove() {} } };
    },
    querySelectorAll: () => navItems,
    querySelector: () => null,
  };
  const context = vm.createContext({
    document,
    activeCategories: new Set(),
    currentFolderId: null,
    currentFilter: 'all',
    currentStatusFilter: null,
    getScopedItem() { return null; },
    sortBy: '',
    sortOrder: 'desc',
    detailPopupId: null,
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/library-view.js'), 'utf8'), context);
  const list = [
    { id: 'a', title: 'Arcadia', status: 'watching' },
    { id: 'b', title: 'Arcadia II', status: 'watched' },
    { id: 'c', title: 'Nereid', status: 'watching' },
  ];
  context.renderCards = () => {};
  const matches = () => core.selectLibrary(list, context.libraryOptions()).map(item => item.id);
  assert.deepEqual(matches(), ['a', 'b']);
  context.setStatusFilter('watching');
  assert.equal(input.value, 'Arcadia');
  assert.deepEqual(matches(), ['a']);
  context.clearStatusFilter();
  assert.deepEqual(matches(), ['a', 'b']);
});
