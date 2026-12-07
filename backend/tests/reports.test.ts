import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  adminDashboardChartsSchema,
  adminStudentGrowthSchema,
  adminRegistrationSourcesSchema,
  adminDashboardSummarySchema,
  adminRevenueSchema,
  parentDashboardSummarySchema,
  payrollPreviewResponseSchema,
  tutorPayrollResponseSchema,
  billingResponseSchema,
  tutorDashboardSummarySchema,
} from '@mumtaz/contracts';
import { EXPECTED_PAYROLL_2026_10, STUDENT_IDS, SUBJECT_IDS, TUTOR_IDS, SESSION_IDS, USER_IDS } from '@mumtaz/contracts/fixtures';
import { invoiceFileName, invoiceNumber } from '../src/services/billing/invoice-pdf.js';
import { eq } from 'drizzle-orm';
import { lessonSessionSubjects, subjects } from '../src/db/schema.js';
import { as, createTestApp, type TestApp, type TestClient } from './helpers/test-app.js';

let t: TestApp;
let admin: TestClient;

beforeAll(async () => {
  t = await createTestApp();
  admin = await as.admin(t.app);
});
afterAll(() => t.close());

describe('Payroll preview (estimasi honor)', () => {
  it('Oktober 2026 sesuai fixture tarif owner: kotor, potongan berdasarkan durasi, bersih tutor', async () => {
    const res = await admin.get('/admin/payroll/preview?period=2026-10').expect(200);
    const body = payrollPreviewResponseSchema.parse(res.body);

    expect(body.totals).toEqual(EXPECTED_PAYROLL_2026_10.totals);
    expect(body.warnings).toEqual([]);

    for (const expected of EXPECTED_PAYROLL_2026_10.tutors) {
      const actual = body.tutors.find((tutor) => tutor.tutor_id === expected.tutor_id);
      expect(actual).toMatchObject({
        counted_sessions: expected.counted_sessions,
        not_counted_sessions: expected.not_counted_sessions,
        gross_amount: expected.gross_amount,
        admin_fee_amount: expected.admin_fee_amount,
        net_amount: expected.net_amount,
      });
      // Traceable ke sesi: tarif per sesi = kotor; bersih = kotor − potongan.
      const counted = actual?.sessions.filter((line) => line.counted) ?? [];
      expect(counted.map((line) => line.session_id).sort()).toEqual([...expected.approved_session_ids].sort());
      expect(counted.map((line) => [line.gross_amount, line.admin_fee, line.net_amount])).toEqual(
        expected.tutor_id === TUTOR_IDS.tutorA
          ? [['90000', '15000', '75000'], ['80000', '10000', '70000'], ['90000', '15000', '75000']]
          : [['80000', '10000', '70000']],
      );
    }
  });

  it('periode memakai lesson_date: s05 (31 Okt, disubmit Nov) masuk Oktober, s06 masuk November', async () => {
    const nov = payrollPreviewResponseSchema.parse((await admin.get('/admin/payroll/preview?period=2026-11').expect(200)).body);
    expect(nov.totals.gross_amount).toBe('90000');
    expect(nov.tutors[0]?.sessions.filter((line) => line.counted).map((line) => line.session_id)).toEqual([SESSION_IDS.s06]);
  });

  it('periode tanpa sesi → nol', async () => {
    const body = payrollPreviewResponseSchema.parse((await admin.get('/admin/payroll/preview?period=2027-01').expect(200)).body);
    expect(body).toMatchObject({ tutors: [], totals: { gross_amount: '0', admin_fee_amount: '0', net_amount: '0' } });
  });

  it('Honor Saya: tutor hanya melihat miliknya dan HANYA pendapatan bersih (tanpa tarif kotor/potongan)', async () => {
    const tutorB = await as.tutorB(t.app);
    const res = await tutorB.get('/tutor/me/payroll?period=2026-10').expect(200);
    const body = tutorPayrollResponseSchema.parse(res.body);
    expect(body).toMatchObject({ counted_sessions: 1, not_counted_sessions: 3, net_amount: '70000' });
    expect(body.sessions.find((line) => line.counted)?.net_amount).toBe('70000');
    expect(JSON.stringify(res.body)).not.toMatch(/gross|admin_fee|80000|tutor_name/);
    const summary = tutorDashboardSummarySchema.parse((await tutorB.get('/tutor/dashboard/summary?period=2026-10').expect(200)).body);
    expect(summary.honor.estimated_amount).toBe('70000');
    expect((await tutorB.get('/admin/payroll/preview?period=2026-10')).status).toBe(403);
  });

  it('periode tidak valid → 422', async () => {
    expect((await admin.get('/admin/payroll/preview?period=2026-13')).status).toBe(422);
    expect((await admin.get('/admin/payroll/preview')).status).toBe(422);
  });

  it('sesi Valid mengunci tarif per jenjang; mengubah kelas murid kemudian tidak mengubah sesi lama', async () => {
    const tutorB = await as.tutorB(t.app);
    const submitAt = async (n: number, lessonDate: string) => {
      const res = await tutorB
        .post('/tutor/attendance', {
          client_submission_id: `00000000-0000-4000-9000-00000000030${n}`,
          student_id: STUDENT_IDS.murid1,
          subject_ids: [SUBJECT_IDS.ipa],
          lesson_date: lessonDate,
          start_time: '16:00',
          end_time: '17:00',
          learning_material: 'Sesi tanpa penugasan (tutor memilih sendiri)',
          learning_notes:
            'Catatan sesi tanpa penugasan: siswa aktif mengikuti penjelasan materi IPA dan mampu menjawab latihan pemahaman konsep dasar.',
        })
        .expect(201);
      await admin.patch(`/admin/attendance/${res.body.session.id as string}/validity`, { validity: 'valid' }).expect(200);
    };

    // Aisyah 3 SD, 60 menit → Rp60.000.
    await submitAt(0, '2026-11-10');
    const body = payrollPreviewResponseSchema.parse((await admin.get('/admin/payroll/preview?period=2026-11').expect(200)).body);
    expect(body.tutors.find((tutor) => tutor.tutor_id === TUTOR_IDS.tutorB)).toMatchObject({
      counted_sessions: 1,
      approved_sessions_without_rate: 0,
      net_amount: '50000',
    });
    expect(body.warnings).toEqual([]);

    // Naik kelas ke 4 SD: sesi lama tetap Rp60.000, sesi baru Rp80.000.
    const change = {grade:'4 SD',effective_from:'2026-11-11',reason:'Kenaikan kelas'};
    const preview = await admin.post(`/admin/students/${STUDENT_IDS.murid1}/grade-history/preview`,change).expect(200);
    await admin.post(`/admin/students/${STUDENT_IDS.murid1}/grade-history`,{...change,preview_token:preview.body.preview_token}).expect(200);
    try {
      await submitAt(1, '2026-11-11');
      const after = payrollPreviewResponseSchema.parse((await admin.get('/admin/payroll/preview?period=2026-11').expect(200)).body);
      const lines = after.tutors.find((tutor) => tutor.tutor_id === TUTOR_IDS.tutorB)?.sessions.map((line) => line.gross_amount);
      expect(lines).toEqual(['60000', '80000']);
    } finally {
      const reset={grade:'3 SD',effective_from:'2026-11-12',reason:'Reset test'};
      const review=await admin.post(`/admin/students/${STUDENT_IDS.murid1}/grade-history/preview`,reset).expect(200);
      await admin.post(`/admin/students/${STUDENT_IDS.murid1}/grade-history`,{...reset,preview_token:review.body.preview_token}).expect(200);
    }
  });

  it('total dapat ditelusuri: Σ per sesi = total tutor; sesi tidak dihitung tanpa nominal', async () => {
    const body = payrollPreviewResponseSchema.parse((await admin.get('/admin/payroll/preview?period=2026-10').expect(200)).body);
    for (const tutor of body.tutors) {
      const counted = tutor.sessions.filter((line) => line.counted);
      expect(counted.every((line) => line.status === 'approved' && line.gross_amount !== null)).toBe(true);
      expect(tutor.sessions.filter((line) => !line.counted).every((line) => line.gross_amount === null && line.net_amount === null)).toBe(true);
      const sum = (key: 'gross_amount' | 'admin_fee' | 'net_amount') => counted.reduce((total, line) => total + Number(line[key]), 0);
      expect([sum('gross_amount'), sum('admin_fee'), sum('net_amount')]).toEqual([
        Number(tutor.gross_amount),
        Number(tutor.admin_fee_amount),
        Number(tutor.net_amount),
      ]);
      expect(tutor.sessions.length).toBe(tutor.counted_sessions + tutor.not_counted_sessions);
      const dates = tutor.sessions.map((line) => line.lesson_date);
      expect(dates).toEqual([...dates].sort());
    }
    const farhan = body.tutors.find((tutor) => tutor.tutor_id === TUTOR_IDS.tutorA);
    expect(farhan?.sessions.find((line) => line.session_id === SESSION_IDS.s02)).toMatchObject({
      status: 'pending',
      validity: null,
      counted: false,
      gross_amount: null,
      net_amount: null,
    });
  });
});

