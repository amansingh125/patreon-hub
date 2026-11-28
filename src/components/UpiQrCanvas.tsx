import QRCode from 'qrcode';
import { useEffect, useMemo, useRef } from 'react';

const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/;

export function isValidUpiId(upiId: string): boolean {
  return UPI_ID_REGEX.test(upiId.trim());
}

export function extractUpiIdFromPayload(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed.toLowerCase().startsWith('upi://')) return null;
  try {
    const parsed = new URL(trimmed);
    const pa = (parsed.searchParams.get('pa') || '').trim().toLowerCase();
    return isValidUpiId(pa) ? pa : null;
  } catch {
    return null;
  }
}

export function buildUpiDeepLink(params: {
  upiId: string;
  name: string;
  username: string;
  amount: number;
  txnRef?: string;
}): string | null {
  const cleanedUpi = params.upiId.trim().toLowerCase();
  if (!isValidUpiId(cleanedUpi)) return null;

  const validAmount =
    Number.isFinite(params.amount) && params.amount >= 10 ? Math.round(params.amount) : 50;
  const fixedAmount = validAmount.toFixed(2);

  const query = new URLSearchParams({
    pa: cleanedUpi,
    pn: params.name.trim() || params.username,
    am: fixedAmount,
    mam: fixedAmount,
    cu: 'INR',
    tn: `Fund for @${params.username}`,
  });

  if (params.txnRef) {
    query.set('tr', params.txnRef);
  }

  return `upi://pay?${query.toString()}`;
}

interface UpiQrCanvasProps {
  upiId: string;
  name: string;
  username: string;
  amount: number;
  size?: number;
  className?: string;
}

export function UpiQrCanvas({
  upiId,
  name,
  username,
  amount,
  size = 192,
  className = '',
}: UpiQrCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const txnRef = useMemo(
    () => `PH${Math.round(amount)}${Date.now().toString(36).toUpperCase()}`,
    [upiId, amount]
  );
  const deepLink = buildUpiDeepLink({ upiId, name, username, amount, txnRef });

  useEffect(() => {
    if (!deepLink || !canvasRef.current) return;
    QRCode.toCanvas(
      canvasRef.current,
      deepLink,
      {
        width: size,
        margin: 2,
        color: {
          dark: '#09090B',
          light: '#FFFFFF',
        },
      },
      () => {
        // Rendered cleanly onto canvas
      }
    );
  }, [deepLink, size]);

  if (!deepLink) return null;

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      aria-label={`Amount-locked UPI QR code for ₹${Math.round(amount)} to ${upiId}`}
      className={`rounded-lg border border-zinc-200 bg-white ${className}`}
    />
  );
}
