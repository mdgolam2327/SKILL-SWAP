import { XCircle } from 'lucide-react';
import { useSound } from '../../hooks/useSound.ts';
import type { Booking } from '../../types/domain.ts';

interface BookingRefundButtonProps {
  booking: Booking;
  disabled?: boolean;
  onCancel: (bookingId: string) => void;
}

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

export function getRefundPreview(booking: Booking): {
  percentage: 100 | 50;
  amount: number;
} {
  const diffMs = new Date(booking.scheduled_at).getTime() - Date.now();
  if (diffMs >= TWO_HOURS_MS) {
    return { percentage: 100, amount: booking.credits_locked };
  }
  return { percentage: 50, amount: Math.floor(booking.credits_locked * 0.5) };
}

export function BookingRefundButton({
  booking,
  disabled = false,
  onCancel,
}: BookingRefundButtonProps) {
  const { play } = useSound();
  const preview = getRefundPreview(booking);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        play('buttonClick');
        onCancel(booking.id);
      }}
      title={`2-Hour Rule: cancelling now grants a ${preview.percentage}% refund (${preview.amount} CR)`}
      className="flex items-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 transition hover:border-[#FF5E00] hover:text-[#FF5E00] disabled:opacity-50"
    >
      <XCircle className="h-3.5 w-3.5" />
      <span>
        Cancel ({preview.percentage}% · {preview.amount} CR refund)
      </span>
    </button>
  );
}
