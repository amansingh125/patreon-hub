import { Router } from 'express';
import {
  createRazorpayOrder,
  getMyPayments,
  getPaymentReceipt,
  markPaymentFailed,
  verifyRazorpayPayment,
} from '../controllers/paymentController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';

const router = Router();

router.post('/create-order', createRazorpayOrder);
router.post('/verify', verifyRazorpayPayment);
router.post('/fail', markPaymentFailed);
router.get('/receipt/:paymentId', getPaymentReceipt);
router.get('/mine', requireAuth, getMyPayments);

export default router;
