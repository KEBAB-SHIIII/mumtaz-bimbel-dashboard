import { and, eq, inArray, isNull } from 'drizzle-orm';
import { Decimal } from 'decimal.js';
import { todayInBusinessTimeZone, type MarkFamilyPaidRequest, type Period } from '@mumtaz/contracts';
import { billingPayments } from '../../db/schema.js';
import { conflict, notFound, validationFailed } from '../../lib/http-error.js';
import type { ServiceContext } from '../context.js';
import { getFamilyBilling } from './billing-service.js';

/**
 * Tandai lunas seluruh anak satu keluarga pada periode (D-30). Anak yang belum lunas atau kurang/lebih bayar
 * mendapat baris pembayaran baru dengan `paid_amount` = total tagihannya sekarang (baris aktif lama dibatalkan,
 * bukan dihapus); anak yang sudah lunas tidak disentuh. `expected_total_amount` menolak data usang (409).
 */
export async function markFamilyPaid(ctx: ServiceContext, adminId: string, familyId: string, input: MarkFamilyPaidRequest) {
  if (input.paid_on > todayInBusinessTimeZone(ctx.now())) {
    throw validationFailed([{ field: 'paid_on', message: 'Tanggal bayar tidak boleh di masa depan' }]);
  }
  const family = await getFamilyBilling(ctx, familyId, input.period);
  if (!new Decimal(family.total_amount).equals(input.expected_total_amount)) {
    throw conflict('Tagihan berubah sejak halaman dimuat. Muat ulang lalu coba lagi.');
  }
  const targets = family.students.filter((student) => student.payment.status !== 'paid');
  if (targets.length > 0) {
    const now = ctx.now();
    await ctx.db.transaction(async (tx) => {
      await tx
        .update(billingPayments)
        .set({ cancelled_at: now, cancelled_by: adminId })
        .where(
          and(
            inArray(billingPayments.student_id, targets.map((student) => student.student_id)),
            eq(billingPayments.period, input.period),
            isNull(billingPayments.cancelled_at),
          ),
        );
      await tx.insert(billingPayments).values(
        targets.map((student) => ({
          student_id: student.student_id,
          period: input.period,
          paid_amount: student.total_amount,
          paid_on: input.paid_on,
          recorded_by: adminId,
          recorded_at: now,
        })),
      );
    });
  }
  return getFamilyBilling(ctx, familyId, input.period);
}

/** Batalkan status lunas keluarga pada periode: baris aktif diberi `cancelled_at` (riwayat tetap ada). */
export async function cancelFamilyPayment(ctx: ServiceContext, adminId: string, familyId: string, period: Period) {
  const family = await getFamilyBilling(ctx, familyId, period);
  const cancelled = await ctx.db
    .update(billingPayments)
    .set({ cancelled_at: ctx.now(), cancelled_by: adminId })
    .where(
      and(
        inArray(billingPayments.student_id, family.students.map((student) => student.student_id)),
        eq(billingPayments.period, period),
        isNull(billingPayments.cancelled_at),
      ),
    )
    .returning({ id: billingPayments.id });
  if (cancelled.length === 0) throw notFound('Status lunas keluarga pada periode ini');
  return getFamilyBilling(ctx, familyId, period);
}
