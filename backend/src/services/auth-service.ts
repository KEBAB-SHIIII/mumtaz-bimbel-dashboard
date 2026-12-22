import { and, eq, inArray, sql } from 'drizzle-orm';
import type {
  AuthUser,
  ChangeParentAccessCodeRequest,
  ChangePasswordRequest,
  LoginRequest,
  Role,
  StaffPortal,
  UpdateAvatarRequest,
} from '@mumtaz/contracts';
import { digestParentAccessCode, verifyParentAccessCode } from '../auth/parent-access-code.js';
import {
  hashPassword,
  passwordNeedsRehash,
  verifyAgainstDummy,
  verifyPassword,
} from '../auth/password.js';
import { tutors, users } from '../db/schema.js';
import { invalidCredentials, notFound, validationFailed } from '../lib/http-error.js';
import type { ServiceContext } from './context.js';

export interface AuthenticatedIdentity {
  userId: string;
  role: Role;
  credentialVersion: number;
  user: AuthUser;
}

async function toAuthUser(ctx: ServiceContext, userId: string): Promise<AuthUser> {
  const [row] = await ctx.db
    .select({
      id: users.id,
      full_name: users.full_name,
      role: users.role,
      username: users.username,
      phone: tutors.phone,
      must_change_password: users.must_change_password,
      avatar_seed: users.avatar_seed,
    })
    .from(users)
    .leftJoin(tutors, eq(tutors.user_id, users.id))
    .where(eq(users.id, userId))
    .limit(1);
  if (!row) throw notFound('Pengguna');

  const role = row.role as Role;
  return {
    id: row.id,
    full_name: row.full_name,
    role,
    must_change_password: row.must_change_password,
    avatar_seed: row.avatar_seed,
    ...(row.username ? { username: row.username } : {}),
    ...(role === 'tutor' ? { phone: row.phone } : {}),
  };
}

/**
 * Login Admin/Tutor lewat portal masing-masing. Semua kegagalan (username tidak ada,
 * password salah, akun nonaktif, atau akun milik portal lain) menghasilkan error generik
 * yang sama dengan jalur verifikasi dummy, sehingga role akun tidak bocor.
 */
export async function authenticateStaff(ctx: ServiceContext, input: LoginRequest, portal: StaffPortal): Promise<AuthenticatedIdentity> {
  const [user] = await ctx.db
    .select()
    .from(users)
    .where(and(eq(users.username, input.username.toLowerCase()), eq(users.role, portal)))
    .limit(1);

  if (!user?.password_hash) {
    await verifyAgainstDummy(input.password);
    throw invalidCredentials();
  }

  const valid = await verifyPassword(user.password_hash, input.password);
  if (!valid || !user.is_active) {
    throw invalidCredentials();
  }

  if (passwordNeedsRehash(user.password_hash)) {
    await ctx.db
      .update(users)
      .set({ password_hash: await hashPassword(input.password), updated_at: ctx.now() })
      .where(eq(users.id, user.id));
  }

  return {
    userId: user.id,
    role: user.role as Role,
    credentialVersion: user.credential_version,
    user: await toAuthUser(ctx, user.id),
  };
}

/** Login Orang Tua dengan satu ID Akses; lookup lewat digest HMAC, bukan kode mentah. */
export async function authenticateParent(ctx: ServiceContext, accessCode: string): Promise<AuthenticatedIdentity> {
  const digest = digestParentAccessCode(accessCode, ctx.parentAccessCodePepper);
  const [user] = await ctx.db
    .select()
    .from(users)
    .where(and(eq(users.parent_access_code_hash, digest), eq(users.role, 'parent'), eq(users.is_active, true)))
    .limit(1);

  if (!user) throw invalidCredentials();

  return {
    userId: user.id,
    role: 'parent',
    credentialVersion: user.credential_version,
    user: await toAuthUser(ctx, user.id),
  };
}

export function getAuthUser(ctx: ServiceContext, userId: string): Promise<AuthUser> {
  return toAuthUser(ctx, userId);
}

/** `PATCH /auth/me/avatar`: simpan seed avatar pilihan (Tutor/Orang Tua); `null` = kembali ke default. */
export async function updateAvatar(ctx: ServiceContext, userId: string, input: UpdateAvatarRequest): Promise<AuthUser> {
  const [updated] = await ctx.db
    .update(users)
    .set({ avatar_seed: input.avatar_seed, updated_at: ctx.now() })
    .where(and(eq(users.id, userId), inArray(users.role, ['tutor', 'parent'])))
    .returning({ id: users.id });
  if (!updated) throw notFound('Pengguna');
  return toAuthUser(ctx, userId);
}

/**
 * `PATCH /tutor/me/password`. Menaikkan `credential_version` sehingga session lain
 * milik akun ini ikut dicabut; route meregenerasi session saat ini.
 */
export async function changePassword(
  ctx: ServiceContext,
  userId: string,
  input: ChangePasswordRequest,
): Promise<{ credentialVersion: number }> {
  const [user] = await ctx.db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user?.password_hash || !(await verifyPassword(user.password_hash, input.current_password))) {
    throw validationFailed([{ field: 'current_password', message: 'Password saat ini tidak sesuai' }]);
  }

  const [updated] = await ctx.db
    .update(users)
    .set({
      password_hash: await hashPassword(input.new_password),
      must_change_password: false,
      credential_version: sql`${users.credential_version} + 1`,
      updated_at: ctx.now(),
    })
    .where(eq(users.id, userId))
    .returning({ credentialVersion: users.credential_version });

  if (!updated) throw notFound('Pengguna');
  return updated;
}

/**
 * `PATCH /parent/me/access-code`. Memverifikasi ID Akses saat ini secara constant-time,
 * mengganti digest HMAC, melepas kunci login pertama, dan mencabut session perangkat lain.
 * Benturan digest dengan wali lain dipetakan error-handler menjadi 409 aman pada `new_access_code`.
 */
export async function changeParentAccessCode(
  ctx: ServiceContext,
  userId: string,
  input: ChangeParentAccessCodeRequest,
): Promise<{ credentialVersion: number }> {
  const [user] = await ctx.db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), eq(users.role, 'parent')))
    .limit(1);

  if (
    !user?.parent_access_code_hash ||
    !verifyParentAccessCode(user.parent_access_code_hash, input.current_access_code, ctx.parentAccessCodePepper)
  ) {
    throw validationFailed([{ field: 'current_access_code', message: 'ID Akses saat ini tidak sesuai' }]);
  }

  const [updated] = await ctx.db
    .update(users)
    .set({
      parent_access_code_hash: digestParentAccessCode(input.new_access_code, ctx.parentAccessCodePepper),
      must_change_password: false,
      credential_version: sql`${users.credential_version} + 1`,
      updated_at: ctx.now(),
    })
    .where(eq(users.id, userId))
    .returning({ credentialVersion: users.credential_version });

  if (!updated) throw notFound('Pengguna');
  return updated;
}
