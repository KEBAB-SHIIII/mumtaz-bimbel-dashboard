import { and, eq, isNull } from 'drizzle-orm';
import { Decimal } from 'decimal.js';
import { todayInBusinessTimeZone, type MarkPayrollPaidRequest, type PayrollTutorSummary, type Period } from '@mumtaz/contracts';
import { payrollPayments } from '../db/schema.js';
import { conflict, notFound, validationFailed } from '../lib/http-error.js';
import type { ServiceContext } from './context.js';
import { getPayrollPreview } from './payroll-service.js';

/**
 * Menandai gaji bulanan satu tutor sudah dibayarkan.
 * Menolak tanggal bayar masa depan (422), periode tanpa sesi valid atau sudah lunas (409),
 * serta nominal berubah sejak halaman dimuat (`expected_net_amount`, 409).
 * Pembayaran aktif sebelumnya (pada kasus `mismatch`) di-soft-cancel dalam transaksi agar riwayat tersimpan.
 */
export async function markTutorPayrollPaid(
  ctx: ServiceContext,
  adminId: string,
  tutorId: string,
  input: MarkPayrollPaidRequest,
): Promise<PayrollTutorSummary> {
  if (input.paid_on > todayInBusinessTimeZone(ctx.now())) {
    throw validationFailed([{ field: 'paid_on', message: 'Tanggal bayar tidak boleh di masa depan' }]);
  }

  const preview = await getPayrollPreview(ctx, input.period, { tutorId });
  const tutor = preview.tutors[0];
  if (!tutor) throw notFound('Honor tutor pada periode ini');
  if (tutor.counted_sessions === 0) {
    throw conflict('Belum ada sesi valid yang dapat dibayarkan pada periode ini.');
  }
  if (tutor.payment_status === 'paid') {
    throw conflict('Honor tutor pada periode ini sudah berstatus dibayarkan.');
  }
  if (!new Decimal(tutor.net_amount).equals(input.expected_net_amount)) {
    throw conflict('Total honor tutor berubah sejak halaman dimuat. Muat ulang lalu coba lagi.');
  }

  const now = ctx.now();
  await ctx.db.transaction(async (tx) => {
    await tx
      .update(payrollPayments)
      .set({ cancelled_at: now, cancelled_by: adminId })
      .where(and(eq(payrollPayments.tutor_id, tutorId), eq(payrollPayments.period, input.period), isNull(payrollPayments.cancelled_at)));

    await tx.insert(payrollPayments).values({
      tutor_id: tutorId,
      period: input.period,
      paid_amount: tutor.net_amount,
      paid_on: input.paid_on,
      recorded_by: adminId,
      recorded_at: now,
    });
  });

  const updated = await getPayrollPreview(ctx, input.period, { tutorId });
  const result = updated.tutors[0];
  if (!result) throw notFound('Honor tutor pada periode ini');
  return result;
}

/**
 * Membatalkan status pembayaran gaji bulanan tutor pada periode (soft cancel).
 * Riwayat pembayaran sebelumnya tetap tersimpan untuk jejak audit.
 */
export async function cancelTutorPayrollPayment(
  ctx: ServiceContext,
  adminId: string,
  tutorId: string,
  period: Period,
): Promise<PayrollTutorSummary> {
  const cancelled = await ctx.db
    .update(payrollPayments)
    .set({ cancelled_at: ctx.now(), cancelled_by: adminId })
    .where(and(eq(payrollPayments.tutor_id, tutorId), eq(payrollPayments.period, period), isNull(payrollPayments.cancelled_at)))
    .returning({ id: payrollPayments.id });

  if (cancelled.length === 0) throw notFound('Status pembayaran honor pada periode ini');

  const updated = await getPayrollPreview(ctx, period, { tutorId });
  const result = updated.tutors[0];
  if (!result) throw notFound('Honor tutor pada periode ini');
  return result;
}
