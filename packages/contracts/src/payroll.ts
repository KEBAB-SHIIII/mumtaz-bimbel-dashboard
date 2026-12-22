import { z } from 'zod';
import { signedMoneyStringSchema } from './billing.js';
import { isoDateSchema, moneyStringSchema, uuidSchema } from './common.js';
import { approvalStatusSchema, sessionStatusSchema, sessionValiditySchema } from './enums.js';
import { periodSchema } from './period.js';

/** Status pembayaran honor satu tutor pada suatu periode (bulanan). */
export const payrollPaymentStatusSchema = z.enum(['unpaid', 'paid', 'mismatch']);
export type PayrollPaymentStatus = z.infer<typeof payrollPaymentStatusSchema>;

/**
 * Honor (revisi PM, D-25): tarif les per sesi (kotor) dikurangi potongan Admin berdasarkan durasi = pendapatan
 * bersih tutor. Hanya sesi yang dihitung (`status=approved`) dengan snapshot tarif yang bernominal.
 */
const sessionLineBase = {
  session_id: uuidSchema,
  lesson_date: isoDateSchema,
  student_name: z.string(),
  /** Kelas siswa saat sesi les (mis. `2 SD`), untuk menampilkan jenjang di rincian honor. */
  student_grade: z.string(),
  grade_source: z.string().optional(),
  subject_name: z.string(),
  duration_minutes: z.number().int(),
  status: sessionStatusSchema,
  validity: sessionValiditySchema.nullable(),
  approval_status: approvalStatusSchema.nullable(),
  counted: z.boolean(),
};

/** Baris rincian sesi untuk Admin (crosscheck dengan tutor): tarif kotor, potongan, bersih. */
export const payrollSessionLineSchema = z.object({
  ...sessionLineBase,
  /** Tarif les sesi (kotor); `null` bila tidak dihitung. */
  hourly_rate: moneyStringSchema.nullable().optional(),
  gross_amount: moneyStringSchema.nullable(),
  admin_fee: moneyStringSchema.nullable(),
  net_amount: moneyStringSchema.nullable(),
});
export type PayrollSessionLine = z.infer<typeof payrollSessionLineSchema>;

export const payrollTutorSummarySchema = z.object({
  tutor_id: uuidSchema,
  tutor_name: z.string(),
  /** Seed avatar tutor: pilihan di Profil, atau `user_id` sebagai default. */
  tutor_avatar_seed: z.string(),
  /** Sesi valid (dihitung) dan yang tidak dihitung (menunggu validasi, perlu revisi, ditolak). */
  counted_sessions: z.number().int().min(0),
  not_counted_sessions: z.number().int().min(0),
  /** Subtotal tarif les (kotor). */
  gross_amount: moneyStringSchema,
  /** Total potongan Admin. */
  admin_fee_amount: moneyStringSchema,
  /** Total pendapatan bersih tutor = kotor - potongan. */
  net_amount: moneyStringSchema,
  payment_status: payrollPaymentStatusSchema,
  paid_amount: moneyStringSchema,
  paid_on: isoDateSchema.nullable(),
  outstanding_amount: signedMoneyStringSchema,
  /** Sesi dihitung tanpa tarif valid: tidak diberi nominal palsu, tampilkan warning. */
  approved_sessions_without_rate: z.number().int().min(0),
  sessions: z.array(payrollSessionLineSchema),
});
export type PayrollTutorSummary = z.infer<typeof payrollTutorSummarySchema>;

/** `GET /admin/payroll/preview`. */
export const payrollPreviewResponseSchema = z.object({
  period: periodSchema,
  tutors: z.array(payrollTutorSummarySchema),
  totals: z.object({
    /** Total pendapatan kotor (omzet) bulan ini. */
    gross_amount: moneyStringSchema,
    /** Total pendapatan bersih bimbel = jumlah potongan Admin. */
    admin_fee_amount: moneyStringSchema,
    /** Total gaji bersih seluruh tutor pada bulan terpilih. */
    net_amount: moneyStringSchema,
  }),
  paid_amount: moneyStringSchema,
  outstanding_amount: signedMoneyStringSchema,
  warnings: z.array(z.string()),
});
export type PayrollPreviewResponse = z.infer<typeof payrollPreviewResponseSchema>;

/** `POST /admin/payroll/tutors/:id/payment`: tandai gaji bulanan tutor sudah dibayarkan. */
export const markPayrollPaidRequestSchema = z.strictObject({
  period: periodSchema,
  paid_on: isoDateSchema,
  expected_net_amount: moneyStringSchema,
});
export type MarkPayrollPaidRequest = z.infer<typeof markPayrollPaidRequestSchema>;

/** `DELETE /admin/payroll/tutors/:id/payment?period=YYYY-MM`: batalkan status dibayarkan (riwayat tetap tersimpan). */
export const cancelPayrollPaymentQuerySchema = z.object({
  period: periodSchema,
});

/** `GET /admin/payroll/tutors/:id/slip.pdf?period=YYYY-MM` dan `GET /tutor/me/payroll/slip.pdf?period=YYYY-MM`. */
export const payrollSlipQuerySchema = z.object({
  period: periodSchema,
});

/** Baris sesi untuk Tutor: HANYA nominal bersih (tanpa tarif kotor & potongan; revisi PM). */
export const tutorPayrollSessionLineSchema = z.strictObject({
  ...sessionLineBase,
  net_amount: moneyStringSchema.nullable(),
});

/** `GET /tutor/me/payroll`: Honor Saya, pendapatan bersih tutor login dan status pembayarannya. */
export const tutorPayrollResponseSchema = z.strictObject({
  period: periodSchema,
  counted_sessions: z.number().int().min(0),
  not_counted_sessions: z.number().int().min(0),
  net_amount: moneyStringSchema,
  payment_status: payrollPaymentStatusSchema,
  paid_amount: moneyStringSchema,
  paid_on: isoDateSchema.nullable(),
  outstanding_amount: signedMoneyStringSchema,
  sessions: z.array(tutorPayrollSessionLineSchema),
  warnings: z.array(z.string()),
});
export type TutorPayrollResponse = z.infer<typeof tutorPayrollResponseSchema>;
