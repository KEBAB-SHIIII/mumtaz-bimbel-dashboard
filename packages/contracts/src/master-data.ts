import { z } from 'zod';
import { isoDateSchema, moneyStringSchema } from './common.js';
import {
  paginationQuerySchema,
  requiredText,
  timestampSchema,
  uuidSchema,
} from './common.js';
import { usernameSchema } from './auth.js';

// Batas panjang di file ini adalah guard teknis (VARCHAR), bukan aturan bisnis.
const NAME_MAX = 120;

export const masterDataListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
});
export type MasterDataListQuery = z.infer<typeof masterDataListQuerySchema>;

export const idParamSchema = z.object({ id: uuidSchema });

const timestamps = {
  created_at: timestampSchema,
  updated_at: timestampSchema,
};

const phoneSchema = z.string().trim().min(6).max(20).regex(/^[0-9+\-\s]+$/, 'Nomor telepon tidak valid');

// --- Tutor ---------------------------------------------------------------

export const tutorSchema = z.object({
  id: uuidSchema,
  user_id: uuidSchema,
  full_name: z.string(),
  username: z.string(),
  phone: z.string().nullable(),
  /** Status operasional `tutors.is_active`. */
  is_active: z.boolean(),
  /** Kemampuan login `users.is_active`. */
  login_active: z.boolean(),
  ...timestamps,
});
export type Tutor = z.infer<typeof tutorSchema>;

export const createTutorRequestSchema = z.strictObject({
  full_name: requiredText(NAME_MAX),
  username: usernameSchema,
  phone: phoneSchema.optional(),
});
export type CreateTutorRequest = z.infer<typeof createTutorRequestSchema>;

export const updateTutorRequestSchema = z.strictObject({
  full_name: requiredText(NAME_MAX).optional(),
  username: usernameSchema.optional(),
  phone: phoneSchema.nullable().optional(),
  is_active: z.boolean().optional(),
  login_active: z.boolean().optional(),
});
export type UpdateTutorRequest = z.infer<typeof updateTutorRequestSchema>;

/**
 * Respons create/reset tutor: password sementara dikembalikan SEKALI saja (dibuat sistem,
 * acak). Admin menyampaikannya ke Tutor secara privat; Tutor menggantinya di Profil.
 */
export const tutorCredentialIssuedSchema = z.object({
  tutor: tutorSchema,
  temporary_password: z.string().min(1),
});
export type TutorCredentialIssued = z.infer<typeof tutorCredentialIssuedSchema>;

// --- Student -------------------------------------------------------------

/** Jenjang PAUD sampai SMA; format kelas SD lama tetap kompatibel. */
export const GRADE_OPTIONS = [
  'PAUD', 'TK',
  '1 SD', '2 SD', '3 SD', '4 SD', '5 SD', '6 SD',
  '1 SMP', '2 SMP', '3 SMP',
  '1 SMA', '2 SMA', '3 SMA',
] as const;
export const gradeSchema = z.enum(GRADE_OPTIONS, { error: 'Pilih jenjang atau kelas PAUD sampai SMA' });

/** Kanal sumber pendaftaran murid (dropdown Master Data + grafik dashboard). */
export const REGISTRATION_SOURCE_OPTIONS = ['whatsapp', 'instagram', 'tiktok', 'referral', 'other'] as const;
export const REGISTRATION_SOURCE_LABELS: Record<(typeof REGISTRATION_SOURCE_OPTIONS)[number], string> = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  referral: 'Teman/Keluarga',
  other: 'Lainnya',
};
export const registrationSourceSchema = z.enum(REGISTRATION_SOURCE_OPTIONS, { error: 'Pilih sumber pendaftaran' });
export type RegistrationSource = z.infer<typeof registrationSourceSchema>;

export const studentSchema = z.object({
  id: uuidSchema,
  full_name: z.string(),
  grade: z.string(),
  scheduled_grade: z.object({ grade: z.string(), effective_from: isoDateSchema }).nullable().optional(),
  school_name: z.string(),
  /** `null` untuk murid lama yang belum dilengkapi. */
  registration_source: registrationSourceSchema.nullable(),
  is_active: z.boolean(),
  ...timestamps,
});
export type Student = z.infer<typeof studentSchema>;

export const createStudentRequestSchema = z.strictObject({
  full_name: requiredText(NAME_MAX),
  grade: gradeSchema,
  school_name: requiredText(NAME_MAX),
  registration_source: registrationSourceSchema,
});
export type CreateStudentRequest = z.infer<typeof createStudentRequestSchema>;

