import { z } from 'zod';
import { isoDateSchema, moneyStringSchema, uuidSchema } from './common.js';
import { lessonTimeSchema } from './attendance.js';
import { periodSchema } from './period.js';

/**
 * Penagihan Orang Tua (revisi PM, menggantikan Rekap): sesi yang DIHITUNG (approved) per murid
 * pada periode `lesson_date`, dengan tarif les per sesi (snapshot kotor) dan total tagihan.
 */
export const billingQuerySchema = z.object({
  period: periodSchema,
  student_id: uuidSchema.optional(),
});
export type BillingQuery = z.infer<typeof billingQuerySchema>;

export const billingLineSchema = z.object({
  session_id: uuidSchema,
  lesson_date: isoDateSchema,
  start_time: lessonTimeSchema.nullable(),
  end_time: lessonTimeSchema.nullable(),
  tutor_name: z.string(),
  subject_name: z.string(),
  duration_minutes: z.number().int(),
  /** Tarif les sesi ini (subtotal per sesi). */
  grade: z.string().optional(),
  grade_source: z.string().optional(),
  hourly_rate: moneyStringSchema.nullable().optional(),
  amount: moneyStringSchema,
});
export type BillingLine = z.infer<typeof billingLineSchema>;

/**
 * Status lunas (D-30), diturunkan saat baca dari pembayaran aktif di `billing_payments`:
 * `unpaid` = belum ditandai lunas; `paid` = lunas dan total tidak berubah; `mismatch` = sudah ditandai lunas
 * tetapi total tagihan berubah setelahnya (kurang bayar bila sisa > 0, lebih bayar bila < 0).
 */
export const paymentStatusSchema = z.enum(['unpaid', 'paid', 'mismatch']);
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;

/** Nominal bertanda: sisa tagihan (`total − dibayar`); negatif = lebih bayar. */
export const signedMoneyStringSchema = z.string().regex(/^-?\d+(\.\d{1,2})?$/, 'Nominal tidak valid');

export const studentPaymentSchema = z.object({
  status: paymentStatusSchema,
  paid_amount: moneyStringSchema.nullable(),
  paid_on: isoDateSchema.nullable(),
  outstanding_amount: signedMoneyStringSchema,
});
export type StudentPayment = z.infer<typeof studentPaymentSchema>;

export const billingStudentSchema = z.object({
  student_id: uuidSchema,
  student_name: z.string(),
  grade: z.string(),
  school_name: z.string(),
  sessions: z.number().int().min(1),
  total_amount: moneyStringSchema,
  payment: studentPaymentSchema,
  lines: z.array(billingLineSchema),
});
export type BillingStudent = z.infer<typeof billingStudentSchema>;

/**
 * Satu kartu/invoice tagihan = satu keluarga: orang tua (aktif) yang terhubung ke murid-murid bertagihan,
 * digabung sebagai komponen terhubung `parent_students` (ayah & ibu dengan anak yang sama → satu keluarga),
 * sehingga tiap murid muncul tepat sekali. `family_id` = UUID orang tua terkecil; murid tanpa orang tua
 * menjadi keluarga sendiri dengan `family_id` = `student_id` dan `parent_names` kosong.
 */
export const billingFamilySchema = z.object({
  family_id: uuidSchema,
  parent_names: z.array(z.string()),
  sessions: z.number().int().min(1),
  total_amount: moneyStringSchema,
  /** `paid` bila semua anak lunas; `mismatch` bila ada anak kurang/lebih bayar; selain itu `unpaid`. */
  payment_status: paymentStatusSchema,
  /** Tanggal bayar terbaru di antara anak-anak yang sudah ditandai lunas. */
  paid_on: isoDateSchema.nullable(),
  outstanding_amount: signedMoneyStringSchema,
  students: z.array(billingStudentSchema).min(1),
});
export type BillingFamily = z.infer<typeof billingFamilySchema>;

