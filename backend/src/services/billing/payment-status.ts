import { and, inArray, isNull } from 'drizzle-orm';
import { Decimal } from 'decimal.js';
import type { PaymentStatus, SessionPayment, StudentPayment } from '@mumtaz/contracts';
import { sessionPayments } from '../../db/schema.js';
import type { DbOrTx } from '../../db/client.js';
import { money } from '../../lib/format.js';

export interface ActiveSessionPayment {
  paid_amount: string;
  paid_on: string;
}

/** Pembayaran aktif (belum dibatalkan) untuk daftar `lesson_session_id`. */
export async function activeSessionPayments(db: DbOrTx, sessionIds: string[]) {
  const rows =
    sessionIds.length === 0
      ? []
      : await db
          .select({
            lesson_session_id: sessionPayments.lesson_session_id,
            paid_amount: sessionPayments.paid_amount,
            paid_on: sessionPayments.paid_on,
          })
          .from(sessionPayments)
          .where(and(inArray(sessionPayments.lesson_session_id, sessionIds), isNull(sessionPayments.cancelled_at)));
  const map = new Map<string, ActiveSessionPayment>(rows.map((row) => [row.lesson_session_id, row]));
  return { get: (sessionId: string) => map.get(sessionId) };
}

/** Status lunas satu sesi dari nominal tagihan sekarang dan pembayaran aktifnya. */
export function sessionPaymentOf(lineAmount: string, payment: ActiveSessionPayment | undefined): SessionPayment {
  if (!payment) {
    return {
      status: 'unpaid',
      paid_amount: null,
      paid_on: null,
      outstanding_amount: money(lineAmount),
    };
  }
  const outstanding = new Decimal(lineAmount).minus(payment.paid_amount);
  return {
    status: outstanding.isZero() ? 'paid' : 'mismatch',
    paid_amount: money(payment.paid_amount),
    paid_on: payment.paid_on,
    outstanding_amount: money(outstanding),
  };
}

/**
 * Agregat status lunas untuk satu murid, satu keluarga, atau satu bulan tagihan:
 * - `mismatch`: ada minimal satu sesi yang nominalnya berubah setelah ditandai lunas
 * - `paid`: seluruh sesi berstatus lunas
 * - `partial`: sebagian sesi sudah lunas dan ada sesi belum lunas
 * - `unpaid`: belum ada sesi yang ditandai lunas
 */
export function aggregatePayments(payments: readonly SessionPayment[]): StudentPayment {
  const hasMismatch = payments.some((payment) => payment.status === 'mismatch');
  const hasPaid = payments.some((payment) => payment.status === 'paid');
  const allPaid = payments.length > 0 && payments.every((payment) => payment.status === 'paid');
  const status: PaymentStatus = hasMismatch ? 'mismatch' : allPaid ? 'paid' : hasPaid ? 'partial' : 'unpaid';
  const paidSessions = payments.filter((payment) => payment.status === 'paid').length;
  const paidAmount = payments.reduce((sum, payment) => sum.plus(payment.paid_amount ?? 0), new Decimal(0));
  const outstandingAmount = payments.reduce((sum, payment) => sum.plus(payment.outstanding_amount), new Decimal(0));
  const paidOn =
    payments
      .map((payment) => payment.paid_on)
      .filter((date): date is string => date !== null)
      .sort()
      .at(-1) ?? null;

  return {
    status,
    paid_sessions: paidSessions,
    paid_amount: money(paidAmount),
    paid_on: paidOn,
    outstanding_amount: money(outstandingAmount),
  };
}
