'use strict';

const { normalizeDeepSeekModel, buildDeepSeekChatRequest } = require('../../js/deepseek-model-core.js');
const { normalizeCategory, shouldUseAnimeSources } = require('../categories.js');

module.exports = function registerAiRoutes(app, { ai, auth, catalog, fetch, log }) {
  const { callAI, fuzzyMatchScore } = ai;
  const { resolveApiKey, optionalAuth } = auth;
  const { searchAniList, webCoverSearch } = catalog;

  app.post('/api/ai-enrich', optionalAuth, async (req, res) => {
    const q = (req.body.query || req.body.title || '').trim();
    const requestedCategory = normalizeCategory(req.body.category || '');
    const allowAnimeSources = shouldUseAnimeSources(requestedCategory);
    if (!q) return res.status(400).json({ error: '需要作品名称' });
    log.debug('ai-enrich request', { title: q, category: requestedCategory, allowAnimeSources, model: req.body.model });
    try {
      // Step 1: Get AI identification
      let aiData = { title: '', titleEn: '', titleJa: '', episodes: 0, category: null, synopsis: '', score: null, genres: [], year: null };
      try {
        aiData = await callAI(q, req.user?.id, requestedCategory, req.body.apiKey, req.body.model);
        log.debug('ai-enrich callAI ok', { titleEn: aiData.titleEn, titleJa: aiData.titleJa, episodes: aiData.episodes, score: aiData.score, synopsisLen: (aiData.synopsis || '').length, genres: (aiData.genres || []).length });
      } catch(e) {
        log.warn('AI 补全识别失败：「' + q + '」（' + e.message + '）');
      }

      // DeepSeek fills text fields; AniList provides covers and fills any text gaps
      // (safety net so a top title never comes back almost-empty).
      const mapCategory = (raw) => {
        const m = { tv: 'japanese_anime', movie: 'anime_movie', ova: 'japanese_anime', ona: 'japanese_anime', web: 'japanese_anime', special: 'japanese_anime', music: 'anime_movie', tv_short: 'japanese_anime' };
        return (raw ? m[raw.toLowerCase()] : null) || null;
      };
      const covers = [];
      const coverSeen = new Set();
      let anilistBest = null;
      if (allowAnimeSources) {
        // AniList is indexed by English/romaji/Japanese, not Chinese. DeepSeek supplies the
        // romanized/Japanese title (titleEn/titleJa); search those first, then the raw query.
        // Require a strong title match (>=60) so a loose hit (e.g. a knockoff like "Chaoren
        // TIGA" for Ultraman Tiga) is not used as the cover.
        const variants = [...new Set([aiData.titleEn, aiData.titleJa, q].filter(Boolean))];
        for (const title of variants.slice(0, 3)) {
          try {
            const results = await searchAniList(title);
            log.debug('ai-enrich anilist search', { variant: title, results: results.length });
            for (const r of results) {
              const score = Math.max(fuzzyMatchScore(r.title, title), fuzzyMatchScore(r.titleEn || '', title));
              if (score >= 60) {
                if (!anilistBest) anilistBest = r;
                if (r.cover && !coverSeen.has(r.cover)) {
                  coverSeen.add(r.cover);
                  covers.push({ url: r.cover, source: 'AniList', title: r.title || '' });
                }
              }
            }
          } catch(e) { log.warn('AniList 检索出错：「' + title + '」（' + e.message + '）'); }
        }
      }

      // If AniList gave fewer than a handful of covers (e.g. tokusatsu / live-action /
      // Chinese-only titles, or an anime with only one official cover), also pull several
      // covers from a web image search so the card gets a real multi-cover set. This is what
      // makes "获取多张封面" return multiple images for any title.
      if (covers.length < 3) {
        const web = await webCoverSearch(q);
        for (const u of web.slice(0, 10)) {
          if (u && !coverSeen.has(u)) {
            coverSeen.add(u);
            covers.push({ url: u, source: '网络图片', title: q });
          }
        }
      }

      const coverSummary = covers.reduce((a, c) => { a[c.source] = (a[c.source] || 0) + 1; return a; }, {});
      log.debug('ai-enrich covers', { total: covers.length, cover: covers[0] ? covers[0].url : '', bySource: coverSummary });
      log.info(covers.length > 0
        ? 'AI 补全成功：「' + q + '」获得 ' + covers.length + ' 张封面'
        : 'AI 补全完成：「' + q + '」未找到封面');

      res.json({
        data: {
          title: q,
          titleEn: aiData.titleEn || anilistBest?.titleEn || '',
          titleJa: aiData.titleJa || '',
          episodes: parseInt(aiData.episodes) || anilistBest?.episodes || 0,
          category: requestedCategory || aiData.category || mapCategory(anilistBest?.format) || null,
          synopsis: aiData.synopsis || anilistBest?.synopsis || '',
          score: aiData.score || anilistBest?.score || null,
          genres: (aiData.genres && aiData.genres.length > 0) ? aiData.genres : (anilistBest?.genres || []),
          sourceUrl: anilistBest?.url || aiData.sourceUrl || '',
          source: aiData.synopsis ? 'DeepSeek AI' : (anilistBest ? 'AniList' : 'DeepSeek AI'),
          cover: covers.length > 0 ? covers[0].url : '',
          covers: covers,
        },
      });
    } catch (e) {
      console.error('AI enrich error:', e.message);
      res.status(500).json({ error: e.message });
    }
  });
  // ========== Test AI API ==========
  app.post('/api/test-ai', optionalAuth, async (req, res) => {
    const apiKey = await resolveApiKey(req.user?.id) || req.body.apiKey;
    if (!apiKey) return res.status(400).json({ error: '请先在设置中配置你的 DeepSeek API Key' });
    const model = normalizeDeepSeekModel(req.body.model);
    try {
      const resp = await fetch('https://api.deepseek.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        body: JSON.stringify(buildDeepSeekChatRequest({
          model,
          messages: [{ role: 'user', content: 'Hi' }],
          maxTokens: 10,
        })),
        signal: AbortSignal.timeout(10000),
      });
      if (resp.ok) {
        const data = await resp.json();
        res.json({ ok: true, model: data.model || model, usage: data.usage });
      } else {
        const err = await resp.text();
        let msg = `HTTP ${resp.status}`;
        try { const j = JSON.parse(err); msg = j.error?.message || msg; } catch(_) {}
        res.status(502).json({ error: msg });
      }
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // ========== Reclassify ==========
  app.post('/api/reclassify', optionalAuth, async (req, res) => {
    const titles = (req.body.titles || []).map(t => (t || '').trim()).filter(Boolean);
    if (titles.length === 0) return res.status(400).json({ error: '需要至少一个番剧名称' });
    const apiKey = await resolveApiKey(req.user?.id) || req.body.apiKey;
    if (!apiKey) return res.status(400).json({ error: '请先在设置中配置你的 DeepSeek API Key' });
    const model = normalizeDeepSeekModel(req.body.model);

    const rules = `【8大分类 · 严格判定规则】
  1. chinese_anime（国漫/国产动画）→ 中国出品的动画，TV连载或网络播出。例：一人之下、狐妖小红娘、时光代理人、伍六七
  2. japanese_anime（日漫/TV番剧）→ 日本出品的TV/网络连载动画（含OVA/ONA）。例：鬼灭之刃、进击的巨人、葬送的芙莉莲
  3. theatrical_anime（剧场版动画）→ 日本出品的动画电影（在影院上映的独立作品或TV续篇剧场版）。例：你的名字。、千与千寻、鬼灭之刃 无限列车篇
  4. anime_movie（动画电影）→ 非日本的动画电影（中国/欧美/其他国家出品的动画电影）。例：哪吒之魔童降世、疯狂动物城、蜘蛛侠：纵横宇宙
  5. movie（真人电影）→ 真人出演的电影（非动画）。例：流浪地球、肖申克的救赎、你的婚礼
  6. tv_drama（电视剧）→ 真人出演的电视剧（电视台播出）。例：庆余年、甄嬛传、权力的游戏
  7. web_drama（网剧）→ 真人出演的网络剧（网络平台首发，不上电视台）。例：隐秘的角落、沉默的真相、开端
  8. documentary（纪录片）→ 纪录片（任何题材/形式）。例：地球脉动、舌尖上的中国
  【判定优先级】先看形式（动画 vs 真人）→ 再看产地（日本 vs 其他）→ 最后看播出渠道（TV vs 网播 vs 影院）`;

    const titleList = titles.map((t, i) => `${i + 1}. ${t}`).join('\n');

    try {
      const resp = await fetch('https://api.deepseek.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        body: JSON.stringify(buildDeepSeekChatRequest({
          model,
          messages: [
            { role: 'system', content: `你是一个专业的作品分类助手。根据以下分类规则对每部作品进行分类，只返回JSON。\n\n${rules}` },
            { role: 'user', content: `请为以下作品逐一分类，返回JSON数组（不要markdown）：\n${titleList}\n\n返回格式：[{"index": 1, "category": "japanese_anime"}, ...]\nindex对应序号，category必须是8个分类值之一。不确定时归类为japanese_anime。` },
          ],
          temperature: 0.1,
          maxTokens: 2000,
        })),
        signal: AbortSignal.timeout(30000),
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        return res.status(502).json({ error: err.error?.message || `API ${resp.status}` });
      }

      const json = await resp.json();
      const content = json.choices?.[0]?.message?.content || '';
      const match = content.match(/\[[\s\S]*\]/);
      if (!match) return res.status(500).json({ error: 'AI 返回格式异常' });

      const results = JSON.parse(match[0]);
      const mapped = results.map(r => {
        const idx = (typeof r.index === 'number' ? r.index : parseInt(r.index) || 0) - 1;
        return {
          title: titles[idx] || '',
          category: r.category || 'japanese_anime',
        };
      });

      res.json({ results: mapped });
    } catch (e) {
      console.error('Reclassify error:', e.message);
      res.status(500).json({ error: e.message });
    }
  });
};