export const updateStudentRequestSchema = z.strictObject({
  full_name: requiredText(NAME_MAX).optional(),
  grade: gradeSchema.optional(),
  school_name: requiredText(NAME_MAX).optional(),
  registration_source: registrationSourceSchema.optional(),
  is_active: z.boolean().optional(),
});
export type UpdateStudentRequest = z.infer<typeof updateStudentRequestSchema>;

// --- Parent --------------------------------------------------------------

export const studentLinkSchema = z.strictObject({
  student_id: uuidSchema,
  relationship: z.string().trim().max(40).nullable().optional(),
});
export type StudentLink = z.infer<typeof studentLinkSchema>;

const studentLinksSchema = z
  .array(studentLinkSchema)
  .min(1, 'Minimal satu siswa terhubung')
  .refine(
    (links) => new Set(links.map((link) => link.student_id)).size === links.length,
    'Siswa tidak boleh terhubung ganda',
  );

export const parentSchema = z.object({
  id: uuidSchema,
  full_name: z.string(),
  email: z.string().nullable(),
  is_active: z.boolean(),
  students: z.array(
    z.object({
      student_id: uuidSchema,
      full_name: z.string(),
      relationship: z.string().nullable(),
    }),
  ),
  ...timestamps,
});
export type Parent = z.infer<typeof parentSchema>;

export const createParentRequestSchema = z.strictObject({
  full_name: requiredText(NAME_MAX),
  email: z.email().optional(),
  student_links: studentLinksSchema,
});
export type CreateParentRequest = z.infer<typeof createParentRequestSchema>;

export const updateParentRequestSchema = z.strictObject({
  full_name: requiredText(NAME_MAX).optional(),
  email: z.email().nullable().optional(),
  is_active: z.boolean().optional(),
  /** Bila dikirim, mengganti seluruh relasi dalam satu transaksi. */
  student_links: studentLinksSchema.optional(),
});
export type UpdateParentRequest = z.infer<typeof updateParentRequestSchema>;

/**
 * Respons create/rotate: kode mentah dikembalikan SEKALI saja.
 * Response GET/PATCH parent tidak pernah memuat kode atau digest.
 */
export const parentAccessCodeIssuedSchema = z.object({
  parent: parentSchema,
  access_code: z.string().min(1),
});
export type ParentAccessCodeIssued = z.infer<typeof parentAccessCodeIssuedSchema>;

// --- Subject -------------------------------------------------------------

/** Section/kategori baku mata pelajaran (dropdown Master Data + pengelompokan Form Absensi). */
export const SUBJECT_CATEGORY_OPTIONS = [
  'general',
  'language',
  'religion',
  'early_childhood',
  'arts_skills',
  'other',
] as const;

export const subjectCategorySchema = z.enum(SUBJECT_CATEGORY_OPTIONS, {
  error: 'Pilih kategori mata pelajaran',
});
export type SubjectCategory = z.infer<typeof subjectCategorySchema>;

/** Label tampilan Indonesia untuk setiap kategori mata pelajaran sesuai urutan section. */
export const SUBJECT_CATEGORY_LABELS: Record<SubjectCategory, string> = {
  general: 'Mata Pelajaran Umum',
  language: 'Bahasa',
  religion: 'Agama & Mengaji',
  early_childhood: 'Calistung & Pra-Sekolah',
  arts_skills: 'Seni, Olahraga & Teknologi',
  other: 'Lainnya',
};

/** Pemetaan eksplisit untuk 25 mata pelajaran nyata agar hasil impor CSV selalu deterministik. */
const KNOWN_SUBJECT_CATEGORIES: Record<string, SubjectCategory> = {
  matematika: 'general',
  ipa: 'general',
  ipas: 'general',
  fisika: 'general',
  kimia: 'general',
  ips: 'general',
  pkn: 'general',
  'bahasa indonesia': 'language',
  'bahasa inggris': 'language',
  'bahasa arab': 'language',
  'bahasa dayak': 'language',
  'mengaji, tajwid, dan hafalan': 'religion',
  "muroja'ah": 'religion',
  'pendidikan agama islam': 'religion',
  "qur'an hadis": 'religion',
  'akidah akhlak': 'religion',
  fiqih: 'religion',
  'sejarah kebudayaan islam': 'religion',
  calistung: 'early_childhood',
  mewarnai: 'early_childhood',
  'seni budaya': 'arts_skills',
  'seni musik': 'arts_skills',
  'seni rupa': 'arts_skills',
  pjok: 'arts_skills',
  tikom: 'arts_skills',
};

/**
 * Menentukan kategori bawaan mata pelajaran dari namanya (dipakai saat impor CSV atau seed).
 * Memeriksa daftar 25 mapel baku lebih dulu, lalu aturan kata kunci sederhana, dengan fallback `'other'`.
 */
