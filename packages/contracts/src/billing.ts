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

export const billingStudentSchema = z.object({
  student_id: uuidSchema,
  student_name: z.string(),
  grade: z.string(),
  school_name: z.string(),
  sessions: z.number().int().min(1),
  total_amount: moneyStringSchema,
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
  students: z.array(billingStudentSchema).min(1),
});
export type BillingFamily = z.infer<typeof billingFamilySchema>;

/** `GET /admin/billing?period=&student_id=`. */
export const billingResponseSchema = z.object({
  period: periodSchema,
  families: z.array(billingFamilySchema),
  total_sessions: z.number().int().min(0),
  total_amount: moneyStringSchema,
  /** Sesi dihitung tanpa tarif (kelas tidak didukung): tidak ditagih, perlu dicek Admin. */
  warnings: z.array(z.string()),
});
export type BillingResponse = z.infer<typeof billingResponseSchema>;

/** `GET /admin/billing/families/:family_id/invoice.pdf?period=` — query invoice gabungan satu keluarga. */
export const invoiceQuerySchema = z.object({ period: periodSchema });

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
  lines: z.array(parentBillingLineSchema),
});
export type ParentBillingResponse = z.infer<typeof parentBillingResponseSchema>;
