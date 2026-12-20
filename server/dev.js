// Local-only: run the same Express app on :5000 (Vite proxies /api here).
import app from '../api/index.js';

const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`API on http://localhost:${port}`));
