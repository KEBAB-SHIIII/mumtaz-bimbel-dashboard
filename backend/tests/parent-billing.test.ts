import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { billingResponseSchema, parentBillingResponseSchema } from '@mumtaz/contracts';
import { SESSION_IDS, STUDENT_IDS } from '@mumtaz/contracts/fixtures';
import { as, createTestApp, type TestApp, type TestClient } from './helpers/test-app.js';

let t: TestApp;
let admin: TestClient;
let parentA: TestClient;
let parentB: TestClient;

beforeAll(async () => {
  t = await createTestApp();
  admin = await as.admin(t.app);
  parentA = await as.parentA(t.app);
  parentB = await as.parentB(t.app);
});
afterAll(() => t.close());

const billingPath = (studentId: string, period = '2026-10') => `/parent/students/${studentId}/billing?period=${period}`;

describe('Tagihan Orang Tua (GET /parent/students/:id/billing)', () => {
  it('sama persis dengan Penagihan Admin untuk anak yang sama (tarif snapshot, hanya sesi dihitung)', async () => {
    const res = await parentA.get(billingPath(STUDENT_IDS.murid1)).expect(200);
    const body = parentBillingResponseSchema.parse(res.body);
    expect(body).toMatchObject({ period: '2026-10', student_id: STUDENT_IDS.murid1, sessions: 2, total_amount: '180000', pending_sessions: 0 });
    expect(body.lines.map((line) => [line.session_id, line.amount])).toEqual([
      [SESSION_IDS.s01, '90000'],
      [SESSION_IDS.s05, '90000'],
    ]);

    const adminView = billingResponseSchema.parse(
      (await admin.get(`/admin/billing?period=2026-10&student_id=${STUDENT_IDS.murid1}`).expect(200)).body,
    ).families[0]?.students[0];
    expect(body.total_amount).toBe(adminView?.total_amount);
    expect(body.lines.map((line) => line.amount)).toEqual(adminView?.lines.map((line) => line.amount));
  });

  it('pending & perlu revisi dihitung sebagai menunggu validasi; ditolak tidak masuk ke mana pun', async () => {
    // murid3 Oktober: s11 approved, s03 revision_requested, s10 pending, s04 rejected.
    const body = parentBillingResponseSchema.parse((await parentB.get(billingPath(STUDENT_IDS.murid3)).expect(200)).body);
    expect(body).toMatchObject({ sessions: 1, total_amount: '80000', pending_sessions: 2 });
    expect(body.lines.map((line) => line.session_id)).toEqual([SESSION_IDS.s11]);
  });

  it('tidak membocorkan field internal (nama wali, sumber kelas, peringatan, potongan/honor)', async () => {
    const res = await parentA.get(billingPath(STUDENT_IDS.murid1)).expect(200);
    expect(JSON.stringify(res.body)).not.toMatch(/parent_names|grade_source|warnings|admin_fee|net_amount|gross/);
  });

  it('periode tanpa sesi dihitung → total 0, bukan 404', async () => {
    const body = parentBillingResponseSchema.parse((await parentA.get(billingPath(STUDENT_IDS.murid1, '2027-01')).expect(200)).body);
    expect(body).toMatchObject({ sessions: 0, total_amount: '0', pending_sessions: 0, lines: [] });
  });

  it('anak orang tua lain → 403', async () => {
    expect((await parentA.get(billingPath(STUDENT_IDS.murid3))).status).toBe(403);
    expect((await parentB.get(billingPath(STUDENT_IDS.murid1))).status).toBe(403);
  });

  it('periode wajib & valid → 422', async () => {
    expect((await parentA.get(`/parent/students/${STUDENT_IDS.murid1}/billing`)).status).toBe(422);
    expect((await parentA.get(billingPath(STUDENT_IDS.murid1, '2026-13'))).status).toBe(422);
  });
});
