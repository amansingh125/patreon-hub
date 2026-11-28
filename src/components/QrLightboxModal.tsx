import { ExternalLink, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { ImageWithFallback } from './ImageWithFallback';
import { UpiQrCanvas } from './UpiQrCanvas';

interface QrLightboxModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  amount?: number;
  upiConfig?: {
    upiId: string;
    name: string;
    username: string;
    amount: number;
  } | null;
  imageUrl?: string;
  uploadDataUrl?: string;
  deepLink?: string | null;
}

export function QrLightboxModal({
  open,
  onClose,
  title,
  subtitle,
  amount,
  upiConfig,
  imageUrl,
  uploadDataUrl,
  deepLink,
}: QrLightboxModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !uploadDataUrl || !canvasRef.current) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled || !canvasRef.current) return;
      const ctx = canvasRef.current.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      ctx.drawImage(img, 0, 0, canvasRef.current.width, canvasRef.current.height);
    };
    img.src = uploadDataUrl;
    return () => {
      cancelled = true;
    };
  }, [open, uploadDataUrl]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Enlarged QR code for ${title}`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close enlarged QR code"
          className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <h3 className="font-display text-lg font-semibold text-zinc-950 pr-8">{title}</h3>
        {subtitle && (
          <p className="mt-1 font-mono text-xs text-zinc-600 truncate">{subtitle}</p>
        )}

        <div className="mt-5 flex justify-center">
          <div className="rounded-xl border border-zinc-200 bg-white p-3">
            {upiConfig ? (
              <UpiQrCanvas
                upiId={upiConfig.upiId}
                name={upiConfig.name}
                username={upiConfig.username}
                amount={upiConfig.amount}
                size={300}
                className="border-0"
              />
            ) : uploadDataUrl ? (
              <canvas
                ref={canvasRef}
                width={300}
                height={300}
                aria-label={`Enlarged uploaded QR code for ${title}`}
                className="h-72 w-72 sm:h-[300px] sm:w-[300px] rounded bg-white object-contain"
              />
            ) : imageUrl ? (
              <ImageWithFallback
                src={imageUrl}
                alt={`${title} enlarged UPI QR code`}
                className="h-72 w-72 sm:h-[300px] sm:w-[300px] rounded bg-white object-contain"
              />
            ) : null}
          </div>
        </div>

        {typeof amount === 'number' && amount > 0 && (
          <p className="mt-4 font-mono text-base font-semibold text-zinc-950 tabular-nums">
            Locked Request: ₹{amount.toLocaleString('en-IN')}
          </p>
        )}
        <p className="mt-1 text-xs text-zinc-500">
          Scan with Google Pay, PhonePe, Paytm, or any UPI app.
        </p>

        {deepLink && (
          <a
            href={deepLink}
            className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 transition-colors tabular-nums"
          >
            <span>
              Request ₹{typeof amount === 'number' ? amount.toLocaleString('en-IN') : ''} in UPI App
            </span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}
