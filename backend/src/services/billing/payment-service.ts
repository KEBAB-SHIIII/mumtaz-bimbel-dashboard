import { and, inArray, isNull } from 'drizzle-orm';
import { Decimal } from 'decimal.js';
import { todayInBusinessTimeZone, type MarkFamilyPaidRequest, type Period } from '@mumtaz/contracts';
import { sessionPayments } from '../../db/schema.js';
import { conflict, notFound, validationFailed } from '../../lib/http-error.js';
import type { ServiceContext } from '../context.js';
import { getFamilyBilling } from './billing-service.js';

/**
 * Tandai lunas sesi terpilih milik satu keluarga pada periode.
 * Sesi yang dipilih harus milik keluarga pada periode tersebut dan belum berstatus `paid`.
 * Jika ada pembayaran lama yang `mismatch`, baris aktif lama di-soft-cancel sebelum menyisipkan
 * baris baru sebesar `line.amount` terbaru. `expected_amount` menolak data usang (409).
 */
export async function markFamilyPaid(ctx: ServiceContext, adminId: string, familyId: string, input: MarkFamilyPaidRequest) {
  if (input.paid_on > todayInBusinessTimeZone(ctx.now())) {
    throw validationFailed([{ field: 'paid_on', message: 'Tanggal bayar tidak boleh di masa depan' }]);
  }

  const family = await getFamilyBilling(ctx, familyId, input.period);
  const lineById = new Map(
    family.students.flatMap((student) => student.lines.map((line) => [line.session_id, line] as const)),
  );

  const targets = input.session_ids.map((id) => {
    const line = lineById.get(id);
    if (!line) throw notFound('Sesi tagihan pada keluarga dan periode ini');
    return line;
  });

  if (targets.some((line) => line.payment.status === 'paid')) {
    throw conflict('Sebagian sesi yang dipilih sudah berstatus lunas. Muat ulang lalu coba lagi.');
  }

  const targetTotal = targets.reduce((sum, line) => sum.plus(line.amount), new Decimal(0));
  if (!targetTotal.equals(input.expected_amount)) {
    throw conflict('Tagihan berubah sejak halaman dimuat. Muat ulang lalu coba lagi.');
  }

  const now = ctx.now();
  await ctx.db.transaction(async (tx) => {
    await tx
      .update(sessionPayments)
      .set({ cancelled_at: now, cancelled_by: adminId })
      .where(and(inArray(sessionPayments.lesson_session_id, input.session_ids), isNull(sessionPayments.cancelled_at)));

    await tx.insert(sessionPayments).values(
      targets.map((line) => ({
        lesson_session_id: line.session_id,
        paid_amount: line.amount,
        paid_on: input.paid_on,
        recorded_by: adminId,
        recorded_at: now,
      })),
    );
  });

  return getFamilyBilling(ctx, familyId, input.period);
}

/**
 * Batalkan status lunas satu sesi atau seluruh sesi keluarga pada periode.
 * Baris aktif diberi `cancelled_at` & `cancelled_by` agar riwayat tetap tersimpan.
 */
export async function cancelFamilyPayment(
  ctx: ServiceContext,
  adminId: string,
  familyId: string,
  period: Period,
  sessionId?: string,
) {
  const family = await getFamilyBilling(ctx, familyId, period);
  const familySessionIds = family.students.flatMap((student) => student.lines.map((line) => line.session_id));

  let targetIds: string[];
  if (sessionId) {
    if (!familySessionIds.includes(sessionId)) {
      throw notFound('Sesi tagihan pada keluarga dan periode ini');
    }
    targetIds = [sessionId];
  } else {
    targetIds = familySessionIds;
  }

  if (targetIds.length === 0) throw notFound('Status lunas pada periode ini');

  const cancelled = await ctx.db
    .update(sessionPayments)
    .set({ cancelled_at: ctx.now(), cancelled_by: adminId })
    .where(and(inArray(sessionPayments.lesson_session_id, targetIds), isNull(sessionPayments.cancelled_at)))
    .returning({ id: sessionPayments.id });

  if (cancelled.length === 0) throw notFound('Status lunas pada periode ini');
  return getFamilyBilling(ctx, familyId, period);
}
