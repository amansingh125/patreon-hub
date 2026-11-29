import cookieParser from 'cookie-parser';
import express, { Express } from 'express';
import {
  connectDB,
  ensureDBConnected,
  getDBError,
  getDBErrorKind,
  isDBConnected,
} from './config/db.ts';
import { handleGitHubCallback } from './controllers/authController.ts';
import authRoutes from './routes/authRoutes.ts';
import creatorRoutes from './routes/creatorRoutes.ts';
import paymentRoutes from './routes/paymentRoutes.ts';

export function createApiApp(): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Start background connection attempt on initialization
  void connectDB();

  app.get('/api/health', async (req, res) => {
    const forceRetry = req.query.retry === '1' || req.query.retry === 'true';
    if (!isDBConnected() || forceRetry) {
      await ensureDBConnected(forceRetry);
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

  return app;
}
