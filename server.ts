import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  connectDB,
  ensureDBConnected,
  getDBError,
  getDBErrorKind,
  isDBConnected,
} from './backend/config/db.ts';
import { handleGitHubCallback } from './backend/controllers/authController.ts';
import authRoutes from './backend/routes/authRoutes.ts';
import creatorRoutes from './backend/routes/creatorRoutes.ts';
import paymentRoutes from './backend/routes/paymentRoutes.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Connect to MongoDB Atlas in background so port 3000 binds immediately
  void connectDB();

  app.get('/api/health', async (req, res) => {
    if (req.query.retry === '1' || req.query.retry === 'true') {
      await ensureDBConnected(true);
    }
    res.json({
      status: 'ok',
      mongoConnected: isDBConnected(),
      mongoConfigured: Boolean(process.env.MONGODB_URI?.trim()),
      mongoError: isDBConnected() ? null : getDBError(),
      mongoErrorKind: getDBErrorKind(),
      githubOAuthConfigured: Boolean(
        process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim()
      ),
      razorpayConfigured: Boolean(
        process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()
      ),
    });
  });

  app.use('/api/auth', authRoutes);
  app.get(['/auth/callback', '/auth/callback/'], handleGitHubCallback);
  app.use('/api/creators', creatorRoutes);
  app.use('/api/payments', paymentRoutes);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Patreon Hub server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
