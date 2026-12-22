import { count, eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { errorResponseSchema, loginResponseSchema, meResponseSchema } from '@mumtaz/contracts';
import { STUDENT_IDS, TEST_ONLY_CREDENTIALS, USER_IDS } from '@mumtaz/contracts/fixtures';
import { digestParentAccessCode, generateParentAccessCode } from '../src/auth/parent-access-code.js';
import { appSessions, users } from '../src/db/schema.js';
import { API, ORIGIN, TestClient, as, createTestApp, type TestApp } from './helpers/test-app.js';
import { testEnvSource } from './test-env.js';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

const errorCode = (body: unknown) => errorResponseSchema.parse(body).error.code;

function sessionCookie(res: request.Response): string | undefined {
  const cookies = res.headers['set-cookie'] as unknown as string[] | undefined;
  return cookies?.find((cookie) => cookie.startsWith('mumtaz.sid='));
}

describe('CSRF bootstrap', () => {
  it('GET /auth/csrf membuat session anonim + token, no-store, cookie HttpOnly SameSite=Lax', async () => {
    const res = await request(t.app).get(`${API}/auth/csrf`).expect(200);
    expect(res.body.csrf_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(res.headers['cache-control']).toBe('no-store');
    const cookie = sessionCookie(res);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).not.toMatch(/Secure/); // Secure hanya di production
  });

  it('session disimpan di tabel app_sessions (bukan MemoryStore)', async () => {
    await new TestClient(t.app).init();
    const [row] = await t.database.db.select({ n: count() }).from(appSessions);
    expect(row?.n).toBeGreaterThan(0);
  });

  it('mutasi tanpa token CSRF → 403 CSRF_INVALID', async () => {
    const client = await new TestClient(t.app).init();
    const res = await client.agent
      .post(`${API}/auth/login/admin`)
      .set('Origin', ORIGIN)
      .send({ username: 'admin.demo', password: TEST_ONLY_CREDENTIALS.adminPassword });
    expect(res.status).toBe(403);
    expect(errorCode(res.body)).toBe('CSRF_INVALID');
  });

  it('token salah atau Origin asing → 403 CSRF_INVALID', async () => {
    const client = await new TestClient(t.app).init();
    const wrongToken = await client.agent
      .post(`${API}/auth/login/admin`)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', 'x'.repeat(43))
      .send({ username: 'admin.demo', password: 'x' });
    expect(wrongToken.status).toBe(403);

    const foreignOrigin = await client.agent
      .post(`${API}/auth/login/admin`)
      .set('Origin', 'https://evil.example')
      .set('X-CSRF-Token', client.csrf)
      .send({ username: 'admin.demo', password: 'x' });
    expect(foreignOrigin.status).toBe(403);
    expect(errorCode(foreignOrigin.body)).toBe('CSRF_INVALID');
  });
});

describe('login Admin/Tutor (username + password)', () => {
  it('berhasil: meregenerasi session ID dan mengganti CSRF token', async () => {
    const client = await new TestClient(t.app).init();
    const anonymousToken = client.csrf;
    const anonymousCookie = sessionCookie(await client.get('/auth/csrf'));

    const res = await client.post('/auth/login/tutor', {
      username: 'farhan',
      password: TEST_ONLY_CREDENTIALS.tutorPassword,
    });
    expect(res.status).toBe(200);
    const body = loginResponseSchema.parse(res.body);
    expect(body.user).toMatchObject({ id: USER_IDS.tutorA, role: 'tutor', username: 'farhan' });
    expect(body.csrf_token).not.toBe(anonymousToken);
    expect(sessionCookie(res)).toBeDefined();
    expect(sessionCookie(res)).not.toBe(anonymousCookie);
    expect(JSON.stringify(res.body)).not.toMatch(/password_hash|temporary_password/i);
  });

  it('username tak dikenal dan password salah → pesan generik identik (401)', async () => {
    const unknown = await (await new TestClient(t.app).init()).post('/auth/login/tutor', { username: 'tidak.ada', password: 'x' });
    const wrong = await (await new TestClient(t.app).init()).post('/auth/login/tutor', { username: 'farhan', password: 'salah' });
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
  });

  it('password tersimpan sebagai hash Argon2id', async () => {
    const [row] = await t.database.db.select().from(users).where(eq(users.id, USER_IDS.tutorA));
    expect(row?.password_hash).toMatch(/^\$argon2id\$/);
  });

  it('GET /auth/me mengembalikan identitas tanpa hash; tutor menyertakan username/phone', async () => {
    const tutor = await as.tutorA(t.app);
    const res = await tutor.get('/auth/me').expect(200);
    const body = meResponseSchema.parse(res.body);
    expect(body.user).toEqual({
      id: USER_IDS.tutorA,
      must_change_password: false,
      full_name: 'Farhan',
      role: 'tutor',
      username: 'farhan',
      phone: '080000000001',
      avatar_seed: null,
    });
  });

  it('logout menghapus session; request berikutnya 401', async () => {
    const admin = await as.admin(t.app);
    await admin.post('/auth/logout').expect(204);
    const me = await admin.get('/auth/me');
    expect(me.status).toBe(401);
    expect(errorCode(me.body)).toBe('UNAUTHENTICATED');
  });
});

describe('PATCH /auth/me/avatar', () => {
  it('Tutor menyimpan avatar pilihan, terbaca di /auth/me, lalu kembali ke default dengan null', async () => {
    const tutor = await as.tutorA(t.app);
    const saved = await tutor.patch('/auth/me/avatar', { avatar_seed: 'abc123xyz' }).expect(200);
    expect(meResponseSchema.parse(saved.body).user.avatar_seed).toBe('abc123xyz');
    expect(meResponseSchema.parse((await tutor.get('/auth/me')).body).user.avatar_seed).toBe('abc123xyz');

    const reset = await tutor.patch('/auth/me/avatar', { avatar_seed: null }).expect(200);
    expect(meResponseSchema.parse(reset.body).user.avatar_seed).toBeNull();
  });

  it('Orang Tua boleh; Admin ditolak 403', async () => {
    const parent = await as.parentA(t.app);
    await parent.patch('/auth/me/avatar', { avatar_seed: 'parent01' }).expect(200);
    await parent.patch('/auth/me/avatar', { avatar_seed: null }).expect(200);

    const admin = await as.admin(t.app);
    expect((await admin.patch('/auth/me/avatar', { avatar_seed: 'admin001' })).status).toBe(403);
  });

  it('seed tidak valid atau field asing → 422', async () => {
    const tutor = await as.tutorA(t.app);
    for (const body of [{ avatar_seed: 'AB' }, { avatar_seed: '<script>' }, { avatar_seed: 'x'.repeat(33) }, { avatar_seed: 'abc123', role: 'admin' }]) {
      expect((await tutor.patch('/auth/me/avatar', body)).status).toBe(422);
    }
  });
});

describe('login Orang Tua (satu ID Akses)', () => {
  it('berhasil dengan kode fixture; normalisasi huruf kecil/spasi/tanda hubung', async () => {
    const res = await (await new TestClient(t.app).init()).post('/auth/parent-access', {
      access_code: '  mumtaz demo-parent access-only ',
    });
    expect(res.status).toBe(200);
    expect(loginResponseSchema.parse(res.body).user).toEqual({
      id: USER_IDS.parentA,
      must_change_password: false,
      full_name: 'Sari',
      role: 'parent',
      avatar_seed: null,
    });
  });

  it('kode salah → 401 generik', async () => {
    const res = await (await new TestClient(t.app).init()).post('/auth/parent-access', { access_code: 'SALAH-1234' });
    expect(res.status).toBe(401);
    expect(errorCode(res.body)).toBe('UNAUTHENTICATED');
  });

  it('DB hanya menyimpan digest HMAC-SHA-256 (64 hex), bukan kode mentah', async () => {
    const [row] = await t.database.db.select().from(users).where(eq(users.id, USER_IDS.parentA));
    expect(row?.parent_access_code_hash).toBe(
      digestParentAccessCode('MUMTAZ-DEMO-PARENT-ACCESS-ONLY', testEnvSource.PARENT_ACCESS_CODE_PEPPER),
    );
    expect(row?.parent_access_code_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain('MUMTAZ-DEMO');
  });

  it('kode baru: 128-bit base32 Crockford berkelompok, unik', () => {
    const codes = new Set(Array.from({ length: 50 }, generateParentAccessCode));
    expect(codes.size).toBe(50);
    for (const code of codes) {
      expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{2}$/);
    }
  });
});

describe('login dikunci per portal (app terisolasi: percobaan gagal tidak menghabiskan limiter suite)', () => {
  let portal: TestApp;
  beforeAll(async () => {
    portal = await createTestApp({ env: { AUTH_RATE_LIMIT_MAX: '50' } });
  });
  afterAll(async () => {
    await portal.close();
  });

    it('akun parent tidak bisa login lewat portal staf', async () => {
      for (const staffPortal of ['admin', 'tutor']) {
        const res = await (await new TestClient(portal.app).init()).post(`/auth/login/${staffPortal}`, { username: 'parent-a', password: 'x' });
        expect(res.status).toBe(401);
      }
    });

    it('akun tutor ditolak di portal admin dengan pesan generik yang sama', async () => {
      const client = await new TestClient(portal.app).init();
      const wrongPortal = await client.post('/auth/login/admin', {
        username: 'farhan',
        password: TEST_ONLY_CREDENTIALS.tutorPassword,
      });
      const unknown = await (await new TestClient(portal.app).init()).post('/auth/login/admin', { username: 'tidak.ada', password: 'x' });
      expect(wrongPortal.status).toBe(401);
      expect(wrongPortal.body).toEqual(unknown.body);
      // Tidak ada sesi terautentikasi yang terbentuk.
      expect((await client.get('/auth/me')).status).toBe(401);
    });

    it('akun admin ditolak di portal tutor dengan pesan generik yang sama', async () => {
      const wrongPortal = await (await new TestClient(portal.app).init()).post('/auth/login/tutor', {
        username: TEST_ONLY_CREDENTIALS.adminUsername,
        password: TEST_ONLY_CREDENTIALS.adminPassword,
      });
      const unknown = await (await new TestClient(portal.app).init()).post('/auth/login/tutor', { username: 'tidak.ada', password: 'x' });
      expect(wrongPortal.status).toBe(401);
      expect(wrongPortal.body).toEqual(unknown.body);
    });

    it('admin berhasil login lewat portal admin', async () => {
      const res = await (await new TestClient(portal.app).init()).post('/auth/login/admin', {
        username: TEST_ONLY_CREDENTIALS.adminUsername,
        password: TEST_ONLY_CREDENTIALS.adminPassword,
      });
      expect(res.status).toBe(200);
      expect(loginResponseSchema.parse(res.body).user.role).toBe('admin');
    });

    it('endpoint lama /auth/login sudah tidak tersedia', async () => {
      const res = await (await new TestClient(portal.app).init()).post('/auth/login', {
        username: TEST_ONLY_CREDENTIALS.adminUsername,
        password: TEST_ONLY_CREDENTIALS.adminPassword,
      });
      expect(res.status).toBe(404);
    });
});

describe('rate limit autentikasi', () => {
  it('percobaan gagal melebihi batas → 429 RATE_LIMITED (per username)', async () => {
    const limited = await createTestApp({ env: { AUTH_RATE_LIMIT_MAX: '3' } });
    try {
      for (let i = 0; i < 3; i += 1) {
        const res = await (await new TestClient(limited.app).init()).post('/auth/login/tutor', { username: 'noreen', password: 'salah' });
        expect(res.status).toBe(401);
      }
      // Limiter dipakai bersama: percobaan berikutnya di portal admin pun ikut diblokir.
      const blocked = await (await new TestClient(limited.app).init()).post('/auth/login/admin', {
        username: 'noreen',
        password: TEST_ONLY_CREDENTIALS.tutorPassword,
      });
      expect(blocked.status).toBe(429);
      expect(errorCode(blocked.body)).toBe('RATE_LIMITED');
    } finally {
      await limited.close();
    }
  });

  it('parent-access dibatasi per IP walau kode berbeda-beda', async () => {
    const limited = await createTestApp({ env: { AUTH_RATE_LIMIT_MAX: '3' } });
    try {
      for (let i = 0; i < 3; i += 1) {
        await (await new TestClient(limited.app).init()).post('/auth/parent-access', { access_code: `TEBAK-${i}` }).expect(401);
      }
      const blocked = await (await new TestClient(limited.app).init()).post('/auth/parent-access', {
        access_code: 'MUMTAZ-DEMO-PARENT-ACCESS-ONLY',
      });
      expect(blocked.status).toBe(429);
    } finally {
      await limited.close();
    }
  });
});

describe('PATCH /tutor/me/password (tab Profil)', () => {
  it('password lama salah, format baru lemah, atau sama dengan lama → 422', async () => {
    const tutor = await as.tutorB(t.app);
    const wrong = await tutor.patch('/tutor/me/password', { current_password: 'salah', new_password: 'Password-baru-123' });
    expect(wrong.status).toBe(422);
    expect(wrong.body.error.details[0].field).toBe('current_password');
    await tutor.get('/auth/me').expect(200);

    const weak = await tutor.patch('/tutor/me/password', {
      current_password: TEST_ONLY_CREDENTIALS.tutorPassword,
      new_password: 'tanpasimbol1',
    });
    expect(weak.status).toBe(422);
    expect(weak.body.error.details[0].field).toBe('new_password');

    const same = await tutor.patch('/tutor/me/password', {
      current_password: TEST_ONLY_CREDENTIALS.tutorPassword,
      new_password: TEST_ONLY_CREDENTIALS.tutorPassword,
    });
    expect(same.status).toBe(422);
  });

  it('berhasil: CSRF baru, session lain dicabut, password baru berlaku', async () => {
    const isolated = await createTestApp();
    try {
      const device1 = await as.tutorA(isolated.app);
      const device2 = await as.tutorA(isolated.app);

      const res = await device1.patch('/tutor/me/password', {
        current_password: TEST_ONLY_CREDENTIALS.tutorPassword,
        new_password: 'Password-baru-2026',
      });
      expect(res.status).toBe(200);
      expect(res.body.csrf_token).not.toBe(device1.csrf);
      device1.csrf = res.body.csrf_token as string;

      await device1.get('/auth/me').expect(200);
      await device2.get('/auth/me').expect(401);

      await new TestClient(isolated.app).login('farhan', 'Password-baru-2026');
      const old = await (await new TestClient(isolated.app).init()).post('/auth/login/tutor', {
        username: 'farhan',
        password: TEST_ONLY_CREDENTIALS.tutorPassword,
      });
      expect(old.status).toBe(401);
    } finally {
      await isolated.close();
    }
  });

  it('hanya untuk role tutor', async () => {
    const admin = await as.admin(t.app);
    const res = await admin.patch('/tutor/me/password', { current_password: 'a', new_password: 'Admin-baru-2026' });
    expect(res.status).toBe(403);
  });
});


describe('Kewajiban password pribadi', () => {
  it('akun baru dibatasi sampai password diganti; reset admin mengunci kembali', async () => {
    const isolated = await createTestApp();
    try {
      const admin = await as.admin(isolated.app);
      const created = await admin.post('/admin/tutors', { full_name: 'Tutor Baru', username: 'tutor.baru' }).expect(201);
      const { tutor, temporary_password } = created.body;
      const client = await new TestClient(isolated.app).login('tutor.baru', temporary_password);
      expect((await client.get('/auth/me')).body.user.must_change_password).toBe(true);
      for (const path of ['/tutor/dashboard/summary', '/tutor/periods', '/tutor/attendance-options', '/tutor/me/attendance', '/tutor/me/payroll']) {
        const denied = await client.get(path).expect(403);
        expect(errorCode(denied.body)).toBe('PASSWORD_CHANGE_REQUIRED');
      }
      await client.post('/tutor/attendance', {}).expect(403);
      await client.patch('/tutor/me/password', { current_password: 'wrong', new_password: 'Personal-password-123' }).expect(422);
      expect((await client.get('/auth/me')).body.user.must_change_password).toBe(true);
      const changed = await client.patch('/tutor/me/password', { current_password: temporary_password, new_password: 'Personal-password-123' }).expect(200);
      client.csrf = changed.body.csrf_token;
      expect((await client.get('/auth/me')).body.user.must_change_password).toBe(false);
      await client.get('/tutor/periods').expect(200);
      await client.post('/auth/logout').expect(204);
      await client.login('tutor.baru', 'Personal-password-123');
      expect((await client.get('/auth/me')).body.user.must_change_password).toBe(false);
      const reset = await admin.post('/admin/tutors/' + tutor.id + '/reset-password').expect(200);
      await client.get('/auth/me').expect(401);
      await client.login('tutor.baru', reset.body.temporary_password);
      expect((await client.get('/auth/me')).body.user.must_change_password).toBe(true);
      await client.get('/tutor/periods').expect(403);
      await client.post('/auth/logout').expect(204);
    } finally { await isolated.close(); }
  });
});

describe('PATCH /parent/me/access-code (tab Profil Orang Tua)', () => {
  it('ID Akses saat ini salah atau format baru tidak memenuhi aturan → 422', async () => {
    const parent = await as.parentB(t.app);
    const wrong = await parent.patch('/parent/me/access-code', {
      current_access_code: 'SALAH-1234',
      new_access_code: 'Bunda@26',
    });
    expect(wrong.status).toBe(422);
    expect(wrong.body.error.details[0].field).toBe('current_access_code');
    await parent.get('/auth/me').expect(200);

    const weak = await parent.patch('/parent/me/access-code', {
      current_access_code: 'MUMTAZ-DEMO-PARENT-B-ACCESS-ONLY',
      new_access_code: 'tanpasimbol1',
    });
    expect(weak.status).toBe(422);
    expect(weak.body.error.details[0].field).toBe('new_access_code');
  });

  it('berhasil: CSRF baru, session lain dicabut, ID Akses baru berlaku, dan duplikat antar wali ditolak aman', async () => {
    const isolated = await createTestApp();
    try {
      const device1 = await as.parentA(isolated.app);
      const device2 = await as.parentA(isolated.app);

      const res = await device1.patch('/parent/me/access-code', {
        current_access_code: 'MUMTAZ-DEMO-PARENT-ACCESS-ONLY',
        new_access_code: 'Sari@2026',
      });
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.csrf_token).not.toBe(device1.csrf);
      device1.csrf = res.body.csrf_token as string;

      await device1.get('/auth/me').expect(200);
      await device2.get('/auth/me').expect(401);

      await new TestClient(isolated.app).loginParent('Sari@2026');
      const old = await (await new TestClient(isolated.app).init()).post('/auth/parent-access', {
        access_code: 'MUMTAZ-DEMO-PARENT-ACCESS-ONLY',
      });
      expect(old.status).toBe(401);

      // Wali lain tidak boleh memakai ID Akses yang sama (setelah normalisasi).
      const parentB = await as.parentB(isolated.app);
      const duplicate = await parentB.patch('/parent/me/access-code', {
        current_access_code: 'MUMTAZ-DEMO-PARENT-B-ACCESS-ONLY',
        new_access_code: 'SARI@2026',
      });
      expect(duplicate.status).toBe(409);
      expect(duplicate.body.error).toMatchObject({
        code: 'CONFLICT',
        details: [{ field: 'new_access_code' }],
      });
      expect(JSON.stringify(duplicate.body)).not.toMatch(/users_parent_access_code_hash_key|duplicate key|Sari/);
    } finally {
      await isolated.close();
    }
  });

  it('hanya untuk role parent', async () => {
    const admin = await as.admin(t.app);
    const res = await admin.patch('/parent/me/access-code', {
      current_access_code: 'LAMA',
      new_access_code: 'Admin@26',
    });
    expect(res.status).toBe(403);
  });
});

