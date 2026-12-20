// Express API — runs as a single Vercel serverless function (see vercel.json rewrite).
// No database, no auth. The image never comes here: Vercel caps request bodies at
// ~4.5 MB, so a 10 MB upload would fail. The browser does all crop/compress work.
import express from 'express';

const app = express();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

export default app;
