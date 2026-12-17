import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  payrollPreviewResponseSchema,
  payrollTutorSummarySchema,
  tutorDashboardSummarySchema,
  tutorPayrollResponseSchema,
} from '@mumtaz/contracts';
import { STUDENT_IDS, SUBJECT_IDS, TUTOR_IDS, USER_IDS } from '@mumtaz/contracts/fixtures';
import { payrollPayments } from '../src/db/schema.js';
import { getTutorSlipData } from '../src/services/payroll-service.js';
import { renderPayrollSlipPdf } from '../src/services/payroll-slip-pdf.js';
import { as, createTestApp, FIXED_NOW, type TestApp, type TestClient } from './helpers/test-app.js';

let t: TestApp;
let admin: TestClient;
let tutorA: TestClient;
let tutorB: TestClient;
let parentA: TestClient;

const FARHAN_PAYMENT = `/admin/payroll/tutors/${TUTOR_IDS.tutorA}/payment`;
const FARHAN_SLIP = `/admin/payroll/tutors/${TUTOR_IDS.tutorA}/slip.pdf`;

beforeAll(async () => {
  t = await createTestApp();
  [admin, tutorA, tutorB, parentA] = await Promise.all([
    as.admin(t.app),
    as.tutorA(t.app),
    as.tutorB(t.app),
    as.parentA(t.app),
  ]);
});
afterAll(() => t.close());

function pdfOf(client: TestClient, path: string) {
  return client.get(path).buffer(true).parse((response, callback) => {
    const chunks: Buffer[] = [];
    response.on('data', (chunk: Buffer) => chunks.push(chunk));
    response.on('end', () => callback(null, Buffer.concat(chunks)));
  });
}

