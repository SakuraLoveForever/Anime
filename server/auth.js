const { createClient: createSupabaseClient } = require('@supabase/supabase-js');

function createAuth({ loadConfig, createClient = createSupabaseClient }) {
  // ========== Supabase Client ==========

  function getSupabaseAdmin() {
    const cfg = loadConfig();
    const sb = cfg.supabase || {};
    if (!sb.url || !sb.serviceRoleKey) {
      console.error('[supabase] Missing url or serviceRoleKey in config');
      return null;
    }
    return createClient(sb.url, sb.serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }

  // ========== User Data (Supabase DB) ==========

  // Ensure user_settings row exists for a user
  async function ensureUserSettings(supabase, userId) {
    if (!supabase || !userId) return;
    const { data } = await supabase.from('user_settings').select('user_id').eq('user_id', userId).maybeSingle();
    if (!data) {
      await supabase.from('user_settings').insert({
        user_id: userId,
        api_key: '',
        api_provider: 'deepseek',
        api_url: 'https://api.deepseek.com',
        api_model: 'deepseek-flash',
      });
    }
  }

  // Helper: resolve API key — user's key from Supabase first, then server default
  async function resolveApiKey(userId) {
    if (userId) {
      const supabase = getSupabaseAdmin();
      if (supabase) {
        try {
          const { data } = await supabase.from('user_settings').select('api_key').eq('user_id', userId).maybeSingle();
          if (data && data.api_key) return data.api_key;
        } catch(e) { console.error('resolveApiKey error:', e.message); }
      }
    }
    return '';
  }

  // ========== Auth Middleware ==========

  // Verify Supabase JWT and attach user
  async function authMiddleware(req, res, next) {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ error: '未登录' });

    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: '认证服务不可用' });

    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) return res.status(401).json({ error: '登录已过期，请重新登录' });

    req.user = { id: user.id, email: user.email, username: user.user_metadata?.username || user.email };
    next();
  }

  // Optional auth — attaches user if JWT valid, otherwise continues
  async function optionalAuth(req, res, next) {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (token) {
      const supabase = getSupabaseAdmin();
      if (supabase) {
        try {
          const { data: { user } } = await supabase.auth.getUser(token);
          if (user) req.user = { id: user.id, email: user.email, username: user.user_metadata?.username || user.email };
        } catch(e) {}
      }
    }
    next();
  }

  return { getSupabaseAdmin, ensureUserSettings, resolveApiKey, authMiddleware, optionalAuth };
}

module.exports = { createAuth };
