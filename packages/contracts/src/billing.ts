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

/** Nominal bertanda: sisa tagihan (`total - dibayar`); negatif = lebih bayar. */
export const signedMoneyStringSchema = z.string().regex(/^-?\d+(\.\d{1,2})?$/, 'Nominal tidak valid');

/**
 * Status pelunasan satu sesi (diturunkan saat baca dari baris aktif di `session_payments`):
 * `unpaid` = belum ditandai lunas; `paid` = lunas dan nominal tidak berubah; `mismatch` = sudah
 * ditandai lunas tetapi nominal sesi berubah setelahnya (kurang bayar > 0, lebih bayar < 0).
 */
export const sessionPaymentStatusSchema = z.enum(['unpaid', 'paid', 'mismatch']);
export type SessionPaymentStatus = z.infer<typeof sessionPaymentStatusSchema>;

export const sessionPaymentSchema = z.strictObject({
  status: sessionPaymentStatusSchema,
  paid_amount: moneyStringSchema.nullable(),
  paid_on: isoDateSchema.nullable(),
  outstanding_amount: signedMoneyStringSchema,
});
export type SessionPayment = z.infer<typeof sessionPaymentSchema>;

/** Status agregat pelunasan untuk satu murid atau satu keluarga pada suatu periode. */
export const paymentStatusSchema = z.enum(['unpaid', 'partial', 'paid', 'mismatch']);
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;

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
  payment: sessionPaymentSchema,
});
export type BillingLine = z.infer<typeof billingLineSchema>;

export const studentPaymentSchema = z.object({
  status: paymentStatusSchema,
  paid_sessions: z.number().int().min(0),
  paid_amount: moneyStringSchema,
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
  /** Seed avatar kartu: avatar pilihan orang tua `family_id` (Profil), atau `family_id` sebagai default. */
  family_avatar_seed: z.string(),
  parent_names: z.array(z.string()),
  sessions: z.number().int().min(1),
  total_amount: moneyStringSchema,
  /** `paid` bila semua sesi lunas; `partial` bila sebagian lunas; `mismatch` bila ada selisih; selain itu `unpaid`. */
  payment_status: paymentStatusSchema,
  paid_sessions: z.number().int().min(0),
  paid_amount: moneyStringSchema,
  /** Tanggal bayar terbaru di antara sesi yang sudah ditandai lunas. */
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

export const invoiceScopeSchema = z.enum(['unpaid', 'all']);
export type InvoiceScope = z.infer<typeof invoiceScopeSchema>;

/** `GET /admin/billing/families/:family_id/invoice.pdf?period=&scope=` */
export const invoiceQuerySchema = z.object({
  period: periodSchema,
  scope: invoiceScopeSchema.default('unpaid'),
});

/**
 * `POST /admin/billing/families/:family_id/payment` : tandai lunas sesi terpilih milik keluarga pada periode.
 * `expected_amount` = jumlah nominal sesi terpilih yang dilihat Admin; bila berubah sejak dimuat -> 409.
 */
export const markFamilyPaidRequestSchema = z.strictObject({
  period: periodSchema,
  paid_on: isoDateSchema,
  session_ids: z
    .array(uuidSchema)
    .min(1, 'Pilih minimal 1 sesi')
    .max(200)
    .refine((ids) => new Set(ids).size === ids.length, 'Daftar sesi tidak boleh duplikat'),
  expected_amount: moneyStringSchema,
});
export type MarkFamilyPaidRequest = z.infer<typeof markFamilyPaidRequestSchema>;

/** `DELETE /admin/billing/families/:family_id/payment?period=&session_id=` : batalkan status lunas (riwayat tetap ada). */
export const cancelFamilyPaymentQuerySchema = z.object({
  period: periodSchema,
  session_id: uuidSchema.optional(),
});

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
  payment: sessionPaymentSchema,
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
  paid_sessions: z.number().int().min(0),
  paid_amount: moneyStringSchema,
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
  paid_sessions: z.number().int().min(0),
  paid_amount: moneyStringSchema,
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
