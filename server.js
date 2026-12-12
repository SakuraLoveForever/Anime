const { createApp } = require('./server/app.js');

if (require.main === module) {
  const PORT = process.env.PORT || 3456;
  createApp().listen(PORT, () => {
    console.log(`Anime tracker backend running at http://localhost:${PORT}`);
    console.log(`Open http://localhost:${PORT} in your browser`);
  });
}

module.exports = { createApp };
