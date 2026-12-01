import type { PaymentStatus } from '@mumtaz/contracts';
import { Chip, type ChipVariant } from '../../components/ui/data-display/chip';
import { TONE_COLOR } from '../../components/ui/data-display/status-badge';
import { formatRupiah, formatShortDate } from '../../lib/format';

/** Label status lunas (D-30): "Lunas · 3 Nov 2026", "Belum lunas", "Kurang bayar Rp30.000" / "Lebih bayar Rp…". */
export function paymentLabel(status: PaymentStatus, paidOn: string | null, outstanding: string): string {
  if (status === 'paid') return paidOn ? `Lunas · ${formatShortDate(paidOn)}` : 'Lunas';
  if (status === 'unpaid') return 'Belum lunas';
  const amount = formatRupiah(outstanding.replace(/^-/, ''));
  return outstanding.startsWith('-') ? `Lebih bayar ${amount}` : `Kurang bayar ${amount}`;
}

export function PaymentBadge({
  status,
  paidOn,
  outstanding,
  variant = 'bold',
}: {
  status: PaymentStatus;
  paidOn: string | null;
  outstanding: string;
  variant?: ChipVariant;
}) {
  const tone = status === 'paid' ? 'success' : status === 'unpaid' ? 'warning' : 'danger';
  return (
    <Chip variant={variant} color={TONE_COLOR[tone]} className="tabular-nums">
      {paymentLabel(status, paidOn, outstanding)}
    </Chip>
  );
}
