import crypto from 'crypto';
import { Request, Response } from 'express';
import Razorpay from 'razorpay';
import { ensureDBConnected, isDBConnected } from '../config/db.ts';
import { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { Payment } from '../models/Payment.ts';
import { User } from '../models/User.ts';

function getRazorpayInstance(): Razorpay | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) return null;
  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
}

export async function createRazorpayOrder(req: Request, res: Response): Promise<void> {
  if (!isDBConnected()) {
    await ensureDBConnected();
  }
  if (!isDBConnected()) {
    res.status(503).json({ error: 'Database connection is required to initiate support payments.' });
    return;
  }

  const razorpay = getRazorpayInstance();
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  if (!razorpay || !keyId) {
    res.status(503).json({
      error:
        'Razorpay test credentials are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in your environment.',
    });
    return;
  }

  const body = req.body as Record<string, unknown>;
  const rawUsername = typeof body.creatorUsername === 'string' ? body.creatorUsername.trim().toLowerCase() : '';
  const supporterName = typeof body.supporterName === 'string' ? body.supporterName.trim() : '';
  const supporterMessage = typeof body.supporterMessage === 'string' ? body.supporterMessage.trim() : '';
  const amountInr = Number(body.amount);

  if (!/^[a-z0-9_-]{2,32}$/.test(rawUsername)) {
    res.status(400).json({ error: 'Invalid creator username.' });
    return;
  }

  if (supporterName.length < 1 || supporterName.length > 80) {
    res.status(400).json({ error: 'Supporter name must be between 1 and 80 characters.' });
    return;
  }

  if (supporterMessage.length > 280) {
    res.status(400).json({ error: 'Message must be 280 characters or fewer.' });
    return;
  }

  if (!Number.isFinite(amountInr) || amountInr < 10 || amountInr > 100000) {
    res.status(400).json({ error: 'Support amount must be between ₹10 and ₹1,00,000.' });
    return;
  }

  try {
    const creator = await User.findOne({ username: rawUsername }, 'name username').lean();
    if (!creator) {
      res.status(404).json({ error: 'Creator not found.' });
      return;
    }

    const roundedAmount = Math.round(amountInr);
    const amountPaise = roundedAmount * 100;
    const receipt = `fund_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`.slice(0, 40);

    const order = await razorpay.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        creatorUsername: creator.username,
        supporterName,
      },
    });

    await Payment.create({
      creatorUsername: creator.username,
      supporterName,
      supporterMessage,
      amount: roundedAmount,
      currency: 'INR',
      razorpayOrderId: order.id,
      status: 'created',
      date: new Date(),
    });

    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId,
      creatorName: creator.name,
      creatorUsername: creator.username,
    });
  } catch (error) {
    console.error('Razorpay order creation error:', error);
    res.status(502).json({ error: 'Failed to create Razorpay order. Check your Razorpay API keys.' });
  }
}

