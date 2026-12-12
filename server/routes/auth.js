'use strict';

const { normalizeDeepSeekModel } = require('../../js/deepseek-model-core.js');

module.exports = function registerAuthRoutes(app, { auth }) {
  const { getSupabaseAdmin, ensureUserSettings, authMiddleware } = auth;

  // ========== Auth Endpoints ==========

  // GET /api/auth/me — verify current session
  app.get('/api/auth/me', authMiddleware, (req, res) => {
    res.json({ username: req.user.username, email: req.user.email });
  });

  // POST /api/auth/logout — notify server (client handles actual Supabase signOut)
  app.post('/api/auth/logout', authMiddleware, (_req, res) => {
    res.json({ ok: true });
  });

  // GET /api/auth/api-key — get current user's API key (masked)
  app.get('/api/auth/api-key', authMiddleware, async (req, res) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: '数据库不可用' });

    await ensureUserSettings(supabase, req.user.id);
    const { data } = await supabase.from('user_settings').select('api_key,api_provider,api_url,api_model').eq('user_id', req.user.id).single();

    const key = (data && data.api_key) || '';
    const provider = (data && data.api_provider) || 'deepseek';
    res.json({
      apiKeySet: !!key,
      apiKeyMasked: key ? key.slice(0, 6) + '****' + key.slice(-4) : '',
      apiProvider: provider,
      apiUrl: (data && data.api_url) || 'https://api.deepseek.com',
      apiModel: provider === 'deepseek' ? normalizeDeepSeekModel(data && data.api_model) : ((data && data.api_model) || 'deepseek-flash'),
    });
  });

  // POST /api/auth/api-key — save user's own API key
  app.post('/api/auth/api-key', authMiddleware, async (req, res) => {
    const { apiKey, apiUrl, apiProvider, apiModel } = req.body;
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: '数据库不可用' });

    await ensureUserSettings(supabase, req.user.id);
    const updates = {};
    if (apiKey !== undefined) updates.api_key = (apiKey || '').trim();
    if (apiUrl !== undefined) updates.api_url = (apiUrl || '').trim();
    if (apiProvider !== undefined) updates.api_provider = apiProvider;
    if (apiModel !== undefined) {
      updates.api_model = apiProvider === 'deepseek'
        ? normalizeDeepSeekModel(apiModel)
        : String(apiModel || '').trim() || 'deepseek-flash';
    }
    updates.updated_at = new Date().toISOString();

    const { error } = await supabase.from('user_settings').update(updates).eq('user_id', req.user.id);
    if (error) return res.status(500).json({ error: '保存失败' });
    res.json({ ok: true });
  });
};
