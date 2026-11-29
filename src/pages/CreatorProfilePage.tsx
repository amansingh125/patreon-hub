import { AlertCircle, Check, Copy, ExternalLink, HeartHandshake, Loader2, ZoomIn } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { QrLightboxModal } from '../components/QrLightboxModal';
import { buildUpiDeepLink, isValidUpiId, UpiQrCanvas } from '../components/UpiQrCanvas';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, PaymentRecord, PublicCreator } from '../services/api';

const DEFAULT_BANNER = '/src/assets/images/default_creator_banner_1795800309915.jpg';
const DEFAULT_AVATAR = '/src/assets/images/avatar_sample_creator_1795800310204.jpg';

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureResponse {
  error?: {
    description?: string;
    reason?: string;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, handler: (response: RazorpayFailureResponse) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

export function CreatorProfilePage() {
  const { username = '' } = useParams<{ username: string }>();
  const navigate = useNavigate();
  const { health } = useAuth();
  const { showToast } = useToast();

  const [creator, setCreator] = useState<PublicCreator | null>(null);
  const [stats, setStats] = useState({ totalRaised: 0, supportersCount: 0 });
  const [supporters, setSupporters] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState<string | null>(null);

  const [supporterName, setSupporterName] = useState('');
  const [supporterContactOrUpi, setSupporterContactOrUpi] = useState('');
  const [supporterMessage, setSupporterMessage] = useState('');
  const [amount, setAmount] = useState<string>('50');
  const [paying, setPaying] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'razorpay' | 'upi'>('razorpay');
  const [upiCopied, setUpiCopied] = useState(false);
  const [upiSelectedAmount, setUpiSelectedAmount] = useState<number>(50);
  const [qrExpanded, setQrExpanded] = useState(false);
  const [upiReportOpen, setUpiReportOpen] = useState(false);
  const [upiSupporterName, setUpiSupporterName] = useState('');
  const [upiUtrNumber, setUpiUtrNumber] = useState('');
  const [upiNote, setUpiNote] = useState('');
  const [upiSubmitting, setUpiSubmitting] = useState(false);
  const [upiSubmittedMsg, setUpiSubmittedMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      setLoading(true);
      setNotFoundError(null);
      setPaymentError(null);
      setPaymentMethod('razorpay');
      setQrExpanded(false);
      setUpiReportOpen(false);
      setUpiSubmittedMsg(null);
      try {
        const res = await api.getCreatorByUsername(username);
        if (active) {
          setCreator(res.creator);
          setStats(res.stats);
          setSupporters(res.supporters);
          const defaultPrice = res.creator.chaiPrice || 50;
          setAmount(String(defaultPrice));
          setUpiSelectedAmount(defaultPrice);
        }
      } catch (error) {
        if (active) {
          setCreator(null);
          setNotFoundError(
            error instanceof Error ? error.message : 'Creator profile could not be loaded.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    if (username) {
      loadProfile();
    }
    return () => {
      active = false;
    };
  }, [username]);

  useEffect(() => {
    if (!username) return;
    const refreshStatsQuietly = async () => {
      try {
        const res = await api.getCreatorByUsername(username);
        setCreator(res.creator);
        setStats(res.stats);
        setSupporters(res.supporters);
      } catch {
        // Ignore silent background refresh failures
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshStatsQuietly();
      }
    };
    window.addEventListener('focus', refreshStatsQuietly);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', refreshStatsQuietly);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [username]);

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creator) return;
    setPaymentError(null);

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 10) {
      setPaymentError('Please enter a fund amount of at least ₹10.');
      return;
    }

    if (!supporterName.trim()) {
      setPaymentError('Please enter your name so the creator knows who funded them.');
      return;
    }

    if (typeof window.Razorpay !== 'function') {
      setPaymentError('Razorpay checkout script is still loading. Please try again in a moment.');
      return;
    }

    setPaying(true);

    try {
      const order = await api.createRazorpayOrder({
        creatorUsername: creator.username,
        supporterName: supporterName.trim(),
        supporterMessage: supporterMessage.trim(),
        amount: Math.round(parsedAmount),
      });

      const contactOrUpi = supporterContactOrUpi.trim();
      const prefill: Record<string, string> = {
        name: supporterName.trim(),
      };
      if (isValidUpiId(contactOrUpi)) {
        prefill.vpa = contactOrUpi.toLowerCase();
      } else if (/^\+?[0-9]{10,13}$/.test(contactOrUpi)) {
        prefill.contact = contactOrUpi;
      }

      const options: Record<string, unknown> = {
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'Patreon Hub',
        description: `Creator fund for ${order.creatorName}`,
        order_id: order.orderId,
        prefill,
        config: {
          display: {
            blocks: {
              upi: {
                name: 'Pay via UPI Request (No manual typing)',
                instruments: [{ method: 'upi' }],
              },
            },
            sequence: ['block.upi'],
            preferences: {
              show_default_blocks: true,
            },
          },
        },
        theme: {
          color: '#D97706',
        },
        handler: async (response: RazorpaySuccessResponse) => {
          try {
            const verification = await api.verifyRazorpayPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });

            if (verification.verified) {
              setStats((prev) => ({
                totalRaised: prev.totalRaised + verification.payment.amount,
                supportersCount: prev.supportersCount + 1,
              }));
              setSupporters((prev) => [verification.payment, ...prev]);
              showToast('Payment verified! Thank you for funding this creator.', 'success');
              navigate(
                `/payment-success?paymentId=${encodeURIComponent(
                  verification.payment.razorpayPaymentId
                )}`,
                {
                  state: { payment: verification.payment, creator },
                }
              );
            } else {
              setPaymentError('Payment verification failed on the server.');
              showToast('Payment verification failed.', 'error');
            }
          } catch (err) {
            const msg =
              err instanceof Error ? err.message : 'Server could not verify the payment.';
            setPaymentError(msg);
            showToast(msg, 'error');
          } finally {
            setPaying(false);
          }
        },
        modal: {
          ondismiss: async () => {
            await api.markPaymentFailed(order.orderId).catch(() => {});
            setPaying(false);
            showToast('Checkout closed before payment completed.', 'info');
          },
        },
      };

      const razorpay = new window.Razorpay(options);
      razorpay.on('payment.failed', async (failureResp) => {
        await api.markPaymentFailed(order.orderId).catch(() => {});
        const reason =
          failureResp?.error?.description || 'Payment failed in Razorpay checkout.';
        setPaymentError(reason);
        showToast(reason, 'error');
        setPaying(false);
      });

      razorpay.open();
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Unable to initiate payment request.';
      setPaymentError(msg);
      showToast(msg, 'error');
      setPaying(false);
    }
  };

  const handleUpiReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creator) return;
    setUpiSubmitting(true);
    setUpiSubmittedMsg(null);
    try {
      const res = await api.reportUpiPayment({
        creatorUsername: creator.username,
        supporterName: upiSupporterName.trim(),
        supporterMessage: upiNote.trim(),
        amount: upiSelectedAmount,
        utrNumber: upiUtrNumber.trim().toUpperCase(),
      });
      setUpiSubmittedMsg(
        `UPI reference ${res.payment.utrNumber} (₹${res.payment.amount}) submitted! It will appear in Recent Supporters once @${creator.username} confirms receipt.`
      );
      setUpiSupporterName('');
      setUpiUtrNumber('');
      setUpiNote('');
      setUpiReportOpen(false);
      showToast('UPI payment reference submitted for creator confirmation.', 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to submit UPI reference.';
      showToast(msg, 'error');
    } finally {
      setUpiSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="h-52 animate-pulse rounded-2xl border border-zinc-200 bg-zinc-200" />
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 h-64 animate-pulse rounded-xl border border-zinc-200 bg-white" />
          <div className="lg:col-span-5 h-80 animate-pulse rounded-xl border border-zinc-200 bg-white" />
        </div>
      </div>
    );
  }

  if (notFoundError || !creator) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center sm:px-6">
        <h1 className="font-display text-2xl font-bold text-zinc-950">Creator not found</h1>
        <p className="mt-2 text-sm text-zinc-600">{notFoundError}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            to="/"
            className="rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 transition-colors"
          >
            Back to Home
          </Link>
          <Link
            to="/login"
            className="rounded-lg border border-zinc-300 bg-white px-5 py-2.5 text-sm font-medium text-zinc-900 hover:bg-zinc-100 transition-colors"
          >
            Start Creating
          </Link>
        </div>
      </div>
    );
  }

  const basePrice = creator.chaiPrice || 50;
  const fundTiers = [
    { label: 'Starter', amount: basePrice },
    { label: 'Supporter', amount: basePrice * 2 },
    { label: 'Boost', amount: basePrice * 5 },
    { label: 'Patron', amount: basePrice * 10 },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      {/* Cover & Identity Header */}
      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
        <div className="h-44 sm:h-56 w-full overflow-hidden bg-zinc-100">
          <ImageWithFallback
            src={creator.coverImage || DEFAULT_BANNER}
            alt={`${creator.name} cover banner`}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="px-6 pb-6 sm:px-8">
          <div className="-mt-12 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-end gap-4">
              <ImageWithFallback
                src={creator.profileImage || DEFAULT_AVATAR}
                alt={`${creator.name} avatar`}
                className="h-24 w-24 rounded-2xl border-4 border-white bg-white object-cover shadow-sm shrink-0"
              />
              <div className="pb-1">
                <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
                  {creator.name}
                </h1>
                <p className="text-sm text-zinc-500 font-mono">@{creator.username}</p>
              </div>
            </div>

            <div className="flex items-center gap-6 text-sm text-zinc-600 tabular-nums sm:pb-1">
              <span>
                <strong className="font-mono text-zinc-950">
                  ₹{stats.totalRaised.toLocaleString('en-IN')}
                </strong>{' '}
                funded
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-mono text-zinc-950">{stats.supportersCount}</strong>{' '}
                supporters
              </span>
            </div>
          </div>

          {creator.tagline && (
            <p className="mt-5 text-base font-medium text-zinc-900">{creator.tagline}</p>
          )}
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-600">
            {creator.bio ||
              `Fund ${creator.name}'s independent projects on Patreon Hub with instant preset payment requests or locked UPI QR codes.`}
          </p>
        </div>
      </div>

      {/* Funding Card & Recent Supporters */}
      <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-start">
        {/* Recent Supporters Wall */}
        <section className="order-2 lg:order-1 lg:col-span-7 rounded-xl border border-zinc-200 bg-white p-6">
          <h2 className="font-display text-lg font-semibold text-zinc-950">
            Recent Supporters
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            Verified contributions funding @{creator.username}.
          </p>

          {supporters.length === 0 ? (
            <div className="mt-6 rounded-lg border border-dashed border-zinc-200 py-12 text-center">
              <HeartHandshake className="mx-auto h-6 w-6 text-amber-700/70" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-zinc-900">No supporters yet</p>
              <p className="mt-1 text-xs text-zinc-500">
                Be the first fan to fund {creator.name}&apos;s work.
              </p>
            </div>
          ) : (
            <ul className="mt-6 divide-y divide-zinc-100">
              {supporters.map((item) => (
                <li
                  key={item._id || item.razorpayPaymentId}
                  className="py-4 first:pt-0 last:pb-0"
                >
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="text-sm font-semibold text-zinc-950">{item.supporterName}</p>
                    <p className="font-mono text-sm font-semibold text-amber-700 tabular-nums shrink-0">
                      ₹{item.amount.toLocaleString('en-IN')}
                    </p>
                  </div>
                  {item.supporterMessage && (
                    <p className="mt-1.5 text-sm text-zinc-600 leading-relaxed">
                      {item.supporterMessage}
                    </p>
                  )}
                  <p className="mt-1.5 text-xs text-zinc-400 font-mono tabular-nums">
                    {new Date(item.date).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}{' '}
                    · {item.razorpayPaymentId}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Funding Card: Payment Request (Razorpay) & Direct UPI / QR */}
        <section className="order-1 lg:order-2 lg:col-span-5 rounded-xl border border-zinc-200 bg-white p-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-zinc-950">
              Fund {creator.name}
            </h2>
            <p className="mt-0.5 text-sm text-zinc-600">
              Select a fund amount to generate an instant payment request—no manual typing on your phone.
            </p>
          </div>

          {(creator.upiId || creator.upiQrUrl) && (
            <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-1">
              <button
                type="button"
                onClick={() => setPaymentMethod('razorpay')}
                className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  paymentMethod === 'razorpay'
                    ? 'bg-white text-zinc-950 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                Payment Request
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('upi')}
                className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  paymentMethod === 'upi'
                    ? 'bg-white text-zinc-950 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                UPI QR Code
              </button>
            </div>
          )}

          {paymentMethod === 'upi' && (creator.upiId || creator.upiQrUrl) ? (
            <div className="mt-5 space-y-5">
              <div>
                <span className="block text-xs font-medium text-zinc-700 mb-2">
                  Select Fund Amount (Fixed)
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {fundTiers.map((tier) => {
                    const isSelected = upiSelectedAmount === tier.amount;
                    return (
                      <button
                        key={tier.label}
                        type="button"
                        onClick={() => setUpiSelectedAmount(tier.amount)}
                        className={`rounded-lg border px-2.5 py-2 text-center text-xs font-medium transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-amber-600 bg-amber-50 text-amber-900'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-300'
                        }`}
                      >
                        <span className="block font-mono font-semibold tabular-nums">
                          ₹{tier.amount.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[11px] text-zinc-500">{tier.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col items-center rounded-xl border border-zinc-200 bg-zinc-50 p-5 text-center">
                {creator.upiId && isValidUpiId(creator.upiId) ? (
                  <button
                    type="button"
                    onClick={() => setQrExpanded(true)}
                    aria-label="Click to enlarge UPI QR code"
                    className="group relative rounded-xl p-1 transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 cursor-zoom-in"
                  >
                    <UpiQrCanvas
                      upiId={creator.upiId}
                      name={creator.name}
                      username={creator.username}
                      amount={upiSelectedAmount}
                      size={196}
                    />
                    <span className="mt-2 inline-flex items-center justify-center gap-1 text-xs font-medium text-amber-700 group-hover:text-amber-800">
                      <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Click QR to enlarge</span>
                    </span>
                  </button>
                ) : creator.upiQrUrl ? (
                  <button
                    type="button"
                    onClick={() => setQrExpanded(true)}
                    aria-label="Click to enlarge UPI QR code"
                    className="group relative flex flex-col items-center rounded-xl p-1 transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 cursor-zoom-in"
                  >
                    <ImageWithFallback
                      src={creator.upiQrUrl}
                      alt={`${creator.name} UPI payment QR code`}
                      className="h-48 w-48 rounded-lg border border-zinc-200 bg-white object-contain p-2"
                    />
                    <span className="mt-2 inline-flex items-center justify-center gap-1 text-xs font-medium text-amber-700 group-hover:text-amber-800">
                      <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Click QR to enlarge</span>
                    </span>
                  </button>
                ) : null}

                <p className="mt-3 font-mono text-sm font-semibold text-zinc-950 tabular-nums">
                  Locked Request: ₹{upiSelectedAmount.toLocaleString('en-IN')}
                </p>
                <p className="mt-1 text-xs text-zinc-600">
                  {creator.upiId && isValidUpiId(creator.upiId)
                    ? 'Scan with GPay, PhonePe, or Paytm—amount is pre-filled automatically'
                    : 'Scan with Google Pay, PhonePe, Paytm, or any UPI app'}
                </p>

                {creator.upiId && (
                  <div className="mt-3 flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2">
                    <span className="truncate font-mono text-xs text-zinc-900">
                      {creator.upiId}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(creator.upiId || '');
                          setUpiCopied(true);
                          showToast('UPI ID copied to clipboard.', 'success');
                          setTimeout(() => setUpiCopied(false), 2000);
                        } catch {
                          showToast('Could not copy UPI ID automatically.', 'error');
                        }
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {upiCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy UPI</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {(() => {
                  const link = creator.upiId
                    ? buildUpiDeepLink({
                        upiId: creator.upiId,
                        name: creator.name,
                        username: creator.username,
                        amount: upiSelectedAmount,
                        txnRef: `PH${upiSelectedAmount}${creator.username.slice(0, 6).toUpperCase()}`,
                      })
                    : null;
                  if (!link) return null;
                  return (
                    <a
                      href={link}
                      className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 transition-colors tabular-nums"
                    >
                      <span>
                        Request ₹{upiSelectedAmount.toLocaleString('en-IN')} in UPI App
                      </span>
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </a>
                  );
                })()}
              </div>

              <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-zinc-800">
                    Already paid via UPI app?
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setUpiReportOpen((prev) => !prev);
                      setUpiSubmittedMsg(null);
                    }}
                    className="text-xs font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
                  >
                    {upiReportOpen ? 'Hide form' : 'Submit Ref / UTR'}
                  </button>
                </div>

                {upiSubmittedMsg && (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-900 leading-relaxed">
                    {upiSubmittedMsg}
                  </p>
                )}

                {upiReportOpen && (
                  <form onSubmit={handleUpiReportSubmit} className="space-y-3 pt-1">
                    <div>
                      <label
                        htmlFor="upi-supporter-name"
                        className="block text-[11px] font-medium text-zinc-700 mb-1"
                      >
                        Your Name
                      </label>
                      <input
                        id="upi-supporter-name"
                        type="text"
                        required
                        maxLength={80}
                        value={upiSupporterName}
                        onChange={(e) => setUpiSupporterName(e.target.value)}
                        placeholder="Aarav Sharma"
                        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-950 focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="upi-utr-number"
                        className="block text-[11px] font-medium text-zinc-700 mb-1"
                      >
                        UPI Reference / UTR Number (12 digits)
                      </label>
                      <input
                        id="upi-utr-number"
                        type="text"
                        required
                        minLength={8}
                        maxLength={35}
                        value={upiUtrNumber}
                        onChange={(e) => setUpiUtrNumber(e.target.value.toUpperCase())}
                        placeholder="433412345678"
                        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-zinc-950 focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="upi-note"
                        className="block text-[11px] font-medium text-zinc-700 mb-1"
                      >
                        Note (optional)
                      </label>
                      <input
                        id="upi-note"
                        type="text"
                        maxLength={280}
                        value={upiNote}
                        onChange={(e) => setUpiNote(e.target.value)}
                        placeholder="Sent via GPay / PhonePe"
                        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-950 focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={upiSubmitting}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {upiSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                      <span>
                        {upiSubmitting
                          ? 'Submitting...'
                          : `Submit ₹${upiSelectedAmount.toLocaleString('en-IN')} UPI Reference`}
                      </span>
                    </button>
                  </form>
                )}
              </div>

              <p className="text-xs leading-relaxed text-zinc-500">
                Use <strong>Payment Request</strong> (Razorpay) for instant automatic verification, or submit your UTR above after paying by UPI QR so the creator can confirm it.
              </p>
            </div>
          ) : (
            <>
              {health && !health.razorpayConfigured && (
                <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-zinc-800 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>
                    Razorpay test keys (<code className="font-mono">RAZORPAY_KEY_ID</code> &{' '}
                    <code className="font-mono">RAZORPAY_KEY_SECRET</code>) must be configured in server secrets before live test checkout can open.
                  </span>
                </div>
              )}

              {paymentError && (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 flex items-start gap-2"
                >
                  <AlertCircle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{paymentError}</span>
                </div>
              )}

              <form onSubmit={handleSupportSubmit} className="mt-5 space-y-4">
                <div>
                  <span className="block text-xs font-medium text-zinc-700 mb-2">
                    Select Preset Fund Tier
                  </span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {fundTiers.map((tier) => {
                      const isSelected = Number(amount) === tier.amount;
                      return (
                        <button
                          key={tier.label}
                          type="button"
                          onClick={() => setAmount(String(tier.amount))}
                          className={`rounded-lg border px-2.5 py-2 text-center text-xs font-medium transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-amber-600 bg-amber-50 text-amber-900'
                              : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-300'
                          }`}
                        >
                          <span className="block font-mono font-semibold tabular-nums">
                            ₹{tier.amount.toLocaleString('en-IN')}
                          </span>
                          <span className="text-[11px] text-zinc-500">{tier.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="support-amount"
                    className="block text-xs font-medium text-zinc-700 mb-1.5"
                  >
                    Fund Amount (₹ INR)
                  </label>
                  <input
                    id="support-amount"
                    type="number"
                    required
                    min={10}
                    max={100000}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-sm text-zinc-950 tabular-nums focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="supporter-name"
                    className="block text-xs font-medium text-zinc-700 mb-1.5"
                  >
                    Your Name
                  </label>
                  <input
                    id="supporter-name"
                    type="text"
                    required
                    maxLength={80}
                    value={supporterName}
                    onChange={(e) => setSupporterName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="supporter-upi-phone"
                    className="block text-xs font-medium text-zinc-700 mb-1.5"
                  >
                    Your UPI ID or Mobile (optional, sends request to phone)
                  </label>
                  <input
                    id="supporter-upi-phone"
                    type="text"
                    maxLength={80}
                    value={supporterContactOrUpi}
                    onChange={(e) => setSupporterContactOrUpi(e.target.value)}
                    placeholder="yourname@okicici or 9876543210"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-sm text-zinc-950 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="supporter-message"
                    className="block text-xs font-medium text-zinc-700 mb-1.5"
                  >
                    Note for {creator.name} (optional)
                  </label>
                  <textarea
                    id="supporter-message"
                    rows={2}
                    maxLength={280}
                    value={supporterMessage}
                    onChange={(e) => setSupporterMessage(e.target.value)}
                    placeholder="Keep building great work!"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={paying}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-5 py-3 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2"
                >
                  {paying && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span className="tabular-nums">
                    {paying
                      ? 'Generating Payment Request...'
                      : `Send ₹${Number(amount) > 0 ? Math.round(Number(amount)).toLocaleString('en-IN') : 0} Payment Request`}
                  </span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      <QrLightboxModal
        open={qrExpanded}
        onClose={() => setQrExpanded(false)}
        title={`Fund ${creator.name}`}
        subtitle={creator.upiId || `@${creator.username}`}
        amount={upiSelectedAmount}
        upiConfig={
          creator.upiId && isValidUpiId(creator.upiId)
            ? {
                upiId: creator.upiId,
                name: creator.name,
                username: creator.username,
                amount: upiSelectedAmount,
              }
            : null
        }
        imageUrl={creator.upiQrUrl || undefined}
        deepLink={
          creator.upiId
            ? buildUpiDeepLink({
                upiId: creator.upiId,
                name: creator.name,
                username: creator.username,
                amount: upiSelectedAmount,
                txnRef: `PH${upiSelectedAmount}${creator.username.slice(0, 6).toUpperCase()}`,
              })
            : null
        }
      />
    </div>
  );
}
