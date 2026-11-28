import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { api, PaymentRecord } from '../services/api';

interface LocationState {
  payment?: PaymentRecord;
}

export function PaymentSuccessPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const state = (location.state as LocationState) || {};
  const paymentIdQuery = searchParams.get('paymentId') || '';

  const [payment, setPayment] = useState<PaymentRecord | null>(state.payment || null);
  const [loading, setLoading] = useState(!state.payment && Boolean(paymentIdQuery));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (payment || !paymentIdQuery) return;
    let active = true;
    async function loadReceipt() {
      setLoading(true);
      try {
        const res = await api.getPaymentReceipt(paymentIdQuery);
        if (active) setPayment(res.payment);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Verified payment receipt could not be found.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadReceipt();
    return () => {
      active = false;
    };
  }, [payment, paymentIdQuery]);

  if (loading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24 text-center sm:px-6">
        <div className="h-64 animate-pulse rounded-2xl border border-zinc-200 bg-white" />
      </div>
    );
  }

  if (error || !payment) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24 sm:px-6">
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-amber-700" aria-hidden="true" />
          <h1 className="mt-4 font-display text-2xl font-bold text-zinc-950">
            No verified receipt found
          </h1>
          <p className="mt-2 text-sm text-zinc-600">
            {error || 'Complete a Razorpay payment on a creator page to view a verified receipt.'}
          </p>
          <div className="mt-6">
            <Link
              to="/"
              className="inline-flex rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 transition-colors"
            >
              Return Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-16 sm:px-6">
      <div className="rounded-2xl border border-zinc-200 bg-white p-8">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="h-7 w-7 text-emerald-700 shrink-0" aria-hidden="true" />
          <div>
            <p className="text-xs font-medium text-emerald-700">Payment Verified</p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950">
              Thank you, {payment.supporterName}
            </h1>
          </div>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-zinc-600">
          Your contribution has been verified with Razorpay and saved to{' '}
          <span className="font-mono text-zinc-900">@{payment.creatorUsername}</span>&apos;s supporter ledger.
        </p>

        <dl className="mt-6 divide-y divide-zinc-100 border-y border-zinc-200 text-sm">
          <div className="flex items-center justify-between py-3">
            <dt className="text-zinc-500">Creator</dt>
            <dd className="font-mono font-medium text-zinc-950">@{payment.creatorUsername}</dd>
          </div>
          <div className="flex items-center justify-between py-3">
            <dt className="text-zinc-500">Amount Paid</dt>
            <dd className="font-mono font-semibold text-zinc-950 tabular-nums">
              ₹{payment.amount.toLocaleString('en-IN')}
            </dd>
          </div>
          <div className="flex items-center justify-between py-3">
            <dt className="text-zinc-500">Razorpay Payment ID</dt>
            <dd className="font-mono text-xs text-zinc-800">{payment.razorpayPaymentId}</dd>
          </div>
          <div className="flex items-center justify-between py-3">
            <dt className="text-zinc-500">Order ID</dt>
            <dd className="font-mono text-xs text-zinc-800">{payment.razorpayOrderId}</dd>
          </div>
          <div className="flex items-center justify-between py-3">
            <dt className="text-zinc-500">Status</dt>
            <dd className="font-medium text-emerald-700 capitalize">{payment.status}</dd>
          </div>
        </dl>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <Link
            to={`/${payment.creatorUsername}`}
            className="flex-1 rounded-lg bg-amber-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-amber-700 transition-colors"
          >
            Back to @{payment.creatorUsername}
          </Link>
          <Link
            to="/"
            className="flex-1 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-center text-sm font-medium text-zinc-900 hover:bg-zinc-100 transition-colors"
          >
            Explore Creators
          </Link>
        </div>
      </div>
    </div>
  );
}
