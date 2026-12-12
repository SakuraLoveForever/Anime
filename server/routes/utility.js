'use strict';

const fs = require('node:fs');

module.exports = function registerUtilityRoutes(app, { fetch, log }) {
  // GET /api/ping — health check
  app.get('/api/ping', (_req, res) => {
    res.json({ ok: true, uptime: process.uptime() });
  });
  // ========== Image Proxy ==========
  app.get('/api/proxy-image', async (req, res) => {
    const url = req.query.url;
    if (!url) return res.status(400).send('url required');
    try {
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const contentType = resp.headers.get('content-type') || 'image/jpeg';
      res.set('Content-Type', contentType);
      res.set('Cache-Control', 'public, max-age=86400');
      const buf = await resp.arrayBuffer();
      res.send(Buffer.from(buf));
    } catch(e) {
      res.status(500).send(e.message);
    }
  });

  // ========== Logs ==========
  const LOG_FILE = log.LOG_FILE;

  // GET /api/logs?lines=N&level=info — tail of the runtime log file
  app.get('/api/logs', (req, res) => {
    const level = (req.query.level || '').toLowerCase();
    const lines = Math.min(Math.max(parseInt(req.query.lines, 10) || 200, 1), 1000);
    try {
      if (!fs.existsSync(LOG_FILE)) return res.json({ logs: [], total: 0, file: LOG_FILE });
      let arr = fs.readFileSync(LOG_FILE, 'utf-8').split('\n').filter(Boolean);
      if (['debug', 'info', 'warn', 'error'].includes(level)) {
        arr = arr.filter(l => l.includes(`[${level}]`));
      }
      const total = arr.length;
      res.json({ logs: arr.slice(-lines), total, file: LOG_FILE });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // POST /api/logs/clear — truncate the runtime log file
  app.post('/api/logs/clear', (_req, res) => {
    try {
      fs.writeFileSync(LOG_FILE, '', 'utf-8');
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
  // Health check for Render
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
};
