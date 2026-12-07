import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { billingResponseSchema, studentSchema } from '@mumtaz/contracts';
import { STUDENT_IDS, SUBJECT_IDS, TUTOR_IDS, USER_IDS } from '@mumtaz/contracts/fixtures';
import { parentStudents } from '../src/db/schema.js';
import { as, createTestApp, type TestApp, type TestClient } from './helpers/test-app.js';

let t: TestApp;
let admin: TestClient;

/** Sesi Valid (91 menit) lewat API Admin agar tarif snapshot terisi seperti alur nyata. */
async function validSession(studentId: string, lessonDate: string) {
  const created = await admin.post('/admin/attendance', {
    tutor_id: TUTOR_IDS.tutorA, student_id: studentId, subject_ids: [SUBJECT_IDS.matematika],
    lesson_date: lessonDate, start_time: '16:00', end_time: '17:31', learning_material: 'Latihan berhitung',
    learning_notes: 'Catatan latihan berhitung: siswa berlatih operasi hitung dengan cukup teliti dan menyelesaikan soal latihan tepat waktu.',
  }).expect(201);
  await admin.patch(`/admin/attendance/${created.body.id as string}/validity`, { validity: 'valid' }).expect(200);
}

async function billing(period: string) {
  return billingResponseSchema.parse((await admin.get(`/admin/billing?period=${period}`).expect(200)).body);
}

function pdfOf(path: string) {
  return admin.get(path).buffer(true).parse((response, callback) => {
    const chunks: Buffer[] = [];
    response.on('data', (chunk: Buffer) => chunks.push(chunk));
    response.on('end', () => callback(null, Buffer.concat(chunks)));
  });
}

let orphanId = '';

beforeAll(async () => {
  t = await createTestApp();
  admin = await as.admin(t.app);
  // November 2026: Agus punya dua anak (Dimas & Eka), plus satu murid baru tanpa orang tua.
  const orphan = studentSchema.parse((await admin.post('/admin/students', {
    full_name: 'Zaki', grade: '3 SD', school_name: 'Sekolah uji', registration_source: 'whatsapp',
  }).expect(201)).body);
  orphanId = orphan.id;
  await validSession(STUDENT_IDS.dimas, '2026-11-02');
  await validSession(STUDENT_IDS.eka, '2026-11-03');
  await validSession(STUDENT_IDS.eka, '2026-11-05');
  await validSession(orphanId, '2026-11-04');
});
afterAll(() => t.close());

describe('Penagihan per keluarga (orang tua)', () => {
  it('orang tua dengan dua anak → satu kartu berisi kedua anak, total = jumlah subtotal', async () => {
    const body = await billing('2026-11');
    const agus = body.families.find((family) => family.family_id === USER_IDS.agus);
    expect(agus?.parent_names).toEqual(['Agus']);
    expect(agus?.students.map((student) => [student.student_name, student.sessions])).toEqual([['Dimas', 1], ['Eka', 2]]);
    expect(agus?.sessions).toBe(3);
    expect(Number(agus?.total_amount)).toBe((agus?.students ?? []).reduce((sum, student) => sum + Number(student.total_amount), 0));
  });

  it('murid tanpa orang tua → keluarga sendiri (family_id = murid) di urutan terakhir', async () => {
    const body = await billing('2026-11');
    const last = body.families.at(-1);
    expect(last).toMatchObject({ family_id: orphanId, parent_names: [] });
    expect(last?.students.map((student) => student.student_name)).toEqual(['Zaki']);
    expect(body.total_sessions).toBe(5); // + s06 (Aisyah, 1 Nov)
  });

  it('anak dengan dua orang tua digabung jadi satu keluarga; total keseluruhan tidak dobel', async () => {
    const before = await billing('2026-10');
    // Budi (ayah Citra) juga ditautkan ke Aisyah (anak Sari) → Sari, Budi, Aisyah, Citra satu keluarga.
    await t.database.db.insert(parentStudents).values({ parent_user_id: USER_IDS.parentB, student_id: STUDENT_IDS.murid1, relationship: 'ayah' });
    const after = await billing('2026-10');
    const family = after.families.find((item) => item.parent_names.includes('Sari'));
    expect(family?.parent_names).toEqual(['Budi', 'Sari']);
    expect(family?.students.map((student) => student.student_name)).toEqual(['Aisyah', 'Citra']);
    expect(after.families.flatMap((item) => item.students)).toHaveLength(before.families.flatMap((item) => item.students).length);
    expect(after.total_amount).toBe(before.total_amount);

    const res = await pdfOf(`/admin/billing/families/${family?.family_id ?? ''}/invoice.pdf?period=2026-10`);
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toBe('attachment; filename="Tagihan Budi & Sari - Oktober 2026.pdf"');
  });

  it('invoice PDF gabungan keluarga dua anak; keluarga tanpa tagihan → 404', async () => {
    const res = await pdfOf(`/admin/billing/families/${USER_IDS.agus}/invoice.pdf?period=2026-11`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toBe('attachment; filename="Tagihan Agus - November 2026.pdf"');
    expect((res.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    const orphanPdf = await pdfOf(`/admin/billing/families/${orphanId}/invoice.pdf?period=2026-11`);
    expect(orphanPdf.headers['content-disposition']).toBe('attachment; filename="Tagihan Zaki - November 2026.pdf"');

    expect((await admin.get(`/admin/billing/families/${USER_IDS.agus}/invoice.pdf?period=2026-10`)).status).toBe(404);
  });
});
