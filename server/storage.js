const fs = require('node:fs');
const path = require('node:path');

function createStorage({ dataDir, env }) {
  const CUSTOM_SOURCES_FILE = path.join(dataDir, 'custom-sources.json');

  // ========== Custom Sources Storage ==========

  function loadCustomSources() {
    try {
      if (fs.existsSync(CUSTOM_SOURCES_FILE)) {
        return JSON.parse(fs.readFileSync(CUSTOM_SOURCES_FILE, 'utf-8'));
      }
    } catch(e) {}
    return [];
  }

  function saveCustomSources(sources) {
    fs.writeFileSync(CUSTOM_SOURCES_FILE, JSON.stringify(sources, null, 2), 'utf-8');
  }

  let customSources = loadCustomSources();
  // ========== Config Storage ==========
  // Priority: environment variables > config.json file > defaults
  const CONFIG_FILE = path.join(dataDir, 'config.json');

  function loadConfig() {
    let cfg = {};
    try {
      if (fs.existsSync(CONFIG_FILE)) cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
    } catch(e) {}

    // Merge environment variables (Render Dashboard, etc.)
    if (env.DEEPSEEK_API_KEY) cfg.deepseekApiKey = env.DEEPSEEK_API_KEY;

    if (env.SUPABASE_URL || env.SUPABASE_SERVICE_ROLE_KEY) {
      cfg.supabase = cfg.supabase || {};
      if (env.SUPABASE_URL) cfg.supabase.url = env.SUPABASE_URL;
      if (env.SUPABASE_ANON_KEY) cfg.supabase.anonKey = env.SUPABASE_ANON_KEY;
      if (env.SUPABASE_SERVICE_ROLE_KEY) cfg.supabase.serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
    }

    return cfg;
  }
  function saveConfig(cfg) {
    try { fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf-8'); } catch(e) {}
  }

  return { customSources, saveCustomSources, loadConfig, saveConfig };
}

module.exports = { createStorage };