describe('Status pembayaran gaji tutor & Slip Gaji PDF (Opsi A + Opsi 1)', () => {
  it('awal: semua tutor berstatus unpaid, Admin bisa unduh slip PDF, Tutor ditolak 409 sebelum dibayar', async () => {
    const preview = payrollPreviewResponseSchema.parse((await admin.get('/admin/payroll/preview?period=2026-10').expect(200)).body);
    expect(preview).toMatchObject({ paid_amount: '0', outstanding_amount: '290000' });

    const farhan = preview.tutors.find((tutor) => tutor.tutor_id === TUTOR_IDS.tutorA);
    expect(farhan).toMatchObject({
      net_amount: '220000',
      payment_status: 'unpaid',
      paid_amount: '0',
      paid_on: null,
      outstanding_amount: '220000',
    });

    const tutorView = tutorPayrollResponseSchema.parse((await tutorA.get('/tutor/me/payroll?period=2026-10').expect(200)).body);
    expect(tutorView).toMatchObject({
      net_amount: '220000',
      payment_status: 'unpaid',
      paid_amount: '0',
      paid_on: null,
      outstanding_amount: '220000',
    });

    const dashboard = tutorDashboardSummarySchema.parse((await tutorA.get('/tutor/dashboard/summary?period=2026-10').expect(200)).body);
    expect(dashboard.honor).toEqual({ estimated_amount: '220000', payment_status: 'unpaid', paid_on: null });

    // Opsi 1: Admin boleh unduh kapan saja (termasuk sesi non-valid/anomali di rincian).
    const adminPdf = await pdfOf(admin, `${FARHAN_SLIP}?period=2026-10`);
    expect(adminPdf.status).toBe(200);
    expect(adminPdf.headers['content-type']).toBe('application/pdf');
    expect(adminPdf.headers['content-disposition']).toBe('attachment; filename="Slip Gaji Farhan - Oktober 2026.pdf"');
    expect((adminPdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    // Opsi A: data slip hanya honor bersih (tanpa kotor/potongan), sesi non-valid/anomali tetap tercatat tanpa dihitung.
    const slip = await getTutorSlipData(
      {
        db: t.database.db,
        now: () => FIXED_NOW,
        parentAccessCodePepper: 'test-only',
        attendance: { maxDurationMinutes: 300 },
      },
      TUTOR_IDS.tutorA,
      '2026-10',
    );
    expect(slip.counted_sessions).toBe(3);
    expect(slip.not_counted_sessions).toBe(2);
    expect(slip.sessions).toHaveLength(5);
    expect(slip.sessions.filter((s) => !s.counted).every((s) => s.net_amount === null)).toBe(true);
    expect(JSON.stringify(slip)).not.toMatch(/gross|admin_fee|hourly_rate|grade_source|260000|40000/);
    const slipBuf = await renderPayrollSlipPdf({ period: '2026-10', slip, now: FIXED_NOW });
    expect(slipBuf.subarray(0, 5).toString()).toBe('%PDF-');

    // Opsi 1: Tutor belum bisa unduh sebelum ditandai sudah dibayarkan.
    expect((await tutorA.get('/tutor/me/payroll/slip.pdf?period=2026-10')).status).toBe(409);
  });

  it('tandai dibayarkan -> status Tutor/Dashboard/Admin berubah dan Tutor bisa unduh Slip Gaji PDF bersih-only', async () => {
    const res = await admin
      .post(FARHAN_PAYMENT, {
        period: '2026-10',
        paid_on: '2026-11-02',
        expected_net_amount: '220000',
      })
      .expect(200);

    const farhan = payrollTutorSummarySchema.parse(res.body);
    expect(farhan).toMatchObject({
      net_amount: '220000',
      payment_status: 'paid',
      paid_amount: '220000',
      paid_on: '2026-11-02',
      outstanding_amount: '0',
    });

    // Tidak boleh tandai ulang ketika sudah paid.
    expect(
      (
        await admin.post(FARHAN_PAYMENT, {
          period: '2026-10',
          paid_on: '2026-11-03',
          expected_net_amount: '220000',
        })
      ).status,
    ).toBe(409);

    const preview = payrollPreviewResponseSchema.parse((await admin.get('/admin/payroll/preview?period=2026-10').expect(200)).body);
    expect(preview).toMatchObject({ paid_amount: '220000', outstanding_amount: '70000' });

    const tutorPayRes = await tutorA.get('/tutor/me/payroll?period=2026-10').expect(200);
    const tutorView = tutorPayrollResponseSchema.parse(tutorPayRes.body);
    expect(tutorView).toMatchObject({
      payment_status: 'paid',
      paid_amount: '220000',
      paid_on: '2026-11-02',
      outstanding_amount: '0',
    });
    expect(JSON.stringify(tutorPayRes.body)).not.toMatch(/gross|admin_fee|hourly_rate/);

    const dashboard = tutorDashboardSummarySchema.parse((await tutorA.get('/tutor/dashboard/summary?period=2026-10').expect(200)).body);
    expect(dashboard.honor).toEqual({ estimated_amount: '220000', payment_status: 'paid', paid_on: '2026-11-02' });

    // Tutor kini bisa unduh Slip Gaji PDF (Opsi 1), dan Noreen (yang belum dibayar) tetap 409.
    const tutorPdf = await pdfOf(tutorA, '/tutor/me/payroll/slip.pdf?period=2026-10');
    expect(tutorPdf.status).toBe(200);
    expect(tutorPdf.headers['content-type']).toBe('application/pdf');
    expect(tutorPdf.headers['content-disposition']).toBe('attachment; filename="Slip Gaji Farhan - Oktober 2026.pdf"');
    expect((tutorPdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    expect((await tutorB.get('/tutor/me/payroll/slip.pdf?period=2026-10')).status).toBe(409);
  });

  it('sesi valid baru pada bulan sudah dibayar -> mismatch; perbarui pembayaran & batalkan menjaga riwayat DB', async () => {
    const created = await admin
      .post('/admin/attendance', {
        tutor_id: TUTOR_IDS.tutorA,
        student_id: STUDENT_IDS.murid1,
        subject_ids: [SUBJECT_IDS.matematika],
        lesson_date: '2026-10-20',
        start_time: '16:00',
        end_time: '17:00',
        learning_material: 'Perkalian dasar',
        learning_notes:
          'Siswa berlatih perkalian dasar satu sampai sepuluh dengan latihan soal bergantian selama satu jam penuh.',
      })
      .expect(201);
    await admin.patch(`/admin/attendance/${created.body.id as string}/validity`, { validity: 'valid' }).expect(200);

    const afterSession = payrollPreviewResponseSchema.parse((await admin.get('/admin/payroll/preview?period=2026-10').expect(200)).body);
    const changed = afterSession.tutors.find((tutor) => tutor.tutor_id === TUTOR_IDS.tutorA);
    if (!changed) throw new Error('data Farhan tidak ada');
    expect(changed.payment_status).toBe('mismatch');
    expect(changed.paid_amount).toBe('220000');
    expect(Number(changed.outstanding_amount)).toBe(Number(changed.net_amount) - 220000);

    // Saat mismatch (ada selisih), slip Tutor terkunci sementara sampai Admin memperbarui pelunasan.
    expect((await tutorA.get('/tutor/me/payroll/slip.pdf?period=2026-10')).status).toBe(409);

    // expected_net_amount lama ditolak 409.
    expect(
      (
        await admin.post(FARHAN_PAYMENT, {
          period: '2026-10',
          paid_on: '2026-11-05',
          expected_net_amount: '220000',
        })
      ).status,
    ).toBe(409);

    // Perbarui dengan nominal terbaru -> kembali paid, slip Tutor tersedia lagi.
    const renewed = payrollTutorSummarySchema.parse(
      (
        await admin
          .post(FARHAN_PAYMENT, {
            period: '2026-10',
            paid_on: '2026-11-05',
            expected_net_amount: changed.net_amount,
          })
          .expect(200)
      ).body,
    );
    expect(renewed).toMatchObject({ payment_status: 'paid', paid_on: '2026-11-05', outstanding_amount: '0' });
    expect((await tutorA.get('/tutor/me/payroll/slip.pdf?period=2026-10')).status).toBe(200);

    const rows = await t.database.db.select().from(payrollPayments).where(eq(payrollPayments.tutor_id, TUTOR_IDS.tutorA));
    expect(rows).toHaveLength(2);
    expect(rows.filter((r) => r.cancelled_at === null)).toHaveLength(1);
    expect(rows.find((r) => r.cancelled_at !== null)?.cancelled_by).toBe(USER_IDS.admin);

    // Batalkan pembayaran -> kembali unpaid, slip Tutor 409 lagi, DELETE kedua -> 404.
    const cancelled = payrollTutorSummarySchema.parse(
      (await admin.delete(`${FARHAN_PAYMENT}?period=2026-10`).expect(200)).body,
    );
    expect(cancelled).toMatchObject({ payment_status: 'unpaid', paid_amount: '0', paid_on: null });
    expect((await tutorA.get('/tutor/me/payroll/slip.pdf?period=2026-10')).status).toBe(409);
    expect((await admin.delete(`${FARHAN_PAYMENT}?period=2026-10`)).status).toBe(404);
  });

  it('validasi input & RBAC: tanggal masa depan 422, periode kosong 404, hanya Admin & Tutor terkait', async () => {
    expect(
      (
        await admin.post(FARHAN_PAYMENT, {
          period: '2026-10',
          paid_on: '2026-12-01',
          expected_net_amount: '220000',
        })
      ).status,
    ).toBe(422);

    expect(
      (
        await admin.post(FARHAN_PAYMENT, {
          period: '2027-01',
          paid_on: '2026-11-01',
          expected_net_amount: '0',
        })
      ).status,
    ).toBe(404);

    expect((await admin.get(`${FARHAN_SLIP}?period=2027-01`)).status).toBe(404);
    expect((await tutorA.post(FARHAN_PAYMENT, { period: '2026-10', paid_on: '2026-11-01', expected_net_amount: '220000' })).status).toBe(403);
    expect((await parentA.post(FARHAN_PAYMENT, { period: '2026-10', paid_on: '2026-11-01', expected_net_amount: '220000' })).status).toBe(403);
    expect((await tutorA.delete(`${FARHAN_PAYMENT}?period=2026-10`)).status).toBe(403);
    expect((await tutorA.get(`${FARHAN_SLIP}?period=2026-10`)).status).toBe(403);
    expect((await admin.get('/tutor/me/payroll/slip.pdf?period=2026-10')).status).toBe(403);
    expect((await parentA.get('/tutor/me/payroll/slip.pdf?period=2026-10')).status).toBe(403);
  });
});
