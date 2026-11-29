import { Router } from 'express';
import {
  createRazorpayOrder,
  deleteSupporterPayment,
  getMyPayments,
  getPaymentReceipt,
  markPaymentFailed,
  reportUpiPayment,
  resolveUpiPayment,
  verifyRazorpayPayment,
} from '../controllers/paymentController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';

const router = Router();

router.post('/create-order', createRazorpayOrder);
router.post('/verify', verifyRazorpayPayment);
router.post('/fail', markPaymentFailed);
router.post('/upi-report', reportUpiPayment);
router.patch('/:id/upi-status', requireAuth, resolveUpiPayment);
router.delete('/:id', requireAuth, deleteSupporterPayment);
router.get('/receipt/:paymentId', getPaymentReceipt);
router.get('/mine', requireAuth, getMyPayments);

export default router;
