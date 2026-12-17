import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import {
  billingFamilySchema,
  billingResponseSchema,
  parentBillingResponseSchema,
  parentBillsResponseSchema,
} from '@mumtaz/contracts';
import { SESSION_IDS, STUDENT_IDS, SUBJECT_IDS, TUTOR_IDS, USER_IDS } from '@mumtaz/contracts/fixtures';
import { sessionPayments } from '../src/db/schema.js';
import { prepareInvoiceFamily } from '../src/services/billing/invoice-pdf.js';
import { API, as, createTestApp, type TestApp, type TestClient } from './helpers/test-app.js';

let t: TestApp;
let admin: TestClient;
let parentA: TestClient;

const SARI = USER_IDS.parentA; // keluarga Sari -> Aisyah (Oktober 2026: s01 Rp90.000, s05 Rp90.000)
const paymentPath = `/admin/billing/families/${SARI}/payment`;
const invoicePath = `/admin/billing/families/${SARI}/invoice.pdf`;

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

async function parentBilling(period = '2026-10') {
  return parentBillingResponseSchema.parse(
    (await parentA.get(`/parent/students/${STUDENT_IDS.murid1}/billing?period=${period}`).expect(200)).body,
  );
}

describe('Status lunas tagihan per sesi (Opsi 1)', () => {
  let addedSessionId = '';

  it('awal: seluruh sesi berstatus belum lunas dan sama antara Admin dan Orang Tua', async () => {
    const { body, family: sari } = await family();
    expect(sari).toMatchObject({
      payment_status: 'unpaid',
      paid_sessions: 0,
      paid_amount: '0',
      paid_on: null,
      outstanding_amount: '180000',
    });
    expect(sari.students[0]?.lines.map((line) => [line.session_id, line.payment.status])).toEqual([
      [SESSION_IDS.s01, 'unpaid'],
      [SESSION_IDS.s05, 'unpaid'],
    ]);
    expect(body).toMatchObject({ paid_amount: '0', outstanding_amount: body.total_amount });

    const bills = await parentBills();
    expect(bills.bills.map((bill) => [bill.period, bill.total_amount, bill.payment_status, bill.paid_sessions])).toEqual([
      ['2026-11', '90000', 'unpaid', 0],
      ['2026-10', '180000', 'unpaid', 0],
    ]);
  });

  it('tandai lunas sebagian sesi -> status partial, tidak bisa hapus/ubah validitas sesi lunas, PDF default hanya sesi belum lunas', async () => {
    const res = await admin
      .post(paymentPath, {
        period: '2026-10',
        paid_on: '2026-11-03',
        session_ids: [SESSION_IDS.s01],
        expected_amount: '90000',
      })
      .expect(200);

    const sari = billingFamilySchema.parse(res.body);
    expect(sari).toMatchObject({
      payment_status: 'partial',
      paid_sessions: 1,
      paid_amount: '90000',
      paid_on: '2026-11-03',
      outstanding_amount: '90000',
    });
    const lineS01 = sari.students[0]?.lines.find((l) => l.session_id === SESSION_IDS.s01);
    const lineS05 = sari.students[0]?.lines.find((l) => l.session_id === SESSION_IDS.s05);
    expect(lineS01?.payment).toEqual({
      status: 'paid',
      paid_amount: '90000',
      paid_on: '2026-11-03',
      outstanding_amount: '0',
    });
    expect(lineS05?.payment).toEqual({
      status: 'unpaid',
      paid_amount: null,
      paid_on: null,
      outstanding_amount: '90000',
    });

    const pBills = await parentBills();
    expect(pBills.bills.find((b) => b.period === '2026-10')).toMatchObject({
      payment_status: 'partial',
      paid_sessions: 1,
      paid_amount: '90000',
      outstanding_amount: '90000',
    });
    const pDetail = await parentBilling('2026-10');
    expect(pDetail).toMatchObject({
      payment_status: 'partial',
      paid_sessions: 1,
      paid_amount: '90000',
      outstanding_amount: '90000',
    });
    expect(pDetail.lines.map((l) => [l.session_id, l.payment.status])).toEqual([
      [SESSION_IDS.s01, 'paid'],
      [SESSION_IDS.s05, 'unpaid'],
    ]);

    // Guard integritas finansial: sesi yang sudah lunas tidak boleh dihapus atau dikeluarkan dari valid.
    expect((await admin.delete(`/admin/attendance/${SESSION_IDS.s01}`)).status).toBe(409);
    expect((await admin.patch(`/admin/attendance/${SESSION_IDS.s01}/validity`, { validity: 'needs_revision' })).status).toBe(409);

    // PDF Opsi B: scope default (unpaid) menyaring hanya sesi belum lunas (s05).
    const preparedUnpaid = prepareInvoiceFamily(sari, 'unpaid');
    expect(preparedUnpaid.family.sessions).toBe(1);
    expect(preparedUnpaid.family.total_amount).toBe('90000');
    expect(preparedUnpaid.family.students[0]?.lines.map((l) => l.session_id)).toEqual([SESSION_IDS.s05]);

    const pdfUnpaid = await admin.get(`${invoicePath}?period=2026-10`).expect(200);
    expect(pdfUnpaid.headers['content-disposition']).toBe('attachment; filename="Tagihan Sari (Belum Lunas) - Oktober 2026.pdf"');

    const pdfAll = await admin.get(`${invoicePath}?period=2026-10&scope=all`).expect(200);
    expect(pdfAll.headers['content-disposition']).toBe('attachment; filename="Tagihan Sari - Oktober 2026.pdf"');
  });

  it('lunasi sisa sesi -> lunas penuh (PDF unpaid ditolak 409, PDF all tetap 200); sesi baru masuk tetap menjaga lunas sesi lama', async () => {
    const fullRes = await admin
      .post(paymentPath, {
        period: '2026-10',
        paid_on: '2026-11-04',
        session_ids: [SESSION_IDS.s05],
        expected_amount: '90000',
      })
      .expect(200);
    const full = billingFamilySchema.parse(fullRes.body);
    expect(full).toMatchObject({
      payment_status: 'paid',
      paid_sessions: 2,
      paid_amount: '180000',
      paid_on: '2026-11-04',
      outstanding_amount: '0',
    });

    // Sudah lunas semua: cetak invoice belum lunas -> 409; cetak semua sesi -> 200.
    expect((await admin.get(`${invoicePath}?period=2026-10`)).status).toBe(409);
    await admin.get(`${invoicePath}?period=2026-10&scope=all`).expect(200);

    // Tutor/Admin tambah sesi ke-3 di Oktober -> status keluarga menjadi partial (2/3 lunas), s01 & s05 tetap paid.
    const created = await admin
      .post('/admin/attendance', {
        tutor_id: TUTOR_IDS.tutorA,
        student_id: STUDENT_IDS.murid1,
        subject_ids: [SUBJECT_IDS.matematika],
        lesson_date: '2026-10-20',
        start_time: '16:00',
        end_time: '17:00',
        learning_material: 'Latihan berhitung',
        learning_notes:
          'Catatan latihan berhitung: siswa berlatih operasi hitung dengan cukup teliti dan menyelesaikan soal latihan tepat waktu.',
      })
      .expect(201);
    addedSessionId = created.body.id as string;
    await admin.patch(`/admin/attendance/${addedSessionId}/validity`, { validity: 'valid' }).expect(200);

    const { family: afterNewSession } = await family();
    expect(afterNewSession.payment_status).toBe('partial');
    expect(afterNewSession.paid_sessions).toBe(2);
    expect(afterNewSession.paid_amount).toBe('180000');
    expect(Number(afterNewSession.outstanding_amount)).toBe(Number(afterNewSession.total_amount) - 180000);
    expect(afterNewSession.students[0]?.lines.find((l) => l.session_id === SESSION_IDS.s01)?.payment.status).toBe('paid');
    expect(afterNewSession.students[0]?.lines.find((l) => l.session_id === SESSION_IDS.s05)?.payment.status).toBe('paid');
    expect(afterNewSession.students[0]?.lines.find((l) => l.session_id === addedSessionId)?.payment.status).toBe('unpaid');
  });

  it('ubah durasi sesi lunas -> mismatch pada sesi tersebut saja; perbarui pelunasan menjaga riwayat; batal per sesi vs semua', async () => {
    // Ubah durasi s05 dari 90m (Rp90.000) menjadi 120m (Rp120.000) -> s05 menjadi mismatch (+Rp30.000).
    await admin
      .put(`/admin/attendance/${SESSION_IDS.s05}`, {
        tutor_id: TUTOR_IDS.tutorA,
        student_id: STUDENT_IDS.murid1,
        subject_ids: [SUBJECT_IDS.matematika],
        lesson_date: '2026-10-31',
        start_time: '15:00',
        end_time: '17:00',
        learning_material: 'Perkalian dasar 1-5',
        learning_notes:
          'Siswa berlatih perkalian dasar satu sampai lima beserta soal cerita sederhana selama dua jam dengan hasil yang baik.',
      })
      .expect(200);

    const { family: changed } = await family();
    expect(changed.payment_status).toBe('mismatch');
    expect(changed.students[0]?.lines.find((l) => l.session_id === SESSION_IDS.s01)?.payment.status).toBe('paid');
    expect(changed.students[0]?.lines.find((l) => l.session_id === SESSION_IDS.s05)?.payment).toMatchObject({
      status: 'mismatch',
      paid_amount: '90000',
      outstanding_amount: '30000',
    });

    // expected_amount usang ditolak (409).
    expect(
      (
        await admin.post(paymentPath, {
          period: '2026-10',
          paid_on: '2026-11-10',
          session_ids: [SESSION_IDS.s05, addedSessionId],
          expected_amount: '150000',
        })
      ).status,
    ).toBe(409);

    // Sesi yang sudah paid (s01) tidak boleh ditandai ulang (409); sesi keluarga lain (s11) -> 404.
    expect(
      (
        await admin.post(paymentPath, {
          period: '2026-10',
          paid_on: '2026-11-10',
          session_ids: [SESSION_IDS.s01],
          expected_amount: '90000',
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await admin.post(paymentPath, {
          period: '2026-10',
          paid_on: '2026-11-10',
          session_ids: [SESSION_IDS.s11],
          expected_amount: '80000',
        })
      ).status,
    ).toBe(404);

    // Perbarui s05 (Rp120.000) + lunasi addedSessionId (Rp60.000) = expected_amount Rp180.000 -> semua 3/3 lunas.
    const addedLine = changed.students[0]?.lines.find((l) => l.session_id === addedSessionId);
    const expectedSum = String(120000 + Number(addedLine?.amount ?? 0));
    const renewed = billingFamilySchema.parse(
      (
        await admin
          .post(paymentPath, {
            period: '2026-10',
            paid_on: '2026-11-10',
            session_ids: [SESSION_IDS.s05, addedSessionId],
            expected_amount: expectedSum,
          })
          .expect(200)
      ).body,
    );
    expect(renewed).toMatchObject({ payment_status: 'paid', paid_sessions: 3, paid_on: '2026-11-10', outstanding_amount: '0' });

    const s05Rows = await t.database.db.select().from(sessionPayments).where(eq(sessionPayments.lesson_session_id, SESSION_IDS.s05));
    expect(s05Rows).toHaveLength(2);
    expect(s05Rows.filter((r) => r.cancelled_at === null)).toHaveLength(1);
    expect(s05Rows.find((r) => r.cancelled_at !== null)?.cancelled_by).toBe(USER_IDS.admin);

    // Batalkan hanya 1 sesi (s05) -> kembali partial (2/3), sesi lain tetap paid.
    const partialAfterCancel = billingFamilySchema.parse(
      (await admin.delete(`${paymentPath}?period=2026-10&session_id=${SESSION_IDS.s05}`).expect(200)).body,
    );
    expect(partialAfterCancel).toMatchObject({ payment_status: 'partial', paid_sessions: 2 });
    expect((await admin.delete(`${paymentPath}?period=2026-10&session_id=${SESSION_IDS.s05}`)).status).toBe(404);

    // Batalkan seluruh sisa pembayaran keluarga pada periode -> kembali unpaid (0/3); riwayat tetap utuh.
    const unpaidAfterClear = billingFamilySchema.parse((await admin.delete(`${paymentPath}?period=2026-10`).expect(200)).body);
    expect(unpaidAfterClear).toMatchObject({ payment_status: 'unpaid', paid_sessions: 0, paid_amount: '0', paid_on: null });
    const allRows = await t.database.db
      .select()
      .from(sessionPayments)
      .where(inArray(sessionPayments.lesson_session_id, [SESSION_IDS.s01, SESSION_IDS.s05, addedSessionId]));
    expect(allRows).toHaveLength(4);
    expect(allRows.every((row) => row.cancelled_at !== null)).toBe(true);
    expect((await admin.delete(`${paymentPath}?period=2026-10`)).status).toBe(404);
  });

  it('validasi & keamanan: tanggal masa depan 422, payload kosong 422, keluarga tanpa tagihan 404, hanya Admin + CSRF', async () => {
    expect(
      (
        await admin.post(paymentPath, {
          period: '2026-10',
          paid_on: '2026-12-01',
          session_ids: [SESSION_IDS.s01],
          expected_amount: '90000',
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await admin.post(paymentPath, {
          period: '2026-10',
          paid_on: '2026-11-01',
          session_ids: [],
          expected_amount: '0',
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await admin.post(`/admin/billing/families/${USER_IDS.dedi}/payment`, {
          period: '2026-10',
          paid_on: '2026-11-01',
          session_ids: [SESSION_IDS.s01],
          expected_amount: '90000',
        })
      ).status,
    ).toBe(404);

    const tutor = await as.tutorA(t.app);
    const body = { period: '2026-10', paid_on: '2026-11-01', session_ids: [SESSION_IDS.s01], expected_amount: '90000' };
    expect((await tutor.post(paymentPath, body)).status).toBe(403);
    expect((await parentA.post(paymentPath, body)).status).toBe(403);
    expect((await parentA.delete(`${paymentPath}?period=2026-10`)).status).toBe(403);
    expect((await admin.agent.post(`${API}${paymentPath}`).send(body)).status).toBe(403);
    expect((await parentA.get(`/parent/students/${STUDENT_IDS.murid3}/bills`)).status).toBe(403);
  });
});
