const { normalizeDeepSeekModel, buildDeepSeekChatRequest } = require('../js/deepseek-model-core.js');
const { normalizeCategory, CATEGORY_LABELS } = require('./categories.js');

function createAI({ fetch, resolveApiKey }) {
  // ========== AI Enrich ==========
  async function callAI(query, userId, category, fallbackApiKey, requestedModel) {
    const apiKey = await resolveApiKey(userId) || fallbackApiKey;
    if (!apiKey) throw new Error('未配置 DeepSeek API Key');
    const model = normalizeDeepSeekModel(requestedModel);
    const categoryHint = normalizeCategory(category);
    const categoryLabel = categoryHint ? CATEGORY_LABELS[categoryHint] : '未指定';

    const prompt = `请识别这部影视/动画作品：「${query}」，返回严格JSON（不要markdown代码块）：
  {
    "title": "必须原样返回用户输入的名称：${query}",
    "titleEn": "英文/罗马字名称（日漫用罗马字，国产用拼音）",
    "titleJa": "日文原名（不是日漫则填空字符串）",
    "episodes": 集数/总篇数(电影通常填1，TV动画/电视剧填实际集数，不确定填0)，
    "category": "必须从以下8个分类中严格选择最合适的一个：",
    "synopsis": "中文剧情简介，必须是中文，200-400字，介绍故事背景和主要内容。禁止英文简介！",
    "score": 评分(1-10的数字，参考豆瓣/Bangumi/MAL综合评分，不确定填null)，
    "genres": ["中文标签1", "中文标签2", "中文标签3"],
    "year": 首播年份(如2023)
  }

  【8大分类 · 严格判定规则】
  1. chinese_anime（国漫/国产动画）→ 中国出品的动画，TV连载或网络播出。例：一人之下、狐妖小红娘、时光代理人、伍六七
  2. japanese_anime（日漫/TV番剧）→ 日本出品的TV/网络连载动画（含OVA/ONA）。例：鬼灭之刃、进击的巨人、葬送的芙莉莲
  3. theatrical_anime（剧场版动画）→ 日本出品的动画电影（在影院上映的独立作品或TV续篇剧场版）。例：你的名字。、千与千寻、鬼灭之刃 无限列车篇
  4. anime_movie（动画电影）→ 非日本的动画电影（中国/欧美/其他国家出品的动画电影）。例：哪吒之魔童降世、疯狂动物城、蜘蛛侠：纵横宇宙
  5. movie（真人电影）→ 真人出演的电影（非动画）。例：流浪地球、肖申克的救赎、你的婚礼
  6. tv_drama（电视剧）→ 真人出演的电视剧（电视台播出）。例：庆余年、甄嬛传、权力的游戏
  7. web_drama（网剧）→ 真人出演的网络剧（网络平台首发，不上电视台）。例：隐秘的角落、沉默的真相、开端
  8. documentary（纪录片）→ 纪录片（任何题材/形式）。例：地球脉动、舌尖上的中国

  【判定优先级】先看形式（动画 vs 真人）→ 再看产地（日本 vs 其他）→ 最后看播出渠道（TV vs 网播 vs 影院）

  【用户当前添加分类】${categoryHint || '未指定'}（${categoryLabel}）
  如果用户当前添加分类已指定，请优先按这个分类理解作品；例如分类为 movie 时，「黑客帝国」应按真人电影理解，不能改成《黑客帝国动画版》或其他衍生作品。

  注意：title必须严格等于用户输入「${query}」，不能改名、不能翻译、不能替换成别名或衍生作品名。synopsis和genres都必须是中文！禁止英文标签！category必须从给定的8个选项中选择！如果完全找不到则返回：{"title":"${query}","titleEn":"","titleJa":"","episodes":0,"category":"${categoryHint || 'japanese_anime'}","synopsis":"","score":null,"genres":[],"year":null}`;

    async function request(useModel) {
      const resp = await fetch('https://api.deepseek.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        body: JSON.stringify(buildDeepSeekChatRequest({
          model: useModel,
          messages: [
            { role: 'system', content: '你是一个专业的影视/动画信息助手。必须尊重用户选择的分类上下文；用户输入的标题是主键，不能替换成别名、翻译名或衍生作品名。所有文本内容（剧情简介、标签/类型）都必须使用中文。只返回JSON，不要额外解释。' },
            { role: 'user', content: prompt },
          ],
          temperature: 0.3,
          maxTokens: 2000,
        })),
        signal: AbortSignal.timeout(25000),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        const e = new Error(err.error?.message || `DeepSeek API ${resp.status}`);
        e.status = resp.status;
        throw e;
      }
      return await resp.json();
    }

    const json = await request(model);

    const content = json.choices?.[0]?.message?.content || '';
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('AI 返回格式异常');
    return JSON.parse(jsonMatch[0]);
  }

  function fuzzyMatchScore(a, b) {
    // Simple fuzzy matching: how many characters overlap
    const clean = s => (s || '').toLowerCase().replace(/[^a-z0-9一-鿿぀-ゟ゠-ヿ]/g, '');
    const ca = clean(a);
    const cb = clean(b);
    if (!ca || !cb) return 0;
    if (ca === cb) return 100;
    if (ca.includes(cb) || cb.includes(ca)) return 80;
    let overlap = 0;
    for (const ch of ca) { if (cb.includes(ch)) overlap++; }
    return Math.round((overlap / Math.max(ca.length, cb.length)) * 60);
  }

  return { callAI, fuzzyMatchScore };
}

module.exports = { createAI };