/** `GET /admin/billing?period=&student_id=`. */
export const billingResponseSchema = z.object({
  period: periodSchema,
  families: z.array(billingFamilySchema),
  total_sessions: z.number().int().min(0),
  total_amount: moneyStringSchema,
  /** Jumlah yang sudah tercatat dibayar (pembayaran aktif) dan sisa yang belum dibayar pada periode. */
  paid_amount: moneyStringSchema,
  outstanding_amount: signedMoneyStringSchema,
  /** Sesi dihitung tanpa tarif (kelas tidak didukung): tidak ditagih, perlu dicek Admin. */
  warnings: z.array(z.string()),
});
export type BillingResponse = z.infer<typeof billingResponseSchema>;

/** `GET /admin/billing/families/:family_id/invoice.pdf?period=` — query invoice gabungan satu keluarga. */
export const invoiceQuerySchema = z.object({ period: periodSchema });

/**
 * `POST /admin/billing/families/:family_id/payment` — tandai lunas seluruh anak keluarga pada periode.
 * `expected_total_amount` = total yang dilihat Admin; bila tagihan berubah sejak dimuat → 409.
 */
export const markFamilyPaidRequestSchema = z.strictObject({
  period: periodSchema,
  paid_on: isoDateSchema,
  expected_total_amount: moneyStringSchema,
});
export type MarkFamilyPaidRequest = z.infer<typeof markFamilyPaidRequestSchema>;

/** `DELETE /admin/billing/families/:family_id/payment?period=` — batalkan status lunas (riwayat tetap ada). */
export const cancelFamilyPaymentQuerySchema = z.object({ period: periodSchema });

/**
 * Tagihan Orang Tua (lihat di layar; tanpa unduh PDF): sesi yang dihitung (approved) untuk SATU anak
 * yang terhubung. `strictObject` memastikan field internal (nama wali lain, sumber kelas, peringatan
 * Admin, potongan/honor) tidak bocor ke orang tua.
 */
export const parentBillingQuerySchema = z.object({ period: periodSchema });
export type ParentBillingQuery = z.infer<typeof parentBillingQuerySchema>;

export const parentBillingLineSchema = z.strictObject({
  session_id: uuidSchema,
  lesson_date: isoDateSchema,
  start_time: lessonTimeSchema.nullable(),
  end_time: lessonTimeSchema.nullable(),
  tutor_name: z.string(),
  subject_name: z.string(),
  duration_minutes: z.number().int(),
  grade: z.string().optional(),
  hourly_rate: moneyStringSchema.nullable().optional(),
  amount: moneyStringSchema,
});
export type ParentBillingLine = z.infer<typeof parentBillingLineSchema>;

/** `GET /parent/students/:student_id/billing?period=`. */
export const parentBillingResponseSchema = z.strictObject({
  period: periodSchema,
  student_id: uuidSchema,
  sessions: z.number().int().min(0),
  total_amount: moneyStringSchema,
  /** Sesi yang belum dihitung karena masih menunggu validasi/persetujuan (tanpa nominal). */
  pending_sessions: z.number().int().min(0),
  payment_status: paymentStatusSchema,
  paid_on: isoDateSchema.nullable(),
  outstanding_amount: signedMoneyStringSchema,
  lines: z.array(parentBillingLineSchema),
});
export type ParentBillingResponse = z.infer<typeof parentBillingResponseSchema>;

/** Satu tagihan bulanan anak di daftar tab Belum lunas / Lunas. */
export const parentBillSchema = z.strictObject({
  period: periodSchema,
  sessions: z.number().int().min(1),
  total_amount: moneyStringSchema,
  pending_sessions: z.number().int().min(0),
  payment_status: paymentStatusSchema,
  paid_on: isoDateSchema.nullable(),
  outstanding_amount: signedMoneyStringSchema,
});
export type ParentBill = z.infer<typeof parentBillSchema>;

/** `GET /parent/students/:student_id/bills` — semua bulan bertagihan anak, terbaru dulu. */
export const parentBillsResponseSchema = z.strictObject({
  student_id: uuidSchema,
  bills: z.array(parentBillSchema),
});
export type ParentBillsResponse = z.infer<typeof parentBillsResponseSchema>;
