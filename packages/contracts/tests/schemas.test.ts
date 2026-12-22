import { describe, expect, it } from 'vitest';
import {
  LEARNING_NOTES_MIN,
  PAGE_SIZE_MAX,
  PARENT_ACCESS_CODE_MIN_LENGTH,
  PASSWORD_MIN_LENGTH,
  formatCalendarDate,
  formatPeriodLabel,
  formatTimeRange,
  timeToMinutes,
  GRADE_OPTIONS,
  createStudentRequestSchema,
  REGISTRATION_SOURCE_LABELS,
  REGISTRATION_SOURCE_OPTIONS,
  updateStudentRequestSchema,
  SUBJECT_CATEGORY_LABELS,
  SUBJECT_CATEGORY_OPTIONS,
  attendanceOptionsSchema,
  createSubjectRequestSchema,
  inferSubjectCategory,
  updateSubjectRequestSchema,
  SHEET_EXPORT_HEADERS,
  adminCreateAttendanceRequestSchema,
  billingLineSchema,
  cancelFamilyPaymentQuerySchema,
  cancelPayrollPaymentQuerySchema,
  changeParentAccessCodeRequestSchema,
  changePasswordRequestSchema,
  createParentRequestSchema,
  createTutorRequestSchema,
  evaluateParentAccessCodeRules,
  evaluatePasswordRules,
  formatSheetDate,
  formatSheetDuration,
  invoiceQuerySchema,
  invoiceScopeSchema,
  isDateInPeriod,
  isFutureLessonDate,
  isManagedSheetTitle,
  isoDateSchema,
  approvalStatusOf,
  durationBetween,
  markFamilyPaidRequestSchema,
  markPayrollPaidRequestSchema,
  parentBillingLineSchema,
  parentBillingResponseSchema,
  parentBillSchema,
  paymentStatusSchema,
  payrollPaymentStatusSchema,
  payrollPreviewResponseSchema,
  payrollSlipQuerySchema,
  payrollTutorSummarySchema,
  sessionPaymentSchema,
  sessionPaymentStatusSchema,
  studentPaymentSchema,
  tutorDashboardSummarySchema,
  tutorPayrollResponseSchema,
  tutorPayrollSessionLineSchema,
  trailingPeriods,
  reviseAttendanceRequestSchema,
  sessionStatusFor,
  setValidityRequestSchema,
  loginRequestSchema,
  normalizeParentAccessCode,
  paginationQuerySchema,
  parentProgressItemSchema,
  periodDateRange,
  periodOfDate,
  periodSchema,
  sheetExportRequestSchema,
  sheetTitleForPeriod,
  submitAttendanceRequestSchema,
  todayInBusinessTimeZone,
} from '../src/index.js';
import { UNKNOWN_ID, schemaInvalidSubmitCases, validSubmitRequest } from '../src/fixtures/index.js';

