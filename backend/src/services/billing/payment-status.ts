import { and, inArray, isNull } from 'drizzle-orm';
import { Decimal } from 'decimal.js';
import type { PaymentStatus, StudentPayment } from '@mumtaz/contracts';
import { billingPayments } from '../../db/schema.js';
import type { DbOrTx } from '../../db/client.js';
import { money } from '../../lib/format.js';

export interface ActivePayment {
  paid_amount: string;
  paid_on: string;
}

const keyOf = (studentId: string, period: string) => `${studentId}|${period}`;

/** Pembayaran aktif (belum dibatalkan) untuk pasangan murid × periode, dikunci `murid|periode`. */
export async function activePayments(db: DbOrTx, studentIds: string[], periods: string[]) {
  const rows =
    studentIds.length === 0 || periods.length === 0
      ? []
      : await db
          .select({
            student_id: billingPayments.student_id,
            period: billingPayments.period,
            paid_amount: billingPayments.paid_amount,
            paid_on: billingPayments.paid_on,
          })
          .from(billingPayments)
          .where(
            and(
              inArray(billingPayments.student_id, studentIds),
              inArray(billingPayments.period, periods),
              isNull(billingPayments.cancelled_at),
            ),
          );
  const map = new Map<string, ActivePayment>(rows.map((row) => [keyOf(row.student_id, row.period), row]));
  return { get: (studentId: string, period: string) => map.get(keyOf(studentId, period)) };
}

/** Status lunas satu murid dari total tagihan sekarang dan pembayaran aktifnya (D-30). */
export function paymentOf(totalAmount: string, payment: ActivePayment | undefined): StudentPayment {
  if (!payment) return { status: 'unpaid', paid_amount: null, paid_on: null, outstanding_amount: money(totalAmount) };
  const outstanding = new Decimal(totalAmount).minus(payment.paid_amount);
  return {
    status: outstanding.isZero() ? 'paid' : 'mismatch',
    paid_amount: money(payment.paid_amount),
    paid_on: payment.paid_on,
    outstanding_amount: money(outstanding),
  };
}

/** Agregat keluarga: `paid` bila semua anak lunas, `mismatch` bila ada yang kurang/lebih bayar, selain itu `unpaid`. */
export function familyPayment(payments: StudentPayment[]) {
  const status: PaymentStatus = payments.some((payment) => payment.status === 'mismatch')
    ? 'mismatch'
    : payments.every((payment) => payment.status === 'paid')
      ? 'paid'
      : 'unpaid';
  const paidOn = payments.map((payment) => payment.paid_on).filter((date): date is string => date !== null).sort().at(-1) ?? null;
  return {
    payment_status: status,
    paid_on: paidOn,
    outstanding_amount: money(payments.reduce((sum, payment) => sum.plus(payment.outstanding_amount), new Decimal(0))),
  };
}
