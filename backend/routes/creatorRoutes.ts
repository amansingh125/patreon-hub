import { Router } from 'express';
import {
  getCreatorByUsername,
  getCreatorQrImage,
  listCreators,
  updateCreatorProfile,
} from '../controllers/creatorController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';

const router = Router();

router.get('/', listCreators);
router.put('/profile', requireAuth, updateCreatorProfile);
router.get('/:username/qr', getCreatorQrImage);
router.get('/:username', getCreatorByUsername);

export default router;
