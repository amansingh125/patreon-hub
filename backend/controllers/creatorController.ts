import { Request, Response } from 'express';
import { ensureDBConnected, isDBConnected } from '../config/db.ts';
import {
  AuthenticatedRequest,
  buildCreatorQrUrl,
  sanitizeImageUrl,
  serializeUser,
} from '../middleware/authMiddleware.ts';
import { Payment } from '../models/Payment.ts';
import { User } from '../models/User.ts';
import { reconcilePendingRazorpayOrders } from './paymentController.ts';

const RESERVED_USERNAMES = new Set([
  'login',
  'dashboard',
  'about',
  'payment-success',
  'api',
  'auth',
  'creators',
]);

const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/;
const MAX_QR_BYTES = 1024 * 1024; // 1 MB

function parseAndValidateQrUpload(dataUrl: string): { mime: string; base64: string } | null {
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;

  const rawMime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const base64 = match[2];
  const buf = Buffer.from(base64, 'base64');

  if (buf.length < 16 || buf.length > MAX_QR_BYTES) {
    return null;
  }

  // Verify actual raster image magic bytes (never allow SVG or disguised payloads)
  const isPng =
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp =
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP';

  if (rawMime === 'image/png' && !isPng) return null;
  if (rawMime === 'image/jpeg' && !isJpeg) return null;
  if (rawMime === 'image/webp' && !isWebp) return null;

  return { mime: rawMime, base64 };
}

export async function listCreators(req: Request, res: Response): Promise<void> {
  if (!isDBConnected()) {
    await ensureDBConnected();
  }
  if (!isDBConnected()) {
    res.json({ creators: [], dbConnected: false });
    return;
  }

  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim().replace(/^@/, '') : '';
  const escapedQuery = rawQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const filter = escapedQuery
    ? {
        $or: [
          { username: { $regex: `^${escapedQuery}`, $options: 'i' } },
          { name: { $regex: `^${escapedQuery}`, $options: 'i' } },
        ],
      }
    : {};

  try {
    const creators = await User.find(
      filter,
      'name username profileImage coverImage tagline bio chaiPrice upiId upiQrImage upiQrMime upiQrUpdatedAt createdAt'
    )
      .sort({ createdAt: -1 })
      .limit(24)
      .lean();

    const totals = await Payment.aggregate<{
      _id: string;
      totalRaised: number;
      supportersCount: number;
    }>([
      { $match: { status: 'paid' } },
      {
        $group: {
          _id: '$creatorUsername',
          totalRaised: { $sum: '$amount' },
          supportersCount: { $sum: 1 },
        },
      },
    ]);

    const totalsMap = new Map(totals.map((t) => [t._id, t]));

    const enriched = creators.map((creator) => {
      const stats = totalsMap.get(creator.username);
      return {
        name: creator.name,
        username: creator.username,
        profileImage: creator.profileImage,
        coverImage: creator.coverImage,
        tagline: creator.tagline,
        bio: creator.bio,
        chaiPrice: creator.chaiPrice || 50,
        upiId: creator.upiId || '',
        upiQrUrl: buildCreatorQrUrl(
          creator.username,
          creator.upiQrImage,
          creator.upiQrMime,
          creator.upiQrUpdatedAt
        ),
        totalRaised: stats?.totalRaised || 0,
        supportersCount: stats?.supportersCount || 0,
      };
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({ creators: enriched, dbConnected: true });
  } catch (error) {
    console.error('Error listing creators:', error);
    res.status(500).json({ error: 'Failed to load creators.' });
  }
}

export async function getCreatorByUsername(req: Request, res: Response): Promise<void> {
  const rawUsername = req.params.username;
  if (typeof rawUsername !== 'string' || !/^[a-z0-9_-]{2,32}$/i.test(rawUsername)) {
    res.status(400).json({ error: 'Invalid creator username.' });
    return;
  }

  if (!isDBConnected()) {
    await ensureDBConnected();
  }
  if (!isDBConnected()) {
    res.status(503).json({
      error:
        'Database is not connected yet. Configure MONGODB_URI and Atlas Network Access (0.0.0.0/0).',
    });
    return;
  }

  const username = rawUsername.toLowerCase();

  try {
    const creator = await User.findOne(
      { username },
      'name username profileImage coverImage tagline bio chaiPrice upiId upiQrImage upiQrMime upiQrUpdatedAt createdAt'
    ).lean();

    if (!creator) {
      res.status(404).json({ error: 'Creator profile not found.' });
      return;
    }

    await reconcilePendingRazorpayOrders(username);

    const [supporters, statsAgg] = await Promise.all([
      Payment.find(
        { creatorUsername: username, status: 'paid' },
        'supporterName supporterMessage amount currency paymentMethod utrNumber date razorpayPaymentId status'
      )
        .sort({ date: -1 })
        .limit(30)
        .lean(),
      Payment.aggregate<{ totalRaised: number; supportersCount: number }>([
        { $match: { creatorUsername: username, status: 'paid' } },
        {
          $group: {
            _id: null,
            totalRaised: { $sum: '$amount' },
            supportersCount: { $sum: 1 },
          },
        },
      ]),
    ]);

    const stats = statsAgg[0] || { totalRaised: 0, supportersCount: 0 };

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      creator: {
        name: creator.name,
        username: creator.username,
        profileImage: creator.profileImage,
        coverImage: creator.coverImage,
        tagline: creator.tagline,
        bio: creator.bio,
        chaiPrice: creator.chaiPrice || 50,
        upiId: creator.upiId || '',
        upiQrUrl: buildCreatorQrUrl(
          creator.username,
          creator.upiQrImage,
          creator.upiQrMime,
          creator.upiQrUpdatedAt
        ),
        createdAt: creator.createdAt,
      },
      stats: {
        totalRaised: stats.totalRaised,
        supportersCount: stats.supportersCount,
      },
      supporters,
    });
  } catch (error) {
    console.error('Error fetching creator:', error);
    res.status(500).json({ error: 'Failed to load creator profile.' });
  }
}

