(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DeepSeekModelCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DEFAULT_DEEPSEEK_MODEL = 'deepseek-flash';
  const MODEL_OPTIONS = [{
    id: DEFAULT_DEEPSEEK_MODEL,
    label: 'DeepSeek Flash（最新）',
    description: '统一使用最新 Flash；文字补全、重新分类与连接测试采用非思考模式。当前流程不上传图片。',
    supportsVision: true,
  }];

  function getDeepSeekModelOptions() {
    return MODEL_OPTIONS.map(function (model) { return Object.assign({}, model); });
  }

  function normalizeDeepSeekModel() {
    return DEFAULT_DEEPSEEK_MODEL;
  }

  function buildDeepSeekChatRequest(options) {
    options = options || {};
    var request = {
      model: normalizeDeepSeekModel(options.model),
      messages: options.messages || [],
      thinking: { type: 'disabled' },
    };
    if (options.temperature !== undefined && options.temperature !== null) request.temperature = options.temperature;
    if (options.maxTokens !== undefined && options.maxTokens !== null) request.max_tokens = options.maxTokens;
    return request;
  }

  return {
    DEFAULT_DEEPSEEK_MODEL,
    getDeepSeekModelOptions,
    normalizeDeepSeekModel,
    buildDeepSeekChatRequest,
  };
});
