import jsQR from 'jsqr';
import { Check, Copy, ExternalLink, Loader2, QrCode, RefreshCw, Search, Trash2, Upload, X, ZoomIn } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { QrLightboxModal } from '../components/QrLightboxModal';
import { extractUpiIdFromPayload, isValidUpiId, UpiQrCanvas } from '../components/UpiQrCanvas';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, PaymentRecord } from '../services/api';

const DEFAULT_AVATAR = '/src/assets/images/avatar_sample_creator_1795800310204.jpg';

export function DashboardPage() {
  const { user, setUser, deleteAccount } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [tagline, setTagline] = useState(user?.tagline || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [chaiPrice, setChaiPrice] = useState(String(user?.chaiPrice || 50));
  const [profileImage, setProfileImage] = useState(user?.profileImage || '');
  const [coverImage, setCoverImage] = useState(user?.coverImage || '');
  const [upiId, setUpiId] = useState(user?.upiId || '');
  const [upiQrImage, setUpiQrImage] = useState(user?.upiQrImage || '');
  const [upiQrUploadDataUrl, setUpiQrUploadDataUrl] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [clearUploadedQr, setClearUploadedQr] = useState(false);
  const qrPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [saving, setSaving] = useState(false);

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [stats, setStats] = useState({ totalRaised: 0, supportersCount: 0 });
  const [paymentsLoading, setPaymentsLoading] = useState(true);
  const [refreshingPayments, setRefreshingPayments] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [paymentToDelete, setPaymentToDelete] = useState<PaymentRecord | null>(null);
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending_upi' | 'failed' | 'created'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [qrExpanded, setQrExpanded] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setUsername(user.username);
      setTagline(user.tagline || '');
      setBio(user.bio || '');
      setChaiPrice(String(user.chaiPrice || 50));
      setProfileImage(user.profileImage || '');
      setCoverImage(user.coverImage || '');
      setUpiId(user.upiId || '');
      setUpiQrImage(user.upiQrImage || '');
      setUpiQrUploadDataUrl('');
      setUploadedFileName('');
      setClearUploadedQr(false);
    }
  }, [user]);

  const fetchPayments = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshingPayments(true);
      } else {
        setPaymentsLoading(true);
      }
      try {
        const res = await api.getMyPayments();
        setPayments(res.payments);
        setStats(res.stats);
      } catch (error) {
        if (!silent) {
          const msg = error instanceof Error ? error.message : 'Failed to load payment records.';
          showToast(msg, 'error');
        }
      } finally {
        setPaymentsLoading(false);
        setRefreshingPayments(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    void fetchPayments(false);
  }, [fetchPayments]);

  useEffect(() => {
    const handleFocus = () => {
      void fetchPayments(true);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchPayments(true);
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchPayments]);

  const handleResolveUpi = async (paymentId: string, action: 'confirm' | 'reject') => {
    setResolvingId(paymentId);
    try {
      await api.resolveUpiPayment(paymentId, action);
      await fetchPayments(true);
      showToast(
        action === 'confirm'
          ? 'UPI payment confirmed and added to your verified totals.'
          : 'UPI submission marked as failed.',
        action === 'confirm' ? 'success' : 'info'
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update UPI payment.';
      showToast(msg, 'error');
    } finally {
      setResolvingId(null);
    }
  };

  useEffect(() => {
    if (!paymentToDelete) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deletingPaymentId) {
        setPaymentToDelete(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [paymentToDelete, deletingPaymentId]);

  const handleConfirmDeletePayment = async () => {
    const id = paymentToDelete?._id;
    if (!id) return;
    setDeletingPaymentId(id);
    try {
      await api.deletePayment(id);
      setPaymentToDelete(null);
      await fetchPayments(true);
      showToast('Supporter record deleted.', 'info');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to delete supporter record.';
      showToast(msg, 'error');
    } finally {
      setDeletingPaymentId(null);
    }
  };

  const publicUrl =
    typeof window !== 'undefined' && user
      ? `${window.location.origin}/${user.username}`
      : `/${user?.username || ''}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      showToast('Public creator link copied to clipboard.', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Copy failed. Select and copy the URL manually.', 'error');
    }
  };

  const handleQrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (!allowedTypes.has(file.type)) {
      showToast('Please select a PNG, JPEG, or WebP QR code image.', 'error');
      e.target.value = '';
      return;
    }

    if (file.size > 1024 * 1024) {
      showToast('QR code image must be smaller than 1 MB.', 'error');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      setUpiQrUploadDataUrl(result);
      setUploadedFileName(file.name);
      setUpiQrImage('');
      setClearUploadedQr(false);

      // Decode UPI ID from uploaded QR image & draw local preview onto canvas
      try {
        const bitmap = await createImageBitmap(file);
        const decodeCanvas = document.createElement('canvas');
        decodeCanvas.width = bitmap.width;
        decodeCanvas.height = bitmap.height;
        const decodeCtx = decodeCanvas.getContext('2d');
        if (decodeCtx) {
          decodeCtx.drawImage(bitmap, 0, 0);
          const imageData = decodeCtx.getImageData(0, 0, bitmap.width, bitmap.height);
          const decoded = jsQR(imageData.data, bitmap.width, bitmap.height);
          if (decoded?.data) {
            const detectedUpi = extractUpiIdFromPayload(decoded.data);
            if (detectedUpi) {
              setUpiId(detectedUpi);
              showToast(
                `Detected UPI ID (${detectedUpi}) from your QR for exact-amount payments.`,
                'success'
              );
            }
          }
        }

        const previewCanvas = qrPreviewCanvasRef.current;
        if (previewCanvas) {
          const ctx = previewCanvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
            ctx.drawImage(bitmap, 0, 0, previewCanvas.width, previewCanvas.height);
          }
        }
        bitmap.close();
      } catch {
        // Preview/decode optional
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { user: updated } = await api.updateProfile({
        name: name.trim(),
        username: username.trim().toLowerCase(),
        tagline: tagline.trim(),
        bio: bio.trim(),
        chaiPrice: Number(chaiPrice),
        profileImage: profileImage.trim(),
        coverImage: coverImage.trim(),
        upiId: upiId.trim().toLowerCase(),
        upiQrImage: upiQrImage.trim(),
        upiQrUploadDataUrl: upiQrUploadDataUrl || undefined,
        clearUploadedQr,
      });
      setUser(updated);
      setUpiQrUploadDataUrl('');
      setUploadedFileName('');
      setClearUploadedQr(false);
      showToast('Creator profile and payment settings saved.', 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to save profile.';
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!deleteModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deletingAccount) {
        setDeleteModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteModalOpen, deletingAccount]);

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleaned = deleteConfirmText.trim().replace(/^@/, '').toLowerCase();
    if (cleaned !== user.username.toLowerCase()) {
      showToast(`Type "${user.username}" to confirm account deletion.`, 'error');
      return;
    }

    setDeletingAccount(true);
    try {
      await deleteAccount(cleaned);
      setDeleteModalOpen(false);
      navigate('/', { replace: true });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to delete account.';
      showToast(msg, 'error');
    } finally {
      setDeletingAccount(false);
    }
  };

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.supporterName.toLowerCase().startsWith(q) ||
        (p.razorpayPaymentId || '').toLowerCase().startsWith(q) ||
        (p.razorpayOrderId || '').toLowerCase().startsWith(q)
      );
    });
  }, [payments, statusFilter, searchQuery]);

  if (!user) return null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-10">
      {/* Header & Shareable Profile Link */}
      <div className="flex flex-col gap-6 border-b border-zinc-200 pb-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4">
          <ImageWithFallback
            src={user.profileImage || DEFAULT_AVATAR}
            alt={`${user.name} profile avatar`}
            className="h-16 w-16 rounded-full border border-zinc-200 object-cover shrink-0"
          />
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
              {user.name}
            </h1>
            <p className="mt-0.5 text-sm text-zinc-600">
              <span className="font-mono text-zinc-800">@{user.username}</span>
              {user.email ? ` · ${user.email}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-mono text-zinc-700">
            <span className="truncate max-w-[240px] sm:max-w-[300px]">{publicUrl}</span>
          </div>
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copy link</span>
              </>
            )}
          </button>
          <Link
            to={`/${user.username}`}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0"
          >
            <span>View public page</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid gap-6 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-200 bg-white p-6">
          <p className="text-xs font-medium text-zinc-500">Total Verified Support</p>
          <p className="mt-2 font-mono text-3xl font-semibold tracking-tight text-zinc-950 tabular-nums">
            ₹{stats.totalRaised.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-6">
          <p className="text-xs font-medium text-zinc-500">Verified Supporters</p>
          <p className="mt-2 font-mono text-3xl font-semibold tracking-tight text-zinc-950 tabular-nums">
            {stats.supportersCount}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-6">
          <p className="text-xs font-medium text-zinc-500">Base Fund Amount</p>
          <p className="mt-2 font-mono text-3xl font-semibold tracking-tight text-zinc-950 tabular-nums">
            ₹{user.chaiPrice || 50}
          </p>
        </div>
      </div>

      {/* Main Content Split: Profile Editor + Payment Ledger */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Profile Management Form */}
        <section className="lg:col-span-5 rounded-xl border border-zinc-200 bg-white p-6">
          <h2 className="font-display text-lg font-semibold text-zinc-950">
            Creator Profile Settings
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            Customize what fans see on your public funding page.
          </p>

          <form onSubmit={handleSaveProfile} className="mt-6 space-y-4">
            <div>
              <label htmlFor="profile-name" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Display Name
              </label>
              <input
                id="profile-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-950 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-username"
                  className="block text-xs font-medium text-zinc-700 mb-1.5"
                >
                  Username
                </label>
                <input
                  id="profile-username"
                  type="text"
                  required
                  pattern="[a-zA-Z0-9_-]{2,32}"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 font-mono text-sm text-zinc-950 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-chai-price"
                  className="block text-xs font-medium text-zinc-700 mb-1.5"
                >
                  Base Fund Amount (₹)
                </label>
                <input
                  id="profile-chai-price"
                  type="number"
                  required
                  min={10}
                  max={10000}
                  value={chaiPrice}
                  onChange={(e) => setChaiPrice(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 font-mono text-sm text-zinc-950 tabular-nums focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="profile-tagline"
                className="block text-xs font-medium text-zinc-700 mb-1.5"
              >
                Headline Tagline
              </label>
              <input
                id="profile-tagline"
                type="text"
                maxLength={140}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Building open-source tutorials and coding tools"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-950 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
            </div>

            <div>
              <label htmlFor="profile-bio" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Creator Bio
              </label>
              <textarea
                id="profile-bio"
                rows={3}
                maxLength={500}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell supporters what you are building and how their funding helps."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-950 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="profile-avatar-url"
                className="block text-xs font-medium text-zinc-700 mb-1.5"
              >
                Profile Image URL
              </label>
              <input
                id="profile-avatar-url"
                type="url"
                value={profileImage}
                onChange={(e) => setProfileImage(e.target.value)}
                placeholder="https://avatars.githubusercontent.com/..."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-950 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="profile-cover-url"
                className="block text-xs font-medium text-zinc-700 mb-1.5"
              >
                Cover Banner Image URL (optional)
              </label>
              <input
                id="profile-cover-url"
                type="url"
                value={coverImage}
                onChange={(e) => setCoverImage(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-950 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
            </div>

            {/* Direct UPI & QR Code Section */}
            <div className="border-t border-zinc-200 pt-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-zinc-950">
                  Direct UPI &amp; QR Payments
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Add your UPI ID (auto-detected from uploaded UPI QRs) so supporter QR codes lock to the exact selected amount.
                </p>
              </div>

              <div>
                <label
                  htmlFor="profile-upi-id"
                  className="block text-xs font-medium text-zinc-700 mb-1.5"
                >
                  UPI ID (optional)
                </label>
                <input
                  id="profile-upi-id"
                  type="text"
                  maxLength={100}
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value.toLowerCase())}
                  placeholder="yourname@okicici"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 font-mono text-sm text-zinc-950 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Upload Payment QR Image (PNG, JPG, WebP · max 1 MB)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="profile-qr-upload"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{uploadedFileName ? 'Change QR image' : 'Choose QR image'}</span>
                  </label>
                  <input
                    id="profile-qr-upload"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleQrFileChange}
                    className="sr-only"
                  />
                  {(uploadedFileName || (user.hasUploadedQr && !clearUploadedQr)) && (
                    <button
                      type="button"
                      onClick={() => {
                        setUpiQrUploadDataUrl('');
                        setUploadedFileName('');
                        setClearUploadedQr(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove QR</span>
                    </button>
                  )}
                </div>
                {uploadedFileName && (
                  <p className="mt-1.5 text-xs text-zinc-600 truncate">
                    Selected: <span className="font-mono">{uploadedFileName}</span> (click Save profile to publish)
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="profile-qr-url"
                  className="block text-xs font-medium text-zinc-700 mb-1.5"
                >
                  Or Payment QR Image URL (optional)
                </label>
                <input
                  id="profile-qr-url"
                  type="url"
                  value={upiQrImage}
                  onChange={(e) => {
                    setUpiQrImage(e.target.value);
                    if (e.target.value.trim()) {
                      setUpiQrUploadDataUrl('');
                      setUploadedFileName('');
                    }
                  }}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-950 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
                />
              </div>

              {/* Live QR Preview */}
              {(upiQrUploadDataUrl ||
                (!clearUploadedQr && user.upiQrUrl && !upiQrImage.trim()) ||
                upiQrImage.trim() ||
                isValidUpiId(upiId)) && (
                <div className="flex items-center gap-4 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
                  <button
                    type="button"
                    onClick={() => setQrExpanded(true)}
                    aria-label="Click to enlarge QR preview"
                    className="shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 cursor-zoom-in"
                  >
                    {upiQrUploadDataUrl ? (
                      <canvas
                        ref={qrPreviewCanvasRef}
                        width={88}
                        height={88}
                        className="h-22 w-22 rounded border border-zinc-200 bg-white object-contain"
                      />
                    ) : upiQrImage.trim() || (!clearUploadedQr && user.upiQrUrl) ? (
                      <ImageWithFallback
                        src={upiQrImage.trim() || user.upiQrUrl}
                        alt="Creator payment QR preview"
                        className="h-22 w-22 rounded border border-zinc-200 bg-white object-contain"
                      />
                    ) : isValidUpiId(upiId) ? (
                      <UpiQrCanvas
                        upiId={upiId}
                        name={name || user.name}
                        username={username || user.username}
                        amount={Number(chaiPrice) || 50}
                        size={88}
                      />
                    ) : (
                      <div className="flex h-22 w-22 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-400">
                        <QrCode className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                  </button>
                  <div className="min-w-0 text-xs text-zinc-600 space-y-1">
                    <p className="font-medium text-zinc-900">Supporter QR Preview</p>
                    <p className="truncate font-mono text-zinc-700">
                      {upiId.trim() || 'Custom QR image'}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {upiQrUploadDataUrl || upiQrImage.trim() || (!clearUploadedQr && user.upiQrUrl)
                        ? 'Showing your custom QR image.'
                        : 'Auto-generated scannable UPI QR from your UPI ID.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setQrExpanded(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 hover:text-amber-800 cursor-pointer"
                    >
                      <ZoomIn className="h-3 w-3" aria-hidden="true" />
                      <span>Click QR to enlarge</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{saving ? 'Saving changes...' : 'Save profile'}</span>
            </button>
          </form>

          <div className="mt-8 border-t border-zinc-200 pt-6">
            <h3 className="font-display text-sm font-semibold text-zinc-950">
              Delete Account
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600">
              Permanently remove your creator profile, public funding page, uploaded QR image, and payment records.
            </p>
            <button
              type="button"
              onClick={() => {
                setDeleteConfirmText('');
                setDeleteModalOpen(true);
              }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete my account</span>
            </button>
          </div>
        </section>

        {/* Received Support Payments Ledger */}
        <section className="lg:col-span-7 rounded-xl border border-zinc-200 bg-white p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-zinc-950">
                Received Support History
              </h2>
              <p className="mt-0.5 text-sm text-zinc-600">
                Verified Razorpay &amp; UPI contributions recorded for @{user.username}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void fetchPayments(true)}
                disabled={refreshingPayments}
                aria-label="Refresh payment records"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshingPayments ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>

              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-zinc-100 p-1">
                {(['all', 'paid', 'pending_upi', 'failed', 'created'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === tab
                        ? 'bg-white text-zinc-950 shadow-sm'
                        : 'text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    {tab === 'created'
                      ? 'Pending'
                      : tab === 'pending_upi'
                        ? 'UPI Review'
                        : tab.charAt(0).toUpperCase() + tab.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search supporter name or payment ID (starts with)..."
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-2 pl-9 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="mt-5 overflow-x-auto">
            {paymentsLoading ? (
              <div className="space-y-2.5">
                {[1, 2, 3, 4].map((row) => (
                  <div key={row} className="h-11 animate-pulse rounded bg-zinc-100" />
                ))}
              </div>
            ) : filteredPayments.length === 0 ? (
              <div className="rounded-lg border border-dashed border-zinc-200 py-12 text-center">
                <p className="text-sm font-medium text-zinc-900">No fund records found</p>
                <p className="mt-1 text-xs text-zinc-500">
                  Share your creator link ({`/${user.username}`}) to receive your first verified contribution.
                </p>
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500">
                    <th className="py-2.5 pr-4">Supporter</th>
                    <th className="py-2.5 px-3">Payment / Ref ID</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-3 text-right">Date</th>
                    <th className="py-2.5 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredPayments.map((payment) => (
                    <tr
                      key={payment._id || payment.razorpayOrderId}
                      className="hover:bg-zinc-50/70 transition-colors"
                    >
                      <td className="py-3 pr-4 align-top">
                        <p className="font-medium text-zinc-950">{payment.supporterName}</p>
                        {payment.supporterMessage && (
                          <p className="mt-0.5 text-xs text-zinc-500 max-w-[220px] truncate">
                            {payment.supporterMessage}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 align-top font-mono text-xs text-zinc-600">
                        {payment.razorpayPaymentId || payment.razorpayOrderId}
                      </td>
                      <td className="py-3 px-3 align-top text-xs font-medium">
                        {payment.status === 'paid' ? (
                          <span className="text-emerald-700">Paid</span>
                        ) : payment.status === 'pending_upi' ? (
                          <div className="space-y-1.5">
                            <span className="block text-amber-700">UPI Review</span>
                            {payment._id && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={resolvingId === payment._id}
                                  onClick={() => void handleResolveUpi(payment._id!, 'confirm')}
                                  className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  disabled={resolvingId === payment._id}
                                  onClick={() => void handleResolveUpi(payment._id!, 'reject')}
                                  className="rounded border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-600 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            )}
                          </div>
                        ) : payment.status === 'failed' ? (
                          <span className="text-red-600">Failed</span>
                        ) : (
                          <span className="text-amber-700">Pending</span>
                        )}
                      </td>
                      <td className="py-3 px-3 align-top text-right font-mono font-medium text-zinc-950 tabular-nums">
                        ₹{payment.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3 align-top text-right font-mono text-xs text-zinc-500 tabular-nums whitespace-nowrap">
                        {new Date(payment.date).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-3 pl-3 align-top text-right">
                        {payment._id && (
                          <button
                            type="button"
                            onClick={() => setPaymentToDelete(payment)}
                            aria-label={`Delete supporter record for ${payment.supporterName}`}
                            title="Delete supporter record"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

      <QrLightboxModal
        open={qrExpanded}
        onClose={() => setQrExpanded(false)}
        title={name || user.name}
        subtitle={upiId.trim() || `@${username || user.username}`}
        amount={
          !upiQrUploadDataUrl &&
          !upiQrImage.trim() &&
          !(!clearUploadedQr && user.upiQrUrl) &&
          isValidUpiId(upiId)
            ? Number(chaiPrice) || 50
            : undefined
        }
        uploadDataUrl={upiQrUploadDataUrl || undefined}
        imageUrl={
          !upiQrUploadDataUrl
            ? upiQrImage.trim() || (!clearUploadedQr ? user.upiQrUrl : undefined) || undefined
            : undefined
        }
        upiConfig={
          !upiQrUploadDataUrl &&
          !upiQrImage.trim() &&
          !(!clearUploadedQr && user.upiQrUrl) &&
          isValidUpiId(upiId)
            ? {
                upiId: upiId.trim(),
                name: name || user.name,
                username: username || user.username,
                amount: Number(chaiPrice) || 50,
              }
            : null
        }
      />

      {deleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          onClick={() => {
            if (!deletingAccount) setDeleteModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl"
          >
            <button
              type="button"
              disabled={deletingAccount}
              onClick={() => setDeleteModalOpen(false)}
              aria-label="Close delete account confirmation"
              className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <h3
              id="delete-account-title"
              className="font-display text-lg font-semibold text-zinc-950 pr-8"
            >
              Delete Patreon Hub account
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600">
              This will permanently delete your creator page (<span className="font-mono text-zinc-900">/{user.username}</span>), profile settings, QR image, and payment history. This action cannot be undone.
            </p>

            <form onSubmit={handleDeleteAccount} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="confirm-delete-username"
                  className="block text-xs font-medium text-zinc-700 mb-1.5"
                >
                  Type <span className="font-mono font-semibold text-zinc-950">{user.username}</span> to confirm
                </label>
                <input
                  id="confirm-delete-username"
                  type="text"
                  autoComplete="off"
                  required
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder={user.username}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 font-mono text-sm text-zinc-950 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-600/20"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={() => setDeleteModalOpen(false)}
                  className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    deletingAccount ||
                    deleteConfirmText.trim().replace(/^@/, '').toLowerCase() !==
                      user.username.toLowerCase()
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {deletingAccount && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{deletingAccount ? 'Deleting...' : 'Permanently delete'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {paymentToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-supporter-title"
          onClick={() => {
            if (!deletingPaymentId) setPaymentToDelete(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl"
          >
            <button
              type="button"
              disabled={Boolean(deletingPaymentId)}
              onClick={() => setPaymentToDelete(null)}
              aria-label="Close delete supporter confirmation"
              className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <h3
              id="delete-supporter-title"
              className="font-display text-lg font-semibold text-zinc-950 pr-8"
            >
              Delete supporter record
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600">
              Remove <span className="font-semibold text-zinc-950">{paymentToDelete.supporterName}</span> (
              <span className="font-mono text-zinc-900">
                ₹{paymentToDelete.amount.toLocaleString('en-IN')}
              </span>
              , ID:{' '}
              <span className="font-mono text-xs text-zinc-800">
                {paymentToDelete.razorpayPaymentId || paymentToDelete.razorpayOrderId}
              </span>
              ) from your support history and public supporter totals?
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={Boolean(deletingPaymentId)}
                onClick={() => setPaymentToDelete(null)}
                className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 disabled:opacity-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingPaymentId)}
                onClick={() => void handleConfirmDeletePayment()}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {deletingPaymentId && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                <span>{deletingPaymentId ? 'Deleting...' : 'Delete record'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