export async function getCreatorQrImage(req: Request, res: Response): Promise<void> {
  const rawUsername = req.params.username;
  if (typeof rawUsername !== 'string' || !/^[a-z0-9_-]{2,32}$/i.test(rawUsername)) {
    res.status(400).send('Invalid username');
    return;
  }

  if (!isDBConnected()) {
    await ensureDBConnected();
  }
  if (!isDBConnected()) {
    res.status(503).send('Database unavailable');
    return;
  }

  try {
    const creator = await User.findOne(
      { username: rawUsername.toLowerCase() },
      '+upiQrData upiQrMime'
    ).lean();

    if (!creator || !creator.upiQrData || !creator.upiQrMime) {
      res.status(404).send('QR image not found');
      return;
    }

    const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (!allowedMimes.has(creator.upiQrMime)) {
      res.status(404).send('Invalid QR media type');
      return;
    }

    const imageBuffer = Buffer.from(creator.upiQrData, 'base64');
    res.setHeader('Content-Type', creator.upiQrMime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(imageBuffer);
  } catch {
    res.status(500).send('Failed to load QR image');
  }
}

export async function updateCreatorProfile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const body = req.body as Record<string, unknown>;
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const usernameInput = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  const tagline = typeof body.tagline === 'string' ? body.tagline.trim() : '';
  const bio = typeof body.bio === 'string' ? body.bio.trim() : '';
  const chaiPriceNum = Number(body.chaiPrice);
  const profileImage = sanitizeImageUrl(body.profileImage);
  const coverImage = sanitizeImageUrl(body.coverImage);
  const upiIdInput = typeof body.upiId === 'string' ? body.upiId.trim().toLowerCase() : '';
  const upiQrImage = sanitizeImageUrl(body.upiQrImage);
  const upiQrUploadDataUrl =
    typeof body.upiQrUploadDataUrl === 'string' ? body.upiQrUploadDataUrl.trim() : '';
  const clearUploadedQr = body.clearUploadedQr === true;

  if (name.length < 2 || name.length > 80) {
    res.status(400).json({ error: 'Display name must be between 2 and 80 characters.' });
    return;
  }

  if (!/^[a-z0-9_-]{2,32}$/.test(usernameInput) || RESERVED_USERNAMES.has(usernameInput)) {
    res.status(400).json({
      error:
        'Username must be 2–32 lowercase characters (letters, numbers, hyphens, underscores) and not a reserved route.',
    });
    return;
  }

  if (tagline.length > 140) {
    res.status(400).json({ error: 'Tagline must be 140 characters or fewer.' });
    return;
  }

  if (bio.length > 500) {
    res.status(400).json({ error: 'Bio must be 500 characters or fewer.' });
    return;
  }

  if (!Number.isFinite(chaiPriceNum) || chaiPriceNum < 10 || chaiPriceNum > 10000) {
    res.status(400).json({ error: 'Base fund amount must be between ₹10 and ₹10,000.' });
    return;
  }

  if (typeof body.profileImage === 'string' && body.profileImage.trim() && !profileImage) {
    res.status(400).json({ error: 'Profile image must be a valid http(s) URL.' });
    return;
  }

  if (typeof body.coverImage === 'string' && body.coverImage.trim() && !coverImage) {
    res.status(400).json({ error: 'Cover banner image must be a valid http(s) URL.' });
    return;
  }

  if (upiIdInput && !UPI_ID_REGEX.test(upiIdInput)) {
    res.status(400).json({
      error: 'Enter a valid UPI ID (for example, yourname@okicici or creator@ybl).',
    });
    return;
  }

  if (typeof body.upiQrImage === 'string' && body.upiQrImage.trim() && !upiQrImage) {
    res.status(400).json({ error: 'QR image URL must be a valid http(s) URL.' });
    return;
  }

  let parsedUpload: { mime: string; base64: string } | null = null;
  if (upiQrUploadDataUrl) {
    parsedUpload = parseAndValidateQrUpload(upiQrUploadDataUrl);
    if (!parsedUpload) {
      res.status(400).json({
        error: 'QR code upload must be a valid PNG, JPEG, or WebP image under 1 MB.',
      });
      return;
    }
  }

  try {
    const previousUsername = req.user.username;

    if (usernameInput !== previousUsername) {
      const existing = await User.exists({
        username: usernameInput,
        _id: { $ne: req.user._id },
      });
      if (existing) {
        res.status(409).json({ error: 'That username is already taken.' });
        return;
      }
    }

    req.user.name = name;
    req.user.username = usernameInput;
    req.user.tagline = tagline;
    req.user.bio = bio;
    req.user.chaiPrice = Math.round(chaiPriceNum);
    req.user.profileImage = profileImage;
    req.user.coverImage = coverImage;
    req.user.upiId = upiIdInput;
    req.user.upiQrImage = upiQrImage;

    if (parsedUpload) {
      req.user.upiQrData = parsedUpload.base64;
      req.user.upiQrMime = parsedUpload.mime;
      req.user.upiQrUpdatedAt = Date.now();
      req.user.upiQrImage = '';
    } else if (clearUploadedQr || upiQrImage) {
      req.user.upiQrData = '';
      req.user.upiQrMime = '';
      req.user.upiQrUpdatedAt = 0;
    }

    await req.user.save();

    if (usernameInput !== previousUsername) {
      await Payment.updateMany(
        { creatorUsername: previousUsername },
        { $set: { creatorUsername: usernameInput } }
      );
    }

    res.json({ user: serializeUser(req.user) });
  } catch (error) {
    console.error('Error updating profile:', error);
    res.status(500).json({ error: 'Failed to update creator profile.' });
  }
}