describe('periode (lesson_date)', () => {
  it('memvalidasi format YYYY-MM', () => {
    expect(periodSchema.safeParse('2026-10').success).toBe(true);
    for (const bad of ['2026-13', '2026-1', '10-2026', '2026-10-01', '']) {
      expect(periodSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('membentuk rentang [awal bulan, awal bulan berikutnya)', () => {
    expect(periodDateRange('2026-10')).toEqual({ start: '2026-10-01', endExclusive: '2026-11-01' });
    expect(periodDateRange('2026-12')).toEqual({ start: '2026-12-01', endExclusive: '2027-01-01' });
  });

  it('31 Oktober termasuk Oktober, 1 November tidak', () => {
    expect(isDateInPeriod('2026-10-31', '2026-10')).toBe(true);
    expect(isDateInPeriod('2026-11-01', '2026-10')).toBe(false);
    expect(isDateInPeriod('2026-09-30', '2026-10')).toBe(false);
    expect(periodOfDate('2026-10-31')).toBe('2026-10');
  });

  it('menolak tanggal kalender yang tidak ada', () => {
    expect(isoDateSchema.safeParse('2026-02-28').success).toBe(true);
    expect(isoDateSchema.safeParse('2028-02-29').success).toBe(true);
    expect(isoDateSchema.safeParse('2026-02-29').success).toBe(false);
    expect(isoDateSchema.safeParse('2026-04-31').success).toBe(false);
  });

  it('menghitung "hari ini" menurut Asia/Jakarta (UTC+7)', () => {
    // 29 Okt 16:59 UTC = 29 Okt 23:59 WIB; 17:00 UTC = 30 Okt 00:00 WIB.
    expect(todayInBusinessTimeZone(new Date('2026-10-29T16:59:59Z'))).toBe('2026-10-29');
    expect(todayInBusinessTimeZone(new Date('2026-10-29T17:00:00Z'))).toBe('2026-10-30');
  });

  it('working default O-14: tanggal masa depan menurut WIB terdeteksi', () => {
    const now = new Date('2026-10-29T17:30:00Z'); // 30 Okt 00:30 WIB
    expect(isFutureLessonDate('2026-10-30', now)).toBe(false);
    expect(isFutureLessonDate('2026-10-31', now)).toBe(true);
    expect(isFutureLessonDate('2026-01-15', now)).toBe(false);
  });
});

describe('auth', () => {
  it('normalisasi kode akses parent sebelum HMAC', () => {
    expect(normalizeParentAccessCode('  abcd-efgh ijkl-mn ')).toBe('ABCDEFGHIJKLMN');
    expect(normalizeParentAccessCode('MUMTAZ-DEMO-PARENT-ACCESS-ONLY')).toBe(
      normalizeParentAccessCode('mumtaz demo parent access only'),
    );
  });

  it('login menolak field tambahan', () => {
    expect(loginRequestSchema.safeParse({ username: 'farhan', password: 'x' }).success).toBe(true);
    expect(loginRequestSchema.safeParse({ username: 'a', password: 'x', role: 'admin' }).success).toBe(false);
  });

  it('ganti password tutor: wajib minimal 6 karakter, huruf besar, angka, simbol (termasuk tanda hubung), tanpa spasi, dan berbeda dari lama', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(6);
    expect(evaluatePasswordRules('')).toEqual({
      minLength: false,
      hasUppercase: false,
      hasDigit: false,
      hasSymbol: false,
      noWhitespace: false,
    });
    expect(evaluatePasswordRules('Farhan-26')).toEqual({
      minLength: true,
      hasUppercase: true,
      hasDigit: true,
      hasSymbol: true,
      noWhitespace: true,
    });

    // Valid: 6+ karakter dengan simbol biasa atau tanda hubung (`-`).
    expect(changePasswordRequestSchema.safeParse({ current_password: 'lama-123', new_password: 'Baru@1' }).success).toBe(true);
    expect(changePasswordRequestSchema.safeParse({ current_password: 'lama-123', new_password: 'Farhan-2026' }).success).toBe(true);

    // Terlalu pendek (< 6)
    const tooShort = changePasswordRequestSchema.safeParse({ current_password: 'lama-123', new_password: 'Ba@12' });
    expect(tooShort.success).toBe(false);
    expect(tooShort.error?.issues[0]?.path).toEqual(['new_password']);

    // Tanpa huruf besar
    expect(changePasswordRequestSchema.safeParse({ current_password: 'lama-123', new_password: 'farhan@26' }).success).toBe(false);

    // Tanpa angka
    expect(changePasswordRequestSchema.safeParse({ current_password: 'lama-123', new_password: 'Farhan@Ab' }).success).toBe(false);

    // Tanpa simbol
    expect(changePasswordRequestSchema.safeParse({ current_password: 'lama-123', new_password: 'Farhan2026' }).success).toBe(false);

    // Mengandung spasi
    expect(changePasswordRequestSchema.safeParse({ current_password: 'lama-123', new_password: 'Farhan @26' }).success).toBe(false);

    // Sama dengan password lama
    const same = changePasswordRequestSchema.safeParse({ current_password: 'Sama-12345', new_password: 'Sama-12345' });
    expect(same.success).toBe(false);
    expect(same.error?.issues[0]?.path).toEqual(['new_password']);

    // Field tambahan ditolak (strict)
    expect(changePasswordRequestSchema.safeParse({
      current_password: 'lama-123',
      new_password: 'Farhan@26',
      role: 'admin',
    }).success).toBe(false);
  });

  it('ganti ID Akses orang tua: wajib minimal 6 karakter, huruf besar, angka, simbol (bukan spasi/tanda hubung), dan berbeda dari kode saat ini', () => {
    expect(PARENT_ACCESS_CODE_MIN_LENGTH).toBe(6);
    expect(evaluateParentAccessCodeRules('Bunda@26')).toEqual({
      minLength: true,
      hasUppercase: true,
      hasDigit: true,
      hasSymbol: true,
      noWhitespace: true,
    });

    // Valid: 6 karakter, 8 karakter, dan lebih panjang dengan simbol selain tanda hubung.
    expect(changeParentAccessCodeRequestSchema.safeParse({ current_access_code: '7K3M-9X2P', new_access_code: 'Ibu@26' }).success).toBe(true);
    expect(changeParentAccessCodeRequestSchema.safeParse({ current_access_code: '7K3M-9X2P', new_access_code: 'Mumtaz#2026' }).success).toBe(true);

    // Terlalu pendek (< 6)
    const tooShort = changeParentAccessCodeRequestSchema.safeParse({ current_access_code: '7K3M-9X2P', new_access_code: 'Ib@26' });
    expect(tooShort.success).toBe(false);
    expect(tooShort.error?.issues[0]?.path).toEqual(['new_access_code']);

    // Tanpa huruf besar
    expect(changeParentAccessCodeRequestSchema.safeParse({ current_access_code: '7K3M-9X2P', new_access_code: 'bunda@26' }).success).toBe(false);

    // Tanpa angka
    expect(changeParentAccessCodeRequestSchema.safeParse({ current_access_code: '7K3M-9X2P', new_access_code: 'Bunda@Ab' }).success).toBe(false);

    // Tanpa simbol atau hanya tanda hubung (dihapus oleh normalisasi HMAC)
    expect(changeParentAccessCodeRequestSchema.safeParse({ current_access_code: '7K3M-9X2P', new_access_code: 'Bunda2026' }).success).toBe(false);
    expect(changeParentAccessCodeRequestSchema.safeParse({ current_access_code: '7K3M-9X2P', new_access_code: 'Bunda-26' }).success).toBe(false);

    // Mengandung spasi
    expect(changeParentAccessCodeRequestSchema.safeParse({ current_access_code: '7K3M-9X2P', new_access_code: 'Bunda @26' }).success).toBe(false);

    // Sama setelah normalisasi (beda huruf kapital / tanda hubung saja)
    const sameNormalized = changeParentAccessCodeRequestSchema.safeParse({
      current_access_code: 'bunda@26',
      new_access_code: 'Bunda@26',
    });
    expect(sameNormalized.success).toBe(false);
    expect(sameNormalized.error?.issues[0]?.path).toEqual(['new_access_code']);

    // Field tambahan ditolak (strict)
    expect(changeParentAccessCodeRequestSchema.safeParse({
      current_access_code: '7K3M-9X2P',
      new_access_code: 'Bunda@26',
      role: 'admin',
    }).success).toBe(false);
  });
});

describe('submit absensi', () => {
  it('menerima payload valid', () => {
    expect(submitAttendanceRequestSchema.parse(validSubmitRequest)).toEqual(validSubmitRequest);
  });

  it('fokus kosong dinormalisasi menjadi null; catatan pembelajaran wajib diisi', () => {
    const parsed = submitAttendanceRequestSchema.parse({ ...validSubmitRequest, next_focus: '  ' });
    expect(parsed.next_focus).toBeNull();
    expect(submitAttendanceRequestSchema.safeParse({ ...validSubmitRequest, learning_notes: '  ' }).success).toBe(false);
  });

  it('catatan pembelajaran minimal 100 karakter setelah trim untuk submit, revisi, dan admin', () => {
    const tooShort = `  ${'a'.repeat(LEARNING_NOTES_MIN - 1)}  `;
    const exactMin = `  ${'a'.repeat(LEARNING_NOTES_MIN)}  `;
    const { client_submission_id: _cid, ...editable } = validSubmitRequest;

    const shortResult = submitAttendanceRequestSchema.safeParse({ ...validSubmitRequest, learning_notes: tooShort });
    expect(shortResult.success).toBe(false);
    expect(shortResult.error?.issues[0]).toMatchObject({
      path: ['learning_notes'],
      message: `Minimal ${LEARNING_NOTES_MIN} karakter`,
    });

    const parsed = submitAttendanceRequestSchema.parse({ ...validSubmitRequest, learning_notes: exactMin });
    expect(parsed.learning_notes).toBe('a'.repeat(LEARNING_NOTES_MIN));

    expect(reviseAttendanceRequestSchema.safeParse({ ...editable, learning_notes: tooShort }).success).toBe(false);
    expect(reviseAttendanceRequestSchema.safeParse({ ...editable, learning_notes: exactMin }).success).toBe(true);
    expect(adminCreateAttendanceRequestSchema.safeParse({ tutor_id: UNKNOWN_ID, ...editable, learning_notes: tooShort }).success).toBe(false);
    expect(adminCreateAttendanceRequestSchema.safeParse({ tutor_id: UNKNOWN_ID, ...editable, learning_notes: exactMin }).success).toBe(true);
  });

  it('murid/tutor yang belum dipilih memberi pesan yang jelas, bukan "Invalid UUID"', () => {
    const { client_submission_id: _cid, ...editable } = validSubmitRequest;
    const messageAt = (result: { error?: { issues: { path: PropertyKey[]; message: string }[] } }, field: string) =>
      result.error?.issues.find((issue) => issue.path[0] === field)?.message;

    expect(messageAt(submitAttendanceRequestSchema.safeParse({ ...validSubmitRequest, student_id: '' }), 'student_id')).toBe('Pilih murid');
    expect(messageAt(reviseAttendanceRequestSchema.safeParse({ ...editable, student_id: '' }), 'student_id')).toBe('Pilih murid');
    const adminResult = adminCreateAttendanceRequestSchema.safeParse({ ...editable, tutor_id: '', student_id: '' });
    expect(messageAt(adminResult, 'tutor_id')).toBe('Pilih tutor');
    expect(messageAt(adminResult, 'student_id')).toBe('Pilih murid');
  });

  it.each(schemaInvalidSubmitCases)('menolak $name pada field $field', ({ body, field }) => {
    const result = submitAttendanceRequestSchema.safeParse(body);
    expect(result.success).toBe(false);
    const paths = result.error?.issues.flatMap((issue) =>
      issue.code === 'unrecognized_keys' ? issue.keys : issue.path.map(String),
    );
    expect(paths).toContain(field);
  });
});

describe('validitas data & status approval (revisi PM)', () => {
  it('Valid langsung dihitung; Ditolak ditahan; Perlu revisi mengikuti approval Admin', () => {
    expect(sessionStatusFor('valid')).toBe('approved');
    expect(sessionStatusFor('rejected')).toBe('rejected');
    expect(sessionStatusFor('needs_revision')).toBe('revision_requested');
    expect(sessionStatusFor('needs_revision', 'approved')).toBe('approved');
    expect(sessionStatusFor('needs_revision', 'rejected')).toBe('rejected');
    expect(approvalStatusOf('needs_revision', 'revision_requested')).toBe('pending');
    expect(approvalStatusOf('needs_revision', 'approved')).toBe('approved');
    expect(approvalStatusOf('valid', 'approved')).toBeNull();
  });

  it('label validitas Admin tanpa field approval; catatan Admin opsional', () => {
    expect(setValidityRequestSchema.safeParse({ validity: 'valid' }).success).toBe(true);
    expect(setValidityRequestSchema.safeParse({ validity: 'needs_revision' }).success).toBe(true);
    expect(setValidityRequestSchema.safeParse({ validity: 'needs_revision', admin_note: 'Perbaiki durasi' }).success).toBe(true);
    expect(setValidityRequestSchema.safeParse({ validity: 'needs_revision', approval: 'approved' }).success).toBe(false);
    expect(setValidityRequestSchema.safeParse({ validity: 'valid', approval: 'approved' }).success).toBe(false);
    expect(setValidityRequestSchema.safeParse({ validity: 'pending' }).success).toBe(false);
  });

  it('trailingPeriods: N bulan terakhir s.d. periode, urut lama → baru, melewati pergantian tahun', () => {
    expect(trailingPeriods('2026-10', 3)).toEqual(['2026-08', '2026-09', '2026-10']);
    expect(trailingPeriods('2027-02', 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });

  it('durasi dihitung dari jam mulai–selesai pada hari yang sama', () => {
    expect(durationBetween('18:45', '19:45')).toBe(60);
    expect(durationBetween('16:00', '17:30')).toBe(90);
    expect(durationBetween('19:00', '19:00')).toBeNull();
    expect(durationBetween('21:00', '08:00')).toBeNull();
  });
});

describe('master data', () => {
  it('tutor dibuat tanpa password dari Admin (password acak dibuat sistem)', () => {
    expect(createTutorRequestSchema.safeParse({ full_name: 'Tutor Baru', username: 'tutor.baru' }).success).toBe(true);
    expect(createTutorRequestSchema.safeParse({ full_name: 'Tutor Baru', username: 'tutor.baru', initial_password: 'abcdefgh1234' }).success).toBe(false);
  });

  it('parent membutuhkan relasi siswa unik', () => {
    const link = { student_id: UNKNOWN_ID, relationship: 'ibu' };
    expect(createParentRequestSchema.safeParse({ full_name: 'Wali', student_links: [link] }).success).toBe(true);
    expect(createParentRequestSchema.safeParse({ full_name: 'Wali', student_links: [] }).success).toBe(false);
    expect(createParentRequestSchema.safeParse({ full_name: 'Wali', student_links: [link, link] }).success).toBe(false);
  });

  it('pagination default 20 dan maksimum 100', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, page_size: 20 });
    expect(paginationQuerySchema.parse({ page: '2', page_size: '50' })).toEqual({ page: 2, page_size: 50 });
    expect(paginationQuerySchema.safeParse({ page_size: String(PAGE_SIZE_MAX + 1) }).success).toBe(false);
  });
});

describe('Progress Anak', () => {
  it('menolak field internal (admin_note, status anomali, honor)', () => {
    const item = {
      id: UNKNOWN_ID,
      lesson_date: '2026-10-01',
      tutor_name: 'Farhan',
      subject_name: 'Matematika',
      duration_minutes: 90,
      learning_material: 'Penjumlahan',
      learning_notes: null,
      next_focus: null,
    };
    expect(parentProgressItemSchema.safeParse(item).success).toBe(true);
    expect(parentProgressItemSchema.safeParse({ ...item, admin_note: 'internal' }).success).toBe(false);
    expect(parentProgressItemSchema.safeParse({ ...item, rate_amount_snapshot: '50000' }).success).toBe(false);
  });
});

describe('ekspor Google Sheets', () => {
  it('header tepat delapan kolom dengan urutan tetap', () => {
    expect(SHEET_EXPORT_HEADERS).toEqual([
      'no', 'nama tutor', 'nama murid', 'kelas', 'asal sekolah', 'mata pelajaran', 'tanggal les', 'durasi les',
    ]);
  });

  it('format tanggal/durasi working default O-11 tanpa pergeseran timezone', () => {
    expect(formatSheetDate('2026-10-31')).toBe('31/10/2026');
    expect(formatSheetDate('2026-01-01')).toBe('01/01/2026');
    expect(formatSheetDuration(90)).toBe('90 menit');
  });

  it('nama tab deterministik dan hanya pola yang dikelola', () => {
    expect(sheetTitleForPeriod('2026-10')).toBe('Absensi Oktober 2026');
    expect(isManagedSheetTitle('Absensi Oktober 2026')).toBe(true);
    expect(isManagedSheetTitle('Sheet1')).toBe(false);
    expect(isManagedSheetTitle('Absensi Oktober 2026 (copy)')).toBe(false);
  });

  it('confirm_empty_replace default false', () => {
    expect(sheetExportRequestSchema.parse({ period: '2026-10' })).toEqual({ period: '2026-10', confirm_empty_replace: false });
  });
});


describe('kelas siswa PAUD sampai SMA', () => {
  it.each(GRADE_OPTIONS)('menerima %s untuk create dan update', (grade) => {
    expect(createStudentRequestSchema.safeParse({ full_name: 'Siswa uji', grade, school_name: 'Sekolah uji', registration_source: 'whatsapp' }).success).toBe(true);
    expect(updateStudentRequestSchema.safeParse({ grade }).success).toBe(true);
  });
  it.each(['7 SD', '4 SMP', '4 SMA', 'SMP', 'SMA', ''])('menolak kelas di luar pilihan: %s', (grade) => {
    expect(updateStudentRequestSchema.safeParse({ grade }).success).toBe(false);
  });
});

describe('sumber pendaftaran murid', () => {
  const base = { full_name: 'Siswa uji', grade: '3 SD', school_name: 'Sekolah uji' };
  it.each(REGISTRATION_SOURCE_OPTIONS)('menerima %s', (registration_source) => {
    expect(createStudentRequestSchema.safeParse({ ...base, registration_source }).success).toBe(true);
    expect(updateStudentRequestSchema.safeParse({ registration_source }).success).toBe(true);
  });
  it('wajib saat tambah, menolak nilai di luar daftar, opsional saat ubah', () => {
    expect(createStudentRequestSchema.safeParse(base).success).toBe(false);
    expect(createStudentRequestSchema.safeParse({ ...base, registration_source: 'facebook' }).success).toBe(false);
    expect(updateStudentRequestSchema.safeParse({ is_active: true }).success).toBe(true);
    expect(REGISTRATION_SOURCE_OPTIONS.map((source) => REGISTRATION_SOURCE_LABELS[source]))
      .toEqual(['WhatsApp', 'Instagram', 'TikTok', 'Teman/Keluarga', 'Lainnya']);
  });
});

describe('kategori mata pelajaran', () => {
  it.each(SUBJECT_CATEGORY_OPTIONS)('menerima %s untuk create dan update mata pelajaran', (category) => {
    expect(createSubjectRequestSchema.safeParse({ name: 'Mapel Uji', category }).success).toBe(true);
    expect(updateSubjectRequestSchema.safeParse({ category }).success).toBe(true);
  });

  it('wajib saat tambah, menolak nilai di luar daftar, opsional saat ubah, dan wajib pada attendance-options', () => {
    const missing = createSubjectRequestSchema.safeParse({ name: 'Mapel Uji' });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues[0]).toMatchObject({ path: ['category'], message: 'Pilih kategori mata pelajaran' });
    expect(createSubjectRequestSchema.safeParse({ name: 'Mapel Uji', category: 'ekstrakurikuler' }).success).toBe(false);
    expect(updateSubjectRequestSchema.safeParse({ is_active: false }).success).toBe(true);
    expect(SUBJECT_CATEGORY_OPTIONS.map((category) => SUBJECT_CATEGORY_LABELS[category])).toEqual([
      'Mata Pelajaran Umum',
      'Bahasa',
      'Agama & Mengaji',
      'Calistung & Pra-Sekolah',
      'Seni, Olahraga & Teknologi',
      'Lainnya',
    ]);
    expect(attendanceOptionsSchema.safeParse({
      students: [],
      subjects: [{ id: UNKNOWN_ID, name: 'Matematika', category: 'general' }],
    }).success).toBe(true);
    expect(attendanceOptionsSchema.safeParse({
      students: [],
      subjects: [{ id: UNKNOWN_ID, name: 'Matematika' }],
    }).success).toBe(false);
  });

  it('inferSubjectCategory memetakan seluruh 25 mapel nyata ke kategori baku dan fallback ke other', () => {
    const expected: Record<string, (typeof SUBJECT_CATEGORY_OPTIONS)[number]> = {
      Matematika: 'general',
      IPA: 'general',
      IPAS: 'general',
      Fisika: 'general',
      Kimia: 'general',
      IPS: 'general',
      PKN: 'general',
      'Bahasa Indonesia': 'language',
      'Bahasa Inggris': 'language',
      'Bahasa Arab': 'language',
      'Bahasa Dayak': 'language',
      'Mengaji, Tajwid, dan Hafalan': 'religion',
      "Muroja'ah": 'religion',
      'Muroja’ah': 'religion',
      'Pendidikan Agama Islam': 'religion',
      "Qur'an Hadis": 'religion',
      'Qur’an Hadis': 'religion',
      'Akidah Akhlak': 'religion',
      Fiqih: 'religion',
      'Sejarah Kebudayaan Islam': 'religion',
      Calistung: 'early_childhood',
      Mewarnai: 'early_childhood',
      'Seni Budaya': 'arts_skills',
      'Seni Musik': 'arts_skills',
      'Seni Rupa': 'arts_skills',
      PJOK: 'arts_skills',
      TIKOM: 'arts_skills',
      Pramuka: 'other',
    };
    for (const [name, category] of Object.entries(expected)) {
      expect(inferSubjectCategory(name), name).toBe(category);
    }
  });
});

describe('format tampilan bersama', () => {
  it('tanggal kalender, periode, jam, dan menit', () => {
    expect(formatCalendarDate('2026-11-17')).toBe('17 November 2026');
    expect(formatCalendarDate('2026-11-17', 'short')).toBe('17 Nov 2026');
    expect(formatPeriodLabel('2026-10')).toBe('Oktober 2026');
    expect(formatTimeRange('16:00', '17:30')).toBe('16.00–17.30 WIB');
    expect(timeToMinutes('14:30')).toBe(870);
  });
});

describe('penagihan & pembayaran per sesi', () => {
  const sessionId1 = '11111111-1111-4111-8111-111111111111';
  const sessionId2 = '22222222-2222-4222-8222-222222222222';

  it('status sesi & status agregat mendukung unpaid, partial, paid, mismatch', () => {
    expect(sessionPaymentStatusSchema.options).toEqual(['unpaid', 'paid', 'mismatch']);
    expect(paymentStatusSchema.options).toEqual(['unpaid', 'partial', 'paid', 'mismatch']);
    expect(
      sessionPaymentSchema.safeParse({
        status: 'paid',
        paid_amount: '90000',
        paid_on: '2026-10-15',
        outstanding_amount: '0',
      }).success,
    ).toBe(true);
    expect(
      studentPaymentSchema.safeParse({
        status: 'partial',
        paid_sessions: 1,
        paid_amount: '90000',
        paid_on: '2026-10-15',
        outstanding_amount: '90000',
      }).success,
    ).toBe(true);
  });

  it('markFamilyPaidRequestSchema mewajibkan session_ids unik tidak kosong dan expected_amount', () => {
    expect(
      markFamilyPaidRequestSchema.safeParse({
        period: '2026-10',
        paid_on: '2026-10-15',
        session_ids: [sessionId1, sessionId2],
        expected_amount: '180000',
      }).success,
    ).toBe(true);

    expect(
      markFamilyPaidRequestSchema.safeParse({
        period: '2026-10',
        paid_on: '2026-10-15',
        session_ids: [],
        expected_amount: '0',
      }).success,
    ).toBe(false);

    expect(
      markFamilyPaidRequestSchema.safeParse({
        period: '2026-10',
        paid_on: '2026-10-15',
        session_ids: [sessionId1, sessionId1],
        expected_amount: '180000',
      }).success,
    ).toBe(false);

    expect(
      markFamilyPaidRequestSchema.safeParse({
        period: '2026-10',
        paid_on: '2026-10-15',
        expected_total_amount: '180000',
      }).success,
    ).toBe(false);
  });

  it('cancelFamilyPaymentQuerySchema menerima session_id opsional dan invoiceQuerySchema default unpaid', () => {
    expect(cancelFamilyPaymentQuerySchema.safeParse({ period: '2026-10' }).success).toBe(true);
    expect(cancelFamilyPaymentQuerySchema.safeParse({ period: '2026-10', session_id: sessionId1 }).success).toBe(true);
    expect(cancelFamilyPaymentQuerySchema.safeParse({ period: '2026-10', session_id: 'bukan-uuid' }).success).toBe(false);

    expect(invoiceScopeSchema.options).toEqual(['unpaid', 'all']);
    expect(invoiceQuerySchema.parse({ period: '2026-10' })).toEqual({ period: '2026-10', scope: 'unpaid' });
    expect(invoiceQuerySchema.parse({ period: '2026-10', scope: 'all' })).toEqual({ period: '2026-10', scope: 'all' });
    expect(invoiceQuerySchema.safeParse({ period: '2026-10', scope: 'partial' }).success).toBe(false);
  });

  it('baris tagihan admin & orang tua membawa status pembayaran per sesi tanpa membocorkan field internal', () => {
    const payment = {
      status: 'unpaid' as const,
      paid_amount: null,
      paid_on: null,
      outstanding_amount: '90000',
    };
    const baseLine = {
      session_id: sessionId1,
      lesson_date: '2026-10-01',
      start_time: '16:00',
      end_time: '17:30',
      tutor_name: 'Farhan',
      subject_name: 'Matematika',
      duration_minutes: 90,
      grade: '3 SD',
      hourly_rate: '60000',
      amount: '90000',
      payment,
    };
    expect(billingLineSchema.safeParse(baseLine).success).toBe(true);
    expect(parentBillingLineSchema.safeParse(baseLine).success).toBe(true);
    expect(parentBillingLineSchema.safeParse({ ...baseLine, admin_fee: '15000' }).success).toBe(false);

    expect(
      parentBillingResponseSchema.safeParse({
        period: '2026-10',
        student_id: UNKNOWN_ID,
        sessions: 1,
        total_amount: '90000',
        pending_sessions: 0,
        payment_status: 'unpaid',
        paid_sessions: 0,
        paid_amount: '0',
        paid_on: null,
        outstanding_amount: '90000',
        lines: [baseLine],
      }).success,
    ).toBe(true);

    expect(
      parentBillSchema.safeParse({
        period: '2026-10',
        sessions: 1,
        total_amount: '90000',
        pending_sessions: 0,
        payment_status: 'partial',
        paid_sessions: 0,
        paid_amount: '0',
        paid_on: null,
        outstanding_amount: '90000',
      }).success,
    ).toBe(true);
  });
});

describe('skema pembayaran honor tutor bulanan dan slip gaji (Opsi A)', () => {
  const tutorId = '00000000-0000-4000-8002-000000000001';
  const sessionId = '00000000-0000-4000-8005-000000000001';

  it('payrollPaymentStatusSchema mendukung unpaid, paid, dan mismatch', () => {
    expect(payrollPaymentStatusSchema.options).toEqual(['unpaid', 'paid', 'mismatch']);
    expect(payrollPaymentStatusSchema.safeParse('partial').success).toBe(false);
  });

  it('markPayrollPaidRequestSchema dan query slip/pembatalan memvalidasi input Admin', () => {
    expect(
      markPayrollPaidRequestSchema.safeParse({
        period: '2026-10',
        paid_on: '2026-11-02',
        expected_net_amount: '220000',
      }).success,
    ).toBe(true);

    expect(
      markPayrollPaidRequestSchema.safeParse({
        period: '2026-13',
        paid_on: '2026-11-02',
        expected_net_amount: '220000',
      }).success,
    ).toBe(false);

    expect(
      markPayrollPaidRequestSchema.safeParse({
        period: '2026-10',
        paid_on: '2026-11-02',
        expected_net_amount: '-1000',
      }).success,
    ).toBe(false);

    expect(cancelPayrollPaymentQuerySchema.safeParse({ period: '2026-10' }).success).toBe(true);
    expect(payrollSlipQuerySchema.safeParse({ period: '2026-10' }).success).toBe(true);
    expect(payrollSlipQuerySchema.safeParse({ period: '2026-10-01' }).success).toBe(false);
  });

  it('payrollPreviewResponseSchema, tutorPayrollResponseSchema, dan tutorDashboardSummarySchema menyertakan status pembayaran tanpa membocorkan field kotor', () => {
    const tutorSession = {
      session_id: sessionId,
      lesson_date: '2026-10-01',
      student_name: 'Aisyah',
      student_grade: '3 SD',
      subject_name: 'Matematika',
      duration_minutes: 90,
      status: 'approved' as const,
      validity: 'valid' as const,
      approval_status: null,
      counted: true,
      net_amount: '75000',
    };

    expect(tutorPayrollSessionLineSchema.safeParse(tutorSession).success).toBe(true);
    expect(tutorPayrollSessionLineSchema.safeParse({ ...tutorSession, gross_amount: '90000' }).success).toBe(false);
    expect(tutorPayrollSessionLineSchema.safeParse({ ...tutorSession, admin_fee: '15000' }).success).toBe(false);

    const tutorSummary = {
      tutor_id: tutorId,
      tutor_name: 'Farhan',
      tutor_avatar_seed: tutorId,
      counted_sessions: 1,
      not_counted_sessions: 0,
      gross_amount: '90000',
      admin_fee_amount: '15000',
      net_amount: '75000',
      payment_status: 'paid' as const,
      paid_amount: '75000',
      paid_on: '2026-11-02',
      outstanding_amount: '0',
      approved_sessions_without_rate: 0,
      sessions: [
        {
          ...tutorSession,
          hourly_rate: '60000',
          gross_amount: '90000',
          admin_fee: '15000',
        },
      ],
    };

    expect(payrollTutorSummarySchema.safeParse(tutorSummary).success).toBe(true);
    expect(
      payrollPreviewResponseSchema.safeParse({
        period: '2026-10',
        tutors: [tutorSummary],
        totals: { gross_amount: '90000', admin_fee_amount: '15000', net_amount: '75000' },
        paid_amount: '75000',
        outstanding_amount: '0',
        warnings: [],
      }).success,
    ).toBe(true);

    expect(
      tutorPayrollResponseSchema.safeParse({
        period: '2026-10',
        counted_sessions: 1,
        not_counted_sessions: 0,
        net_amount: '75000',
        payment_status: 'paid',
        paid_amount: '75000',
        paid_on: '2026-11-02',
        outstanding_amount: '0',
        sessions: [tutorSession],
        warnings: [],
      }).success,
    ).toBe(true);

    expect(
      tutorDashboardSummarySchema.safeParse({
        period: '2026-10',
        status_counts: { pending: 0, approved: 1, revision_requested: 0, rejected: 0 },
        honor: { estimated_amount: '75000', payment_status: 'paid', paid_on: '2026-11-02' },
      }).success,
    ).toBe(true);
  });
});
