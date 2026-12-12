const express = require('express');
const cors = require('cors');
const path = require('node:path');
const { createStorage } = require('./storage.js');
const { createCatalog } = require('./catalog.js');
const { createAuth } = require('./auth.js');
const { createAI } = require('./ai.js');
const registerSources = require('./routes/sources.js');
const registerConfig = require('./routes/config.js');
const registerAI = require('./routes/ai.js');
const registerDiscovery = require('./routes/discovery.js');
const registerAuth = require('./routes/auth.js');
const registerUtility = require('./routes/utility.js');

// Constructing an app does not open a port. Tests can isolate disk, network and cloud clients.
function createApp(options = {}) {
  const rootDir = path.resolve(__dirname, '..');
  const storage = createStorage({ dataDir: options.dataDir || rootDir, env: options.env || process.env });
  const fetch = options.fetch || globalThis.fetch;
  const log = options.log || require('./logger.js');
  const catalog = createCatalog({ fetch, log });
  const auth = createAuth({ loadConfig: storage.loadConfig, createClient: options.createClient });
  const ai = createAI({ fetch, resolveApiKey: auth.resolveApiKey });
  const app = express();
  app.use(cors());
  app.use(express.json());

  // Publish browser assets only; config, sources, logs, server code and dependencies stay private.
  app.get(['/', '/index.html'], (_req, res) => res.sendFile(path.join(rootDir, 'index.html')));
  app.get('/vendor/supabase.js', (_req, res) => {
    res.sendFile(path.join(rootDir, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js'));
  });
  app.use('/public', express.static(path.join(rootDir, 'public'), { index: false, redirect: false }));
  app.use('/js', express.static(path.join(rootDir, 'js'), { index: false, redirect: false }));

  registerSources(app, { storage, catalog });
  registerConfig(app, { storage });
  registerAI(app, { ai, auth, catalog, fetch, log });
  registerDiscovery(app, { fetch });
  registerAuth(app, { auth });
  registerUtility(app, { fetch, log });
  return app;
}

module.exports = { createApp };