describe('Kewajiban ID Akses pribadi Orang Tua', () => {
  it('akun baru dibatasi sampai ID Akses diganti; rotasi Admin mengunci kembali', async () => {
    const isolated = await createTestApp();
    try {
      const admin = await as.admin(isolated.app);
      const created = await admin
        .post('/admin/parents', {
          full_name: 'Wali Baru',
          student_links: [{ student_id: STUDENT_IDS.murid2, relationship: 'ibu' }],
        })
        .expect(201);
      const { parent, access_code } = created.body;

      const client = await new TestClient(isolated.app).loginParent(access_code);
      expect((await client.get('/auth/me')).body.user.must_change_password).toBe(true);

      for (const path of [
        '/parent/periods',
        '/parent/me/students',
        `/parent/dashboard/summary?student_id=${STUDENT_IDS.murid2}&period=2026-10`,
        `/parent/students/${STUDENT_IDS.murid2}/progress?period=2026-10`,
        `/parent/students/${STUDENT_IDS.murid2}/billing?period=2026-10`,
        `/parent/students/${STUDENT_IDS.murid2}/summaries?period=2026-10`,
      ]) {
        const denied = await client.get(path).expect(403);
        expect(errorCode(denied.body)).toBe('PASSWORD_CHANGE_REQUIRED');
      }
      const postDenied = await client.post(`/parent/students/${STUDENT_IDS.murid2}/summaries/monthly`, { period: '2026-10' }).expect(403);
      expect(errorCode(postDenied.body)).toBe('PASSWORD_CHANGE_REQUIRED');

      await client
        .patch('/parent/me/access-code', { current_access_code: 'SALAH', new_access_code: 'Wali@2026' })
        .expect(422);
      expect((await client.get('/auth/me')).body.user.must_change_password).toBe(true);

      const changed = await client
        .patch('/parent/me/access-code', { current_access_code: access_code, new_access_code: 'Wali@2026' })
        .expect(200);
      client.csrf = changed.body.csrf_token;
      expect((await client.get('/auth/me')).body.user.must_change_password).toBe(false);
      await client.get('/parent/me/students').expect(200);

      await client.post('/auth/logout').expect(204);
      await client.loginParent('Wali@2026');
      expect((await client.get('/auth/me')).body.user.must_change_password).toBe(false);

      // Admin merotasi ID Akses (mis. orang tua lupa): sesi aktif dicabut & wajib buat ID Akses baru lagi.
      const rotated = await admin.post(`/admin/parents/${parent.id}/rotate-access-code`).expect(200);
      await client.get('/auth/me').expect(401);
      await client.loginParent(rotated.body.access_code);
      expect((await client.get('/auth/me')).body.user.must_change_password).toBe(true);
      const relocked = await client.get('/parent/me/students').expect(403);
      expect(errorCode(relocked.body)).toBe('PASSWORD_CHANGE_REQUIRED');
      await client.post('/auth/logout').expect(204);
    } finally {
      await isolated.close();
    }
  });
});