export async function verifyRazorpayPayment(req: Request, res: Response): Promise<void> {
  if (!isDBConnected()) {
    await ensureDBConnected();
  }
  if (!isDBConnected()) {
    res.status(503).json({ error: 'Database is unavailable.' });
    return;
  }

  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keySecret) {
    res.status(503).json({ error: 'Razorpay secret key is not configured.' });
    return;
  }

  const body = req.body as Record<string, unknown>;
  const orderId = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
  const paymentId = typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
  const signature = typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';

  if (!orderId || !paymentId || !signature) {
    res.status(400).json({ verified: false, error: 'Missing Razorpay payment verification fields.' });
    return;
  }

  try {
    const paymentRecord = await Payment.findOne({ razorpayOrderId: orderId });
    if (!paymentRecord) {
      res.status(404).json({ verified: false, error: 'Payment order record not found.' });
      return;
    }

    const expectedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const providedBuf = Buffer.from(signature, 'utf8');
    const expectedBuf = Buffer.from(expectedSignature, 'utf8');

    const isValid =
      providedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, expectedBuf);

    if (!isValid) {
      paymentRecord.status = 'failed';
      paymentRecord.razorpayPaymentId = paymentId;
      await paymentRecord.save();
      res.status(400).json({ verified: false, error: 'Payment signature verification failed.' });
      return;
    }

    paymentRecord.status = 'paid';
    paymentRecord.razorpayPaymentId = paymentId;
    paymentRecord.razorpaySignature = signature;
    paymentRecord.date = new Date();
    await paymentRecord.save();

    res.json({
      verified: true,
      payment: {
        id: paymentRecord._id.toString(),
        creatorUsername: paymentRecord.creatorUsername,
        supporterName: paymentRecord.supporterName,
        supporterMessage: paymentRecord.supporterMessage,
        amount: paymentRecord.amount,
        currency: paymentRecord.currency,
        razorpayOrderId: paymentRecord.razorpayOrderId,
        razorpayPaymentId: paymentRecord.razorpayPaymentId,
        status: paymentRecord.status,
        date: paymentRecord.date,
      },
    });
  } catch (error) {
    console.error('Razorpay verification error:', error);
    res.status(500).json({ verified: false, error: 'Payment verification failed on server.' });
  }
}

export async function markPaymentFailed(req: Request, res: Response): Promise<void> {
  if (!isDBConnected()) {
    await ensureDBConnected();
  }
  if (!isDBConnected()) {
    res.status(503).json({ error: 'Database is unavailable.' });
    return;
  }

  const body = req.body as Record<string, unknown>;
  const orderId = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
  if (!orderId) {
    res.status(400).json({ error: 'Missing order ID.' });
    return;
  }

  try {
    await Payment.findOneAndUpdate(
      { razorpayOrderId: orderId, status: 'created' },
      { $set: { status: 'failed' } }
    );
    res.json({ recorded: true });
  } catch {
    res.status(500).json({ error: 'Could not update payment status.' });
  }
}

export async function getPaymentReceipt(req: Request, res: Response): Promise<void> {
  if (!isDBConnected()) {
    await ensureDBConnected();
  }
  if (!isDBConnected()) {
    res.status(503).json({ error: 'Database is unavailable.' });
    return;
  }

  const paymentId = typeof req.params.paymentId === 'string' ? req.params.paymentId.trim() : '';
  if (!paymentId || !/^[A-Za-z0-9_-]{6,64}$/.test(paymentId)) {
    res.status(400).json({ error: 'Invalid payment ID.' });
    return;
  }

  try {
    const payment = await Payment.findOne(
      { razorpayPaymentId: paymentId, status: 'paid' },
      'creatorUsername supporterName supporterMessage amount currency razorpayOrderId razorpayPaymentId status date'
    ).lean();

    if (!payment) {
      res.status(404).json({ error: 'Verified payment receipt not found.' });
      return;
    }

    res.json({ payment });
  } catch {
    res.status(500).json({ error: 'Failed to load payment receipt.' });
  }
}

export async function getMyPayments(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  if (!isDBConnected()) {
    res.status(503).json({ error: 'Database is unavailable.' });
    return;
  }

  try {
    const payments = await Payment.find(
      { creatorUsername: req.user.username },
      'creatorUsername supporterName supporterMessage amount currency razorpayOrderId razorpayPaymentId status date'
    )
      .sort({ date: -1 })
      .limit(100)
      .lean();

    const paidPayments = payments.filter((p) => p.status === 'paid');
    const totalRaised = paidPayments.reduce((sum, p) => sum + p.amount, 0);

    res.json({
      payments,
      stats: {
        totalRaised,
        supportersCount: paidPayments.length,
      },
    });
  } catch (error) {
    console.error('Error loading creator payments:', error);
    res.status(500).json({ error: 'Failed to fetch payment records.' });
  }
}
