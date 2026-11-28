import { Router } from 'express';
import {
  getCurrentUser,
  getGitHubAuthUrl,
  logoutUser,
} from '../controllers/authController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';

const router = Router();

router.get('/github/url', getGitHubAuthUrl);
router.get('/me', requireAuth, getCurrentUser);
router.post('/logout', logoutUser);

export default router;
