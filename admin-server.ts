import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAdminRouter } from './admin-routes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_PORT = Number(process.env.ADMIN_PORT) || 4000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startAdminServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '64kb' }));

  // Mount Admin API routes exclusively on this dedicated port
  app.use('/api/admin', createAdminRouter());

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Admin API route not found.' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'mpa',
    });
    app.use((req, _res, next) => {
      if (req.url === '/' || req.url === '/index.html') {
        req.url = '/admin.html';
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false, maxAge: '14d' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'admin.html'));
    });
  }

  app.listen(ADMIN_PORT, '0.0.0.0', () => {
    console.log(
      `[BlueOcean Admin Server] Running on http://0.0.0.0:${ADMIN_PORT} (${IS_PROD ? 'production' : 'development'})`
    );
  });
}

startAdminServer().catch((err) => {
  console.error('[BlueOcean Admin Server] Fatal startup error:', err);
  process.exit(1);
});
