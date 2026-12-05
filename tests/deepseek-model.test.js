const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_DEEPSEEK_MODEL,
  getDeepSeekModelOptions,
  normalizeDeepSeekModel,
  buildDeepSeekChatRequest,
} = require('../js/deepseek-model-core.js');

test('exposes only the latest Flash alias with native vision capability', () => {
  assert.deepEqual(getDeepSeekModelOptions().map(model => model.id), ['deepseek-flash']);
  assert.equal(DEFAULT_DEEPSEEK_MODEL, 'deepseek-flash');
  assert.equal(getDeepSeekModelOptions()[0].supportsVision, true);
});

test('normalizes old, unknown and empty DeepSeek settings to latest Flash', () => {
  for (const model of ['deepseek-flash', 'deepseek-chat', 'deepseek-v4-flash', 'deepseek-v4-pro', 'deepseek-v4-flash-vision-exp', 'unknown-model', '', undefined]) {
    assert.equal(normalizeDeepSeekModel(model), 'deepseek-flash');
  }
});

test('builds a Flash non-thinking request for short text workflows', () => {
  assert.deepEqual(buildDeepSeekChatRequest({
    model: 'deepseek-v4-pro',
    messages: [{ role: 'user', content: 'hello' }],
    temperature: 0.3,
    maxTokens: 2000,
  }), {
    model: 'deepseek-flash',
    messages: [{ role: 'user', content: 'hello' }],
    thinking: { type: 'disabled' },
    temperature: 0.3,
    max_tokens: 2000,
  });
});