describe('Penagihan Orang Tua', () => {
  it('per keluarga: hanya sesi yang dihitung, tarif per sesi (snapshot), subtotal & total tagihan', async () => {
    const body = billingResponseSchema.parse((await admin.get('/admin/billing?period=2026-10').expect(200)).body);
    expect(body.families.map((family) => [family.parent_names, family.students.map((student) => student.student_name), family.total_amount])).toEqual([
      [['Budi'], ['Citra'], '80000'],
      [['Sari'], ['Aisyah'], '180000'],
      [['Wati'], ['Bima'], '80000'],
    ]);
    expect(body).toMatchObject({ total_sessions: 4, total_amount: '340000', warnings: [] });
    const aisyah = body.families[1]?.students[0];
    expect(aisyah).toMatchObject({ grade: '3 SD', school_name: 'SD Harapan Bangsa', sessions: 2 });
    expect(aisyah?.lines.map((line) => [line.lesson_date, line.amount])).toEqual([
      ['2026-10-01', '90000'],
      ['2026-10-31', '90000'],
    ]);
    // Total tagihan = omzet kotor di dashboard.
    const dashboard = adminDashboardSummarySchema.parse((await admin.get('/admin/dashboard/summary?period=2026-10').expect(200)).body);
    expect(dashboard.gross_revenue).toBe(body.total_amount);
  });

  it('filter satu murid; murid tanpa sesi dihitung → daftar kosong', async () => {
    const one = billingResponseSchema.parse((await admin.get(`/admin/billing?period=2026-10&student_id=${STUDENT_IDS.murid2}`).expect(200)).body);
    expect(one.families.flatMap((family) => family.students).map((student) => student.student_name)).toEqual(['Bima']);
    const none = billingResponseSchema.parse((await admin.get(`/admin/billing?period=2026-10&student_id=${STUDENT_IDS.lutfi}`).expect(200)).body);
    expect(none).toMatchObject({ families: [], total_sessions: 0, total_amount: '0' });
  });

  it('invoice PDF keluarga: application/pdf, nama file orang tua, tanpa cache; tanpa tagihan → 404', async () => {
    const res = await admin.get(`/admin/billing/families/${USER_IDS.parentA}/invoice.pdf?period=2026-10`).buffer(true).parse((response, callback) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => callback(null, Buffer.concat(chunks)));
    });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toBe('attachment; filename="Tagihan Sari - Oktober 2026.pdf"');
    expect(res.headers['cache-control']).toBe('no-store');
    const pdf = res.body as Buffer;
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(1500);

    expect((await admin.get(`/admin/billing/families/${USER_IDS.dedi}/invoice.pdf?period=2026-10`)).status).toBe(404);
    expect((await admin.get(`/admin/billing/families/${USER_IDS.parentA}/invoice.pdf`)).status).toBe(422);
  });

  it('nomor invoice & nama file deterministik', () => {
    expect(invoiceNumber('2026-10', '00000000-0000-4000-8003-00000000ab12')).toBe('INV-202610-00AB12');
    expect(invoiceFileName('2026-10', 'Siti Nur Aisyah')).toBe('Tagihan Siti Nur Aisyah - Oktober 2026.pdf');
  });
});

