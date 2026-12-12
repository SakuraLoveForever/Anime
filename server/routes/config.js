'use strict';

module.exports = function registerConfigRoutes(app, { storage }) {
  const { loadConfig, saveConfig } = storage;

  // GET /api/config — get public config
  app.get('/api/config', (_req, res) => {
    const cfg = loadConfig();
    const sb = cfg.supabase || {};
    res.json({
      supabaseUrl: sb.url || '',
      supabaseAnonKey: sb.anonKey || '',
    });
  });

  // POST /api/config — set config
  app.post('/api/config', (req, res) => {
    const { deepseekApiKey, supabase } = req.body;
    const cfg = loadConfig();
    if (deepseekApiKey && deepseekApiKey.trim()) {
      cfg.deepseekApiKey = deepseekApiKey.trim();
    }
    if (supabase) {
      cfg.supabase = cfg.supabase || {};
      if (supabase.url) cfg.supabase.url = supabase.url;
      if (supabase.anonKey) cfg.supabase.anonKey = supabase.anonKey;
      if (supabase.serviceRoleKey) cfg.supabase.serviceRoleKey = supabase.serviceRoleKey;
    }
    saveConfig(cfg);
    res.json({ ok: true });
  });
};
