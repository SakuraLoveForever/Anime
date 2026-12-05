const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const DeepSeekModelCore = require('../js/deepseek-model-core.js');

function cloudSettings(row) {
  let saved;
  const client = {
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      getSession: async () => ({ data: { session: null } }),
    },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row }) }) }),
      upsert: async value => { saved = value; },
    }),
  };
  const context = vm.createContext({ window: { DeepSeekModelCore, supabase: { createClient: () => client } }, console: { log() {}, error() {} } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/supabase.js'), 'utf8'), context);
  const cloud = context.window.AnimeCloud;
  cloud.init({ url: 'https://fixture.invalid', anonKey: 'fixture' });
  return {
    async load() { await Promise.resolve(); cloud.loggedIn = true; cloud.uid = 'fixture-user'; return cloud.loadSettings(); },
    async save(settings) { await Promise.resolve(); cloud.loggedIn = true; cloud.uid = 'fixture-user'; await cloud.saveSettings(settings); return saved; },
  };
}

test('cloud DeepSeek settings normalize retired models on load and save', async () => {
  const fixture = cloudSettings({ api_provider: 'deepseek', api_model: 'deepseek-v4-pro' });
  assert.equal((await fixture.load()).apiModel, 'deepseek-flash');
  assert.equal((await fixture.save({ apiProvider: 'deepseek', apiModel: 'deepseek-chat' })).api_model, 'deepseek-flash');
});

test('cloud custom provider settings retain their own model on load and save', async () => {
  const fixture = cloudSettings({ api_provider: 'custom', api_model: 'custom-model' });
  assert.equal((await fixture.load()).apiModel, 'custom-model');
  assert.equal((await fixture.save({ apiProvider: 'custom', apiModel: 'custom-model' })).api_model, 'custom-model');
});