describe('Ringkasan dashboard', () => {
  it('Admin: empat metrik — tutor aktif, siswa bersesi, total sesi, omzet kotor per jenjang', async () => {
    const body = adminDashboardSummarySchema.parse((await admin.get('/admin/dashboard/summary?period=2026-10').expect(200)).body);
    // Omzet = Σ tarif terkunci (snapshot) sesi approved: 2 × Rp90.000 (SD 1–3, 90 menit) + 2 × Rp80.000 (SD 4–6, 60 menit).
    expect(body).toMatchObject({
      period: '2026-10',
      active_tutors: 6,
      students_with_sessions: 3,
      total_sessions: 9,
      gross_revenue: '340000',
    });
  });

  it('Admin: grafik pendapatan satu tahun penuh (Jan–Des) dengan filter tahun', async () => {
    // Tanpa `year`: tahun terbaru yang punya sesi dihitung.
    const body = adminRevenueSchema.parse((await admin.get('/admin/dashboard/revenue').expect(200)).body);
    expect(body.year).toBe(2026);
    expect(body.years).toEqual([2026]);
    expect(body.months.map((month) => month.period)).toEqual(Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`));
    expect(body.months[9]).toEqual({ period: '2026-10', gross_revenue: '340000', tutor_salary: '290000', net_revenue: '50000' });
    expect(body.months[0]).toEqual({ period: '2026-01', gross_revenue: '0', tutor_salary: '0', net_revenue: '0' });

    const other = adminRevenueSchema.parse((await admin.get('/admin/dashboard/revenue?year=2025').expect(200)).body);
    expect(other.months.map((month) => month.period)[0]).toBe('2025-01');
    expect(other.months.every((month) => month.gross_revenue === '0')).toBe(true);

    await admin.get('/admin/dashboard/revenue?year=abc').expect(422);
    const tutorA = await as.tutorA(t.app);
    await tutorA.get('/admin/dashboard/revenue').expect(403);
  });

  it('Admin: grafik peringkat tutor dan komposisi jenjang dari sesi yang dihitung', async () => {
    const body = adminDashboardChartsSchema.parse((await admin.get('/admin/dashboard/charts?period=2026-10').expect(200)).body);
    // Okt (approved): Farhan s01, s05 (Aisyah 3 SD) + s08 (Bima 5 SD); Noreen s11 (Citra 5 SD).
    expect(body.tutor_ranking.map((t) => [t.name, t.sessions])).toEqual([['Farhan', 3], ['Noreen', 1]]);
    expect(body.grade_composition).toEqual([
      { tier: 'PAUD-TK', students: 0 }, { tier: 'SD 1-3', students: 1 }, { tier: 'SD 4-6', students: 2 },
      { tier: 'SMP', students: 0 }, { tier: 'SMA', students: 0 },
    ]);
    await admin.get('/admin/dashboard/charts').expect(422);
    const tutorA = await as.tutorA(t.app);
    await tutorA.get('/admin/dashboard/charts?period=2026-10').expect(403);
  });

  it('Admin: pertumbuhan murid aktif Januari–Desember dengan filter tahun', async () => {
    const body = adminStudentGrowthSchema.parse((await admin.get('/admin/dashboard/student-growth').expect(200)).body);
    expect(body).toMatchObject({ year: 2026, years: [2026] });
    expect(body.months.map((m) => m.period)).toEqual(Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`));
    // Sep: s07 (Citra) → 1; Okt: Aisyah, Bima, Citra → 3 (+2); Nov: s06 (Aisyah) → 1 (−2).
    expect(body.months.slice(8, 11)).toEqual([
      { period: '2026-09', students: 1, change: 1 },
      { period: '2026-10', students: 3, change: 2 },
      { period: '2026-11', students: 1, change: -2 },
    ]);
    expect(body.months[0]).toEqual({ period: '2026-01', students: 0, change: 0 });
    const other = adminStudentGrowthSchema.parse((await admin.get('/admin/dashboard/student-growth?year=2025').expect(200)).body);
    expect(other.months.every((m) => m.students === 0)).toBe(true);
    await admin.get('/admin/dashboard/student-growth?year=abc').expect(422);
    const tutorA = await as.tutorA(t.app);
    await tutorA.get('/admin/dashboard/student-growth').expect(403);
  });

  it('Admin: sumber pendaftaran = murid aktif per kanal; murid tanpa sumber dikelompokkan terpisah', async () => {
    const body = adminRegistrationSourcesSchema.parse((await admin.get('/admin/dashboard/registration-sources').expect(200)).body);
    // Fixture: 12 murid aktif — 7 WhatsApp (bawaan), 1 per kanal lain, Lutfi belum diisi.
    expect(body.sources).toEqual([
      { source: 'whatsapp', students: 7 },
      { source: 'instagram', students: 1 },
      { source: 'tiktok', students: 1 },
      { source: 'referral', students: 1 },
      { source: 'other', students: 1 },
      { source: null, students: 1 },
    ]);
    const tutorA = await as.tutorA(t.app);
    await tutorA.get('/admin/dashboard/registration-sources').expect(403);
  });

  it('Tutor: hanya data miliknya', async () => {
    const tutorA = await as.tutorA(t.app);
    const body = tutorDashboardSummarySchema.parse((await tutorA.get('/tutor/dashboard/summary?period=2026-10').expect(200)).body);
    expect(body.status_counts).toEqual({ pending: 2, approved: 3, revision_requested: 0, rejected: 0 });
    // Bersih Farhan: 2 × (Rp90.000 − Rp15.000) + (Rp80.000 − Rp10.000).
    expect(body.honor.estimated_amount).toBe('220000');
  });

  it('Orang Tua: hanya approved anak terhubung, tanpa honor', async () => {
    const parent = await as.parentA(t.app);
    const res = await parent.get(`/parent/dashboard/summary?student_id=${STUDENT_IDS.murid1}&period=2026-10`).expect(200);
    expect(parentDashboardSummarySchema.parse(res.body)).toEqual({
      period: '2026-10',
      student_id: STUDENT_IDS.murid1,
      approved_sessions: 2,
      approved_duration_minutes: 180,
      subjects: ['Matematika'],
      subject_sessions: [{ name: 'Matematika', sessions: 2 }],
    });
    expect(JSON.stringify(res.body)).not.toMatch(/amount|honor|rate/);
  });

  it('Orang Tua: jumlah sesi per mapel, mapel bernama koma tetap utuh', async () => {
    // s05 (Aisyah, 31 Okt) jadi dua mapel: Matematika + "Mengaji, Tajwid, dan Hafalan".
    const [mengaji] = await t.database.db.insert(subjects).values({ name: 'Mengaji, Tajwid, dan Hafalan' }).returning();
    if (!mengaji) throw new Error('mapel uji gagal dibuat');
    await t.database.db.insert(lessonSessionSubjects).values({ lesson_session_id: SESSION_IDS.s05, subject_id: mengaji.id });
    try {
      const parent = await as.parentA(t.app);
      const body = parentDashboardSummarySchema.parse((await parent.get(`/parent/dashboard/summary?student_id=${STUDENT_IDS.murid1}&period=2026-10`).expect(200)).body);
      expect(body.subject_sessions).toEqual([
        { name: 'Matematika', sessions: 2 },
        { name: 'Mengaji, Tajwid, dan Hafalan', sessions: 1 },
      ]);
    } finally {
      await t.database.db.delete(lessonSessionSubjects).where(eq(lessonSessionSubjects.subject_id, mengaji.id));
      await t.database.db.delete(subjects).where(eq(subjects.id, mengaji.id));
    }
  });
});
