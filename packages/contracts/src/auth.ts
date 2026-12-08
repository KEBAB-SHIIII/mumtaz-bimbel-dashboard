import { z } from 'zod';
import { uuidSchema } from './common.js';
import { roleSchema } from './enums.js';

/**
 * Panjang minimal password baru. Working default teknis; docs/04 menyebut
 * "panjang minimal dikonfigurasi" sehingga backend boleh menaikkannya.
 */
export const PASSWORD_MIN_LENGTH = 6;
const PASSWORD_MAX_LENGTH = 256;

/** Panjang minimal ID Akses pribadi Orang Tua agar kombinasi cukup unik. */
export const PARENT_ACCESS_CODE_MIN_LENGTH = 6;
const PARENT_ACCESS_CODE_MAX_LENGTH = 128;

const PARENT_CODE_UPPERCASE_RE = /[A-Z]/;
const PARENT_CODE_DIGIT_RE = /[0-9]/;
/** Simbol wajib selain spasi dan tanda hubung (`-` dihapus oleh `normalizeParentAccessCode`). */
const PARENT_CODE_SYMBOL_RE = /[^A-Za-z0-9\s-]/;
const PARENT_CODE_WHITESPACE_RE = /\s/;

export interface ParentAccessCodeRules {
  minLength: boolean;
  hasUppercase: boolean;
  hasDigit: boolean;
  hasSymbol: boolean;
  noWhitespace: boolean;
}

/** Evaluasi aturan kekuatan ID Akses Orang Tua; dipakai bersama oleh form UI dan validasi schema. */
export function evaluateParentAccessCodeRules(value: string): ParentAccessCodeRules {
  return {
    minLength: value.length >= PARENT_ACCESS_CODE_MIN_LENGTH,
    hasUppercase: PARENT_CODE_UPPERCASE_RE.test(value),
    hasDigit: PARENT_CODE_DIGIT_RE.test(value),
    hasSymbol: PARENT_CODE_SYMBOL_RE.test(value),
    noWhitespace: value.length > 0 && !PARENT_CODE_WHITESPACE_RE.test(value),
  };
}

export const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(64)
  .regex(/^[a-z0-9._-]+$/, 'Username hanya huruf kecil, angka, titik, garis bawah, atau tanda hubung');

/**
 * Portal login staf. Tiap portal punya endpoint sendiri (`POST /auth/login/admin`,
 * `POST /auth/login/tutor`) dan hanya menerima akun dengan role yang sama.
 */
export const staffPortalSchema = z.enum(['admin', 'tutor']);
export type StaffPortal = z.infer<typeof staffPortalSchema>;

/** Body `POST /auth/login/{admin|tutor}`. Pesan gagal tetap generik di backend. */
export const loginRequestSchema = z.strictObject({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

/** `POST /auth/parent-access` — satu field ID Akses, tanpa password. */
export const parentAccessRequestSchema = z.strictObject({
  access_code: z.string().trim().min(1).max(PARENT_ACCESS_CODE_MAX_LENGTH),
});
export type ParentAccessRequest = z.infer<typeof parentAccessRequestSchema>;

/** Normalisasi sebelum HMAC (docs/04 §2): trim, uppercase, hapus spasi & tanda hubung. */
export function normalizeParentAccessCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[\s-]+/g, '');
}

export const csrfResponseSchema = z.object({ csrf_token: z.string().min(1) });
export type CsrfResponse = z.infer<typeof csrfResponseSchema>;

/** Identitas non-rahasia. Tidak pernah memuat password hash/kode akses. */
export const authUserSchema = z.strictObject({
  id: uuidSchema,
  full_name: z.string(),
  role: roleSchema,
  /** Admin/Tutor saja; untuk tab Profil Tutor (read-only). */
  username: z.string().optional(),
  phone: z.string().nullable().optional(),
  must_change_password: z.boolean().optional(),
});
export type AuthUser = z.infer<typeof authUserSchema>;

export const loginResponseSchema = z.object({
  user: authUserSchema,
  csrf_token: z.string().min(1),
});
export type LoginResponse = z.infer<typeof loginResponseSchema>;

export const meResponseSchema = z.object({ user: authUserSchema });
export type MeResponse = z.infer<typeof meResponseSchema>;

/** `PATCH /tutor/me/password` — tab Profil Tutor. */
export const changePasswordRequestSchema = z
  .strictObject({
    current_password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
    new_password: z.string().min(PASSWORD_MIN_LENGTH, `Password baru minimal ${PASSWORD_MIN_LENGTH} karakter`).max(PASSWORD_MAX_LENGTH),
  })
  .refine((body) => body.current_password !== body.new_password, {
    path: ['new_password'],
    message: 'Password baru harus berbeda dari password lama',
  });
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;

/** `PATCH /parent/me/access-code` — ganti ID Akses pribadi Orang Tua di halaman Profil. */
export const changeParentAccessCodeRequestSchema = z
  .strictObject({
    current_access_code: z.string().trim().min(1, 'ID Akses saat ini wajib diisi').max(PARENT_ACCESS_CODE_MAX_LENGTH),
    new_access_code: z
      .string()
      .refine((value) => !PARENT_CODE_WHITESPACE_RE.test(value), 'ID Akses baru tidak boleh mengandung spasi')
      .pipe(
        z
          .string()
          .min(PARENT_ACCESS_CODE_MIN_LENGTH, `ID Akses baru minimal ${PARENT_ACCESS_CODE_MIN_LENGTH} karakter`)
          .max(PARENT_ACCESS_CODE_MAX_LENGTH)
          .regex(PARENT_CODE_UPPERCASE_RE, 'ID Akses baru harus mengandung minimal 1 huruf besar')
          .regex(PARENT_CODE_DIGIT_RE, 'ID Akses baru harus mengandung minimal 1 angka')
          .regex(PARENT_CODE_SYMBOL_RE, 'ID Akses baru harus mengandung minimal 1 simbol (mis. @, #, !, $, _, .)'),
      ),
  })
  .refine((body) => normalizeParentAccessCode(body.current_access_code) !== normalizeParentAccessCode(body.new_access_code), {
    path: ['new_access_code'],
    message: 'ID Akses baru harus berbeda dari ID Akses saat ini',
  });
export type ChangeParentAccessCodeRequest = z.infer<typeof changeParentAccessCodeRequestSchema>;
