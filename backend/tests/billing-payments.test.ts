import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { billingFamilySchema, billingResponseSchema, parentBillingResponseSchema, parentBillsResponseSchema } from '@mumtaz/contracts';
import { STUDENT_IDS, SUBJECT_IDS, TUTOR_IDS, USER_IDS } from '@mumtaz/contracts/fixtures';
import { billingPayments } from '../src/db/schema.js';
import { API, as, createTestApp, type TestApp, type TestClient } from './helpers/test-app.js';

let t: TestApp;
let admin: TestClient;
let parentA: TestClient;

const SARI = USER_IDS.parentA; // keluarga Sari → Aisyah (Oktober 2026: 2 sesi, Rp180.000)
const paymentPath = `/admin/billing/families/${SARI}/payment`;

beforeAll(async () => {
  t = await createTestApp();
  admin = await as.admin(t.app);
  parentA = await as.parentA(t.app);
});
afterAll(() => t.close());

async function family(period = '2026-10') {
  const body = billingResponseSchema.parse((await admin.get(`/admin/billing?period=${period}`).expect(200)).body);
  const found = body.families.find((item) => item.family_id === SARI);
  if (!found) throw new Error('keluarga Sari tidak ada');
  return { body, family: found };
}

async function parentBills() {
  return parentBillsResponseSchema.parse((await parentA.get(`/parent/students/${STUDENT_IDS.murid1}/bills`).expect(200)).body);
}

describe('Status lunas tagihan (D-30)', () => {
  it('awal: semua tagihan belum lunas; daftar bulan orang tua terbaru dulu dan sama dengan Penagihan Admin', async () => {
    const { body, family: sari } = await family();
    expect(sari).toMatchObject({ payment_status: 'unpaid', paid_on: null, outstanding_amount: '180000' });
    expect(body).toMatchObject({ paid_amount: '0', outstanding_amount: body.total_amount });

    const bills = await parentBills();
    expect(bills.bills.map((bill) => [bill.period, bill.total_amount, bill.payment_status])).toEqual([
      ['2026-11', '90000', 'unpaid'],
      ['2026-10', '180000', 'unpaid'],
    ]);
  });

  it('tandai lunas keluarga → anak & keluarga lunas, tanggal bayar tersimpan, orang tua melihat Lunas', async () => {
    const res = await admin.post(paymentPath, { period: '2026-10', paid_on: '2026-11-03', expected_total_amount: '180000' }).expect(200);
    const sari = billingFamilySchema.parse(res.body);
    expect(sari).toMatchObject({ payment_status: 'paid', paid_on: '2026-11-03', outstanding_amount: '0' });
    expect(sari.students[0]?.payment).toEqual({ status: 'paid', paid_amount: '180000', paid_on: '2026-11-03', outstanding_amount: '0' });

    const october = (await parentBills()).bills.find((bill) => bill.period === '2026-10');
    expect(october).toMatchObject({ payment_status: 'paid', paid_on: '2026-11-03', outstanding_amount: '0' });
    const detail = parentBillingResponseSchema.parse((await parentA.get(`/parent/students/${STUDENT_IDS.murid1}/billing?period=2026-10`).expect(200)).body);
    expect(detail).toMatchObject({ payment_status: 'paid', paid_on: '2026-11-03' });
  });

  it('sesi baru disetujui setelah lunas → kurang bayar; perbarui pelunasan → lunas lagi tanpa menghapus riwayat', async () => {
    const created = await admin.post('/admin/attendance', {
      tutor_id: TUTOR_IDS.tutorA, student_id: STUDENT_IDS.murid1, subject_ids: [SUBJECT_IDS.matematika],
      lesson_date: '2026-10-20', start_time: '16:00', end_time: '17:00', learning_material: 'Latihan berhitung',
      learning_notes: 'Catatan latihan berhitung: siswa berlatih operasi hitung dengan cukup teliti dan menyelesaikan soal latihan tepat waktu.',
    }).expect(201);
    await admin.patch(`/admin/attendance/${created.body.id as string}/validity`, { validity: 'valid' }).expect(200);

    const { family: changed } = await family();
    expect(changed.payment_status).toBe('mismatch');
    expect(Number(changed.outstanding_amount)).toBe(Number(changed.total_amount) - 180000);
    expect((await parentBills()).bills.find((bill) => bill.period === '2026-10')?.payment_status).toBe('mismatch');

    // Total lama (usang) ditolak.
    expect((await admin.post(paymentPath, { period: '2026-10', paid_on: '2026-11-10', expected_total_amount: '180000' })).status).toBe(409);
    const renewed = billingFamilySchema.parse(
      (await admin.post(paymentPath, { period: '2026-10', paid_on: '2026-11-10', expected_total_amount: changed.total_amount }).expect(200)).body,
    );
    expect(renewed).toMatchObject({ payment_status: 'paid', paid_on: '2026-11-10', outstanding_amount: '0' });

    const rows = await t.database.db.select().from(billingPayments).where(eq(billingPayments.student_id, STUDENT_IDS.murid1));
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.cancelled_at === null)).toHaveLength(1);
    expect(rows.find((row) => row.cancelled_at !== null)?.cancelled_by).toBe(USER_IDS.admin);
  });

  it('batalkan lunas → belum lunas lagi; riwayat tetap ada; batal kedua kali → 404', async () => {
    const res = await admin.delete(`${paymentPath}?period=2026-10`).expect(200);
    expect(billingFamilySchema.parse(res.body)).toMatchObject({ payment_status: 'unpaid', paid_on: null });
    const rows = await t.database.db.select().from(billingPayments).where(eq(billingPayments.student_id, STUDENT_IDS.murid1));
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.cancelled_at !== null)).toBe(true);
    expect((await admin.delete(`${paymentPath}?period=2026-10`)).status).toBe(404);
  });

  it('validasi: tanggal bayar di masa depan → 422; keluarga tanpa tagihan → 404; periode wajib', async () => {
    expect((await admin.post(paymentPath, { period: '2026-10', paid_on: '2026-12-01', expected_total_amount: '0' })).status).toBe(422);
    expect((await admin.post(`/admin/billing/families/${USER_IDS.dedi}/payment`, { period: '2026-10', paid_on: '2026-11-01', expected_total_amount: '0' })).status).toBe(404);
    expect((await admin.post(paymentPath, { paid_on: '2026-11-01', expected_total_amount: '0' })).status).toBe(422);
    expect((await admin.delete(paymentPath)).status).toBe(422);
  });

  it('keamanan: tutor & orang tua tidak bisa menandai lunas; tanpa CSRF ditolak; orang tua tidak melihat anak lain', async () => {
    const tutor = await as.tutorA(t.app);
    const body = { period: '2026-10', paid_on: '2026-11-01', expected_total_amount: '180000' };
    expect((await tutor.post(paymentPath, body)).status).toBe(403);
    expect((await parentA.post(paymentPath, body)).status).toBe(403);
    expect((await parentA.delete(`${paymentPath}?period=2026-10`)).status).toBe(403);
    expect((await admin.agent.post(`${API}${paymentPath}`).send(body)).status).toBe(403);
    expect((await parentA.get(`/parent/students/${STUDENT_IDS.murid3}/bills`)).status).toBe(403);
  });
});
