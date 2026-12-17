import type { PaymentStatus, PayrollPaymentStatus, SessionPayment } from '@mumtaz/contracts';
import { Chip, type ChipVariant } from '../../components/ui/data-display/chip';
import { TONE_COLOR } from '../../components/ui/data-display/status-badge';
import { formatRupiah, formatShortDate } from '../../lib/format';

function mismatchLabel(outstanding: string): string {
  const amount = formatRupiah(outstanding.replace(/^-/, ''));
  return outstanding.startsWith('-') ? `Lebih bayar ${amount}` : `Kurang bayar ${amount}`;
}

/** Label status lunas agregat: "Lunas · 3 Nov 2026", "1/6 lunas", "Belum lunas", "Kurang bayar ...". */
export function paymentLabel(
  status: PaymentStatus,
  paidOn: string | null,
  outstanding: string,
  paidSessions?: number,
  totalSessions?: number,
): string {
  if (status === 'paid') return paidOn ? `Lunas · ${formatShortDate(paidOn)}` : 'Lunas';
  if (status === 'unpaid') return 'Belum lunas';
  if (status === 'partial') {
    return paidSessions !== undefined && totalSessions ? `${paidSessions}/${totalSessions} lunas` : 'Sebagian lunas';
  }
  return mismatchLabel(outstanding);
}

export function PaymentBadge({
  status,
  paidOn,
  outstanding,
  paidSessions,
  totalSessions,
  variant = 'bold',
}: {
  status: PaymentStatus;
  paidOn: string | null;
  outstanding: string;
  paidSessions?: number;
  totalSessions?: number;
  variant?: ChipVariant;
}) {
  const color = status === 'partial' ? 'blue' : TONE_COLOR[status === 'paid' ? 'success' : status === 'unpaid' ? 'warning' : 'danger'];
  return (
    <Chip variant={variant} color={color} className="tabular-nums">
      {paymentLabel(status, paidOn, outstanding, paidSessions, totalSessions)}
    </Chip>
  );
}

/** Label status pelunasan satu sesi. */
export function sessionPaymentLabel(payment: SessionPayment): string {
  if (payment.status === 'paid') return payment.paid_on ? `Lunas · ${formatShortDate(payment.paid_on)}` : 'Lunas';
  if (payment.status === 'unpaid') return 'Belum lunas';
  return mismatchLabel(payment.outstanding_amount);
}

export function SessionPaymentBadge({ payment, variant = 'caption' }: { payment: SessionPayment; variant?: ChipVariant }) {
  const tone = payment.status === 'paid' ? 'success' : payment.status === 'unpaid' ? 'warning' : 'danger';
  return (
    <Chip variant={variant} color={TONE_COLOR[tone]} className="tabular-nums">
      {sessionPaymentLabel(payment)}
    </Chip>
  );
}

/** Label status pembayaran gaji bulanan tutor: "Belum dibayarkan", "Sudah dibayarkan · 2 Nov 2026", "Kurang bayar ...". */
export function payrollPaymentLabel(
  status: PayrollPaymentStatus,
  paidOn: string | null,
  outstanding?: string,
): string {
  if (status === 'paid') return paidOn ? `Sudah dibayarkan · ${formatShortDate(paidOn)}` : 'Sudah dibayarkan';
  if (status === 'unpaid') return 'Belum dibayarkan';
  return outstanding ? mismatchLabel(outstanding) : 'Perlu pembaruan pembayaran';
}

export function PayrollPaymentBadge({
  status,
  paidOn,
  outstanding,
  variant = 'caption',
}: {
  status: PayrollPaymentStatus;
  paidOn: string | null;
  outstanding?: string | undefined;
  variant?: ChipVariant;
}) {
  const tone = status === 'paid' ? 'success' : status === 'unpaid' ? 'warning' : 'danger';
  return (
    <Chip variant={variant} color={TONE_COLOR[tone]} className="tabular-nums">
      {payrollPaymentLabel(status, paidOn, outstanding)}
    </Chip>
  );
}
