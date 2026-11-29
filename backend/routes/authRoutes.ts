import { Router } from 'express';
import {
  deleteCurrentUserAccount,
  getCurrentUser,
  getGitHubAuthUrl,
  handleGitHubCallback,
  logoutUser,
} from '../controllers/authController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';

const router = Router();

router.get('/github/url', getGitHubAuthUrl);
router.get(['/callback', '/callback/'], handleGitHubCallback);
router.get('/me', requireAuth, getCurrentUser);
router.delete('/me', requireAuth, deleteCurrentUserAccount);
router.post('/logout', logoutUser);

export default router;