export function inferSubjectCategory(name: string): SubjectCategory {
  const normalized = name.trim().toLowerCase().replace(/[\u2018\u2019]/g, "'");
  const exact = KNOWN_SUBJECT_CATEGORIES[normalized];
  if (exact) return exact;
  if (/\b(calistung|mewarnai|pra-?sekolah|paud)\b/i.test(normalized)) return 'early_childhood';
  if (/\b(mengaji|ngaji|tajwid|hafalan|muroja'?ah|muraja'?ah|agama|islam|qur'?an|hadis|akidah|akhlak|fiqih|fikih|tahfidz|iqro|iqra)\b/i.test(normalized)) {
    return 'religion';
  }
  if (/\b(bahasa|english|mandarin|jepang|jerman|prancis)\b/i.test(normalized)) return 'language';
  if (/\b(seni|musik|rupa|pjok|olahraga|penjas|tikom|tik|komputer|informatika|coding|robotika)\b/i.test(normalized)) {
    return 'arts_skills';
  }
  if (/\b(matematika|mtk|ipa|ipas|fisika|kimia|biologi|ips|pkn|ppkn|ekonomi|geografi|sejarah|sosiologi)\b/i.test(normalized)) {
    return 'general';
  }
  return 'other';
}

export const subjectSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  category: subjectCategorySchema,
  is_active: z.boolean(),
  ...timestamps,
});
export type Subject = z.infer<typeof subjectSchema>;

export const createSubjectRequestSchema = z.strictObject({
  name: requiredText(NAME_MAX),
  category: subjectCategorySchema,
});
export type CreateSubjectRequest = z.infer<typeof createSubjectRequestSchema>;

export const updateSubjectRequestSchema = z.strictObject({
  name: requiredText(NAME_MAX).optional(),
  category: subjectCategorySchema.optional(),
  is_active: z.boolean().optional(),
});
export type UpdateSubjectRequest = z.infer<typeof updateSubjectRequestSchema>;

// --- Opsi Form Absensi ---------------------------------------------------

/**
 * `GET /tutor/attendance-options` — murid & mata pelajaran aktif yang boleh dipilih Tutor
 * (tanpa penugasan; Tutor memilih sendiri). Kelas/sekolah dipakai untuk auto-fill form.
 */
export const attendanceOptionsSchema = z.object({
  students: z.array(
    z.object({
      id: uuidSchema,
      full_name: z.string(),
      grade: z.string(),
      school_name: z.string(),
    }),
  ),
  subjects: z.array(z.object({ id: uuidSchema, name: z.string(), category: subjectCategorySchema })),
});
export type AttendanceOptions = z.infer<typeof attendanceOptionsSchema>;

/** `GET /admin/attendance-options` — pilihan form sesi Admin (CRUD penuh): + tutor aktif. */
export const adminAttendanceOptionsSchema = attendanceOptionsSchema.extend({
  tutors: z.array(z.object({ id: uuidSchema, full_name: z.string() })),
});
export type AdminAttendanceOptions = z.infer<typeof adminAttendanceOptionsSchema>;

// Class history and explicit, previewed corrections.
export const gradeChangeRequestSchema = z.strictObject({
  history_id: uuidSchema.optional(),
  grade: gradeSchema,
  effective_from: isoDateSchema,
  reason: requiredText(500),
});
export type GradeChangeRequest = z.infer<typeof gradeChangeRequestSchema>;
export const applyGradeChangeRequestSchema = gradeChangeRequestSchema.extend({ preview_token: z.string().length(64) });
export const gradeHistoryEntrySchema = z.object({
  id: uuidSchema, grade: z.string(), effective_from: z.string(), reason: z.string(),
  changed_by_name: z.string().nullable(), updated_at: timestampSchema,
});
export const gradeHistoryResponseSchema = z.object({
  entries: z.array(gradeHistoryEntrySchema),
  audit: z.array(z.object({ id: uuidSchema, reason: z.string(), changed_by_name: z.string(), created_at: timestampSchema })),
});
export const gradeChangePreviewSchema = z.object({
  preview_token: z.string(),
  previous_grade: z.string(), new_grade: z.string(),
  previous_hourly_rate: moneyStringSchema.nullable(), new_hourly_rate: moneyStringSchema.nullable(),
  affected_sessions: z.array(z.object({
    id: uuidSchema, lesson_date: isoDateSchema, status: z.string(),
    previous_grade: z.string(), new_grade: z.string(),
    old_amount: moneyStringSchema.nullable(), new_amount: moneyStringSchema.nullable(),
    old_net: moneyStringSchema.nullable(), new_net: moneyStringSchema.nullable(),
  })),
  billing_delta: z.string(), tutor_net_delta: z.string(),
});
export type GradeChangePreview = z.infer<typeof gradeChangePreviewSchema>;
