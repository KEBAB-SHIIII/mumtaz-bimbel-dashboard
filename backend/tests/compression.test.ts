import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TUTOR_IDS, USER_IDS } from '@mumtaz/contracts/fixtures';
import { as, createTestApp, type TestApp, type TestClient } from './helpers/test-app.js';

interface StoredSessionRow {
  sid: string;
  sess: { userId?: string; cookie?: Record<string, unknown> };
  expire: Date | string;
}

let t: TestApp;
let admin: TestClient;

function binaryParser(response: request.Response, callback: (error: Error | null, body?: Buffer) => void) {
  const chunks: Buffer[] = [];
  response.on('data', (chunk: Buffer) => chunks.push(chunk));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
}

async function storedSessions(): Promise<StoredSessionRow[]> {
  const { rows } = await t.database.sessionPool.query('SELECT sid, sess, expire FROM app_sessions');
  return rows.map((row) => {
    const raw = row as { sid: string; sess: unknown; expire: Date | string };
    return {
      sid: raw.sid,
      sess: typeof raw.sess === 'string' ? (JSON.parse(raw.sess) as StoredSessionRow['sess']) : (raw.sess as StoredSessionRow['sess']),
      expire: raw.expire,
    };
  });
}

beforeAll(async () => {
  t = await createTestApp();
  admin = await as.admin(t.app);
});
afterAll(() => t.close());

describe('kompresi HTTP (compression middleware)', () => {
  it('mengompresi respons JSON besar (> 1 KB) dengan gzip dan tetap bisa dibaca klien', async () => {
    const res = await admin
      .get('/admin/billing?period=2026-10')
      .set('Accept-Encoding', 'gzip')
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      })
      .expect(200);

    expect(res.headers['content-encoding']).toBe('gzip');
    expect(res.headers['vary']).toMatch(/Accept-Encoding/);
    const body = (res.body as Buffer).toString('utf8');
    expect(Buffer.byteLength(body)).toBeGreaterThan(1024);
    expect(() => JSON.parse(body)).not.toThrow();
  });

  it('tidak mengompresi respons kecil (< 1 KB) maupun PDF', async () => {
    const health = await request(t.app).get('/api/v1/health').set('Accept-Encoding', 'gzip').expect(200);
    expect(health.headers['content-encoding']).toBeUndefined();

    const pdf = await admin
      .get(`/admin/billing/families/${USER_IDS.parentA}/invoice.pdf?period=2026-10`)
      .set('Accept-Encoding', 'gzip')
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['content-encoding']).toBeUndefined();
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  });
});

describe('session rolling selektif (tanpa tulis di setiap GET)', () => {
  it('GET tanpa perubahan tidak menulis ulang app_sessions dan tidak mengirim Set-Cookie', async () => {
    const client = await as.tutorA(t.app);
    const row = (await storedSessions()).find((session) => session.sess.userId === USER_IDS.tutorA);
    expect(row).toBeDefined();
    if (!row) return;

    // Marker expire DB sengaja di bawah 7 hari tetapi cookie browser masih penuh:
    // GET biasa tidak boleh menyentuh baris ini sama sekali.
    const marker = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    await t.database.sessionPool.query('UPDATE app_sessions SET expire = to_timestamp($1) WHERE sid = $2', [
      marker.getTime() / 1000,
      row.sid,
    ]);
    const expireEpoch = async () => {
      const { rows } = await t.database.sessionPool.query(
        'SELECT EXTRACT(EPOCH FROM expire) AS epoch FROM app_sessions WHERE sid = $1',
        [row.sid],
      );
      return Number((rows[0] as { epoch: string | number }).epoch) * 1000;
    };
    const before = await expireEpoch();

    const res = await client.get('/auth/me').expect(200);
    expect(res.headers['set-cookie']).toBeUndefined();

    const after = await expireEpoch();
    expect(Math.abs(after - before)).toBeLessThan(2000);
  });

  it('memperpanjang session dan mengirim cookie baru hanya saat sisa masa aktif < 50% maxAge', async () => {
    const client = await as.tutorB(t.app);
    const row = (await storedSessions()).find((session) => session.sess.userId === USER_IDS.tutorB);
    expect(row).toBeDefined();
    if (!row) return;

    const nearExpiry = new Date(Date.now() + 60 * 60 * 1000);
    const sess = {
      ...row.sess,
      cookie: { ...row.sess.cookie, expires: nearExpiry.toISOString() },
    };
    await t.database.sessionPool.query('UPDATE app_sessions SET sess = $1, expire = to_timestamp($2) WHERE sid = $3', [
      sess,
      nearExpiry.getTime() / 1000,
      row.sid,
    ]);

    const refreshed = await client.get('/auth/me').expect(200);
    const setCookie = refreshed.headers['set-cookie'] as unknown as string[] | undefined;
    expect(setCookie?.some((value) => value.startsWith('mumtaz.sid='))).toBe(true);

    const after = await t.database.sessionPool.query(
      'SELECT EXTRACT(EPOCH FROM expire) AS epoch FROM app_sessions WHERE sid = $1',
      [row.sid],
    );
    const expireAfter = Number((after.rows[0] as { epoch: string | number }).epoch) * 1000;
    expect(expireAfter).toBeGreaterThan(Date.now() + 6 * 24 * 60 * 60 * 1000);

    // Request berikutnya kembali tenang (tidak menulis/mengirim cookie lagi).
    const calmed = await client.get('/auth/me').expect(200);
    expect(calmed.headers['set-cookie']).toBeUndefined();
  });

  it('pencabutan kredensial tetap instan (session dihancurkan real-time)', async () => {
    const revoked = await as.tutorA(t.app);
    const adminClient = await as.admin(t.app);
    await adminClient.post(`/admin/tutors/${TUTOR_IDS.tutorA}/reset-password`).expect(200);
    await revoked.get('/auth/me').expect(401);
  });
});
