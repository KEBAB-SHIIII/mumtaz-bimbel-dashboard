import { isoDateSchema } from '@mumtaz/contracts';
import { gradeChangeRequestSchema, applyGradeChangeRequestSchema } from '@mumtaz/contracts';
import { getGradeHistory, changeGrade } from '../services/master-data/grade-history.js';
import { listAvailablePeriods } from '../services/period-service.js';
import { Router } from 'express';
import {
  adminAttendanceListQuerySchema,
  adminCreateAttendanceRequestSchema,
  adminUpdateAttendanceRequestSchema,
  createParentRequestSchema,
  createStudentRequestSchema,
  createSubjectRequestSchema,
  createTutorRequestSchema,
  idParamSchema,
  masterDataListQuerySchema,
  periodQuerySchema,
  adminRevenueQuerySchema,
  billingQuerySchema,
  cancelFamilyPaymentQuerySchema,
  cancelPayrollPaymentQuerySchema,
  markFamilyPaidRequestSchema,
  markPayrollPaidRequestSchema,
  invoiceQuerySchema,
  payrollSlipQuerySchema,
  setValidityRequestSchema,
  sheetExportHistoryQuerySchema,
  sheetExportRequestSchema,
  updateParentRequestSchema,
  updateStudentRequestSchema,
  updateSubjectRequestSchema,
  updateTutorRequestSchema,
} from '@mumtaz/contracts';
import { authOf, requireRole } from '../auth/middleware.js';
import { parseInput } from '../lib/validation.js';
import {
  adminCreateAttendance,
  adminUpdateAttendance,
  countAdminAttendanceAnomalies,
  deleteAttendance,
  getAdminAttendanceDetail,
  listAdminAttendance,
  listAdminAttendanceOptions,
  setAttendanceValidity,
} from '../services/attendance/attendance-service.js';
import type { AnomalyQueue } from '../services/anomaly/anomaly-worker.js';
import type { ServiceContext } from '../services/context.js';
import { getAdminDashboardCharts, getAdminDashboardSummary, getAdminRegistrationSources, getAdminRevenue, getAdminStudentGrowth } from '../services/dashboard-service.js';
import * as parents from '../services/master-data/parents.js';
import * as students from '../services/master-data/students.js';
import * as subjects from '../services/master-data/subjects.js';
import * as tutors from '../services/master-data/tutors.js';
import { getPayrollPreview, getTutorSlipData } from '../services/payroll-service.js';
import { cancelTutorPayrollPayment, markTutorPayrollPaid } from '../services/payroll-payment-service.js';
import { payrollSlipFileName, renderPayrollSlipPdf } from '../services/payroll-slip-pdf.js';
import { getBilling, getFamilyBilling } from '../services/billing/billing-service.js';
import { billedName, invoiceFileName, renderInvoicePdf } from '../services/billing/invoice-pdf.js';
import { cancelFamilyPayment, markFamilyPaid } from '../services/billing/payment-service.js';
import { exportAttendanceToSheets, listExportHistory, type ExportDeps } from '../services/exports/attendance-export-service.js';

const idOf = (params: unknown) => parseInput(idParamSchema, params).id;

/** Semua route `/admin/*` — role Admin saja (role guard di level router). */
export function adminRouter(ctx: ServiceContext, exportDeps: ExportDeps, anomalyQueue: AnomalyQueue) {
  const router = Router();
  router.use('/admin', requireRole('admin'));

  router.get('/admin/periods', async (_req, res) => {
    res.json(await listAvailablePeriods(ctx, {}));
  });

  // --- Dashboard, penagihan, honor --------------------------------------------
  router.get('/admin/dashboard/summary', async (req, res) => {
    const { period } = parseInput(periodQuerySchema, req.query);
    res.json(await getAdminDashboardSummary(ctx, period));
  });

  /** Grafik pendapatan Januari–Desember untuk satu tahun (filter tahun). */
  router.get('/admin/dashboard/revenue', async (req, res) => {
    const { year } = parseInput(adminRevenueQuerySchema, req.query);
    res.json(await getAdminRevenue(ctx, year));
  });

  /** Grafik peringkat tutor, komposisi jenjang, dan pertumbuhan murid untuk periode terpilih. */
  router.get('/admin/dashboard/charts', async (req, res) => {
    const { period } = parseInput(periodQuerySchema, req.query);
    res.json(await getAdminDashboardCharts(ctx, period));
  });

  /** Grafik pertumbuhan murid aktif Januari–Desember (filter tahun, sama dengan grafik pendapatan). */
  router.get('/admin/dashboard/student-growth', async (req, res) => {
    const { year } = parseInput(adminRevenueQuerySchema, req.query);
    res.json(await getAdminStudentGrowth(ctx, year));
  });

  /** Grafik sumber pendaftaran: jumlah murid aktif per kanal. */
  router.get('/admin/dashboard/registration-sources', async (_req, res) => {
    res.json(await getAdminRegistrationSources(ctx));
  });

  /** Penagihan Orang Tua: sesi yang dihitung per keluarga (orang tua) + total tagihan (menggantikan Rekap). */
  router.get('/admin/billing', async (req, res) => {
    res.json(await getBilling(ctx, parseInput(billingQuerySchema, req.query)));
  });

  /** Invoice PDF gabungan satu keluarga (semua anak bertagihan) untuk satu periode. */
  router.get('/admin/billing/families/:id/invoice.pdf', async (req, res) => {
    const { period, scope } = parseInput(invoiceQuerySchema, req.query);
    const family = await getFamilyBilling(ctx, idOf(req.params), period);
    const partialUnpaidOnly = scope === 'unpaid' && family.paid_sessions > 0;
    const pdf = await renderInvoicePdf({ period, family, scope, now: ctx.now() });
    res
      .status(200)
      .set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${invoiceFileName(period, billedName(family), partialUnpaidOnly)}"`,
        'Cache-Control': 'no-store',
      })
      .send(pdf);
  });

  /** Tandai lunas sesi terpilih milik satu keluarga pada periode. */
  router.post('/admin/billing/families/:id/payment', async (req, res) => {
    const input = parseInput(markFamilyPaidRequestSchema, req.body);
    res.json(await markFamilyPaid(ctx, authOf(req).userId, idOf(req.params), input));
  });

  /** Batalkan status lunas satu sesi atau seluruh sesi keluarga pada periode (soft cancel; riwayat tetap ada). */
  router.delete('/admin/billing/families/:id/payment', async (req, res) => {
    const { period, session_id } = parseInput(cancelFamilyPaymentQuerySchema, req.query);
    res.json(await cancelFamilyPayment(ctx, authOf(req).userId, idOf(req.params), period, session_id));
  });

  router.get('/admin/payroll/preview', async (req, res) => {
    const { period } = parseInput(periodQuerySchema, req.query);
    res.json(await getPayrollPreview(ctx, period));
  });

  /** Unduh slip gaji PDF bersih satu tutor (Admin dapat mengunduh kapan saja). */
  router.get('/admin/payroll/tutors/:id/slip.pdf', async (req, res) => {
    const { period } = parseInput(payrollSlipQuerySchema, req.query);
    const slip = await getTutorSlipData(ctx, idOf(req.params), period);
    const pdf = await renderPayrollSlipPdf({ period, slip, now: ctx.now() });
    res
      .status(200)
      .set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${payrollSlipFileName(period, slip.tutor_name)}"`,
        'Cache-Control': 'no-store',
      })
      .send(pdf);
  });

  /** Tandai gaji bulanan tutor sudah dibayarkan. */
  router.post('/admin/payroll/tutors/:id/payment', async (req, res) => {
    const input = parseInput(markPayrollPaidRequestSchema, req.body);
    res.json(await markTutorPayrollPaid(ctx, authOf(req).userId, idOf(req.params), input));
  });

  /** Batalkan status dibayarkan gaji bulanan tutor (soft cancel; riwayat tetap tersimpan). */
  router.delete('/admin/payroll/tutors/:id/payment', async (req, res) => {
    const { period } = parseInput(cancelPayrollPaymentQuerySchema, req.query);
    res.json(await cancelTutorPayrollPayment(ctx, authOf(req).userId, idOf(req.params), period));
  });

  // --- Ekspor Google Sheets (on-demand Admin; tidak pernah dari submit Tutor) ---
  router.post('/admin/reports/google-sheets/attendance', async (req, res) => {
    const input = parseInput(sheetExportRequestSchema, req.body);
    res.json(await exportAttendanceToSheets(ctx, exportDeps, authOf(req).userId, input));
  });

  router.get('/admin/reports/google-sheets/attendance/history', async (req, res) => {
    res.json(await listExportHistory(ctx, parseInput(sheetExportHistoryQuerySchema, req.query)));
  });

  // --- Absensi -------------------------------------------------------------
  /** Sesi lain yang temuannya merujuk sesi yang dikoreksi/dihapus → analisis ulang setelah commit. */
  const requeueDependents = (ids: readonly string[]) => ids.forEach((id) => anomalyQueue.enqueue(id));

  router.get('/admin/attendance', async (req, res) => {
    res.json(await listAdminAttendance(ctx, parseInput(adminAttendanceListQuerySchema, req.query)));
  });

  /** Jumlah sesi dengan temuan anomali aktif pada periode (badge sidebar Admin; read-only ringan). */
  router.get('/admin/attendance/anomaly-count', async (req, res) => {
    const { period } = parseInput(periodQuerySchema, req.query);
    res.json(await countAdminAttendanceAnomalies(ctx, period));
  });

  router.get('/admin/attendance/:id', async (req, res) => {
    res.json(await getAdminAttendanceDetail(ctx, idOf(req.params)));
  });

  router.get('/admin/attendance-options', async (req, res) => {
    const date = parseInput(isoDateSchema.optional(), req.query.lesson_date);
    res.json(await listAdminAttendanceOptions(ctx, date));
  });

  /** CRUD penuh Admin (revisi PM): koreksi bila AI salah label atau data keliru. */
  router.post('/admin/attendance', async (req, res) => {
    const session = await adminCreateAttendance(ctx, parseInput(adminCreateAttendanceRequestSchema, req.body));
    // Sesi catatan Admin divalidasi AI seperti submit Tutor.
    anomalyQueue.enqueue(session.id);
    res.status(201).json(session);
  });

  router.put('/admin/attendance/:id', async (req, res) => {
    const input = parseInput(adminUpdateAttendanceRequestSchema, req.body);
    res.json(await adminUpdateAttendance(ctx, idOf(req.params), input, requeueDependents));
  });

  router.delete('/admin/attendance/:id', async (req, res) => {
    await deleteAttendance(ctx, idOf(req.params), requeueDependents);
    res.status(204).end();
  });

  /** Koreksi label validitas AI / pilih status approval sesi Perlu revisi. */
  router.patch('/admin/attendance/:id/validity', async (req, res) => {
    const input = parseInput(setValidityRequestSchema, req.body);
    res.json(await setAttendanceValidity(ctx, authOf(req).userId, idOf(req.params), input));
  });

  // --- Master Data: tanpa DELETE; gunakan soft deactivation (`is_active`) ----
  router.get('/admin/tutors', async (req, res) => {
    res.json(await tutors.listTutors(ctx, parseInput(masterDataListQuerySchema, req.query)));
  });
  router.post('/admin/tutors', async (req, res) => {
    const issued = await tutors.createTutor(ctx, parseInput(createTutorRequestSchema, req.body));
    // Password sementara hanya ada di respons ini; jangan di-cache.
    res.status(201).set('Cache-Control', 'no-store').json(issued);
  });
  router.get('/admin/tutors/:id', async (req, res) => {
    res.json(await tutors.getTutor(ctx, idOf(req.params)));
  });
  router.post('/admin/tutors/:id/reset-password', async (req, res) => {
    const issued = await tutors.resetTutorPassword(ctx, idOf(req.params));
    res.set('Cache-Control', 'no-store').json(issued);
  });
  router.patch('/admin/tutors/:id', async (req, res) => {
    res.json(await tutors.updateTutor(ctx, idOf(req.params), parseInput(updateTutorRequestSchema, req.body)));
  });

  router.get('/admin/students', async (req, res) => {
    res.json(await students.listStudents(ctx, parseInput(masterDataListQuerySchema, req.query)));
  });
  router.post('/admin/students', async (req, res) => {
    res.status(201).json(await students.createStudent(ctx, parseInput(createStudentRequestSchema, req.body)));
  });
  router.get('/admin/students/:id', async (req, res) => {
    res.json(await students.getStudent(ctx, idOf(req.params)));
  });
  router.get('/admin/students/:id/grade-history', async (req, res) => {
    res.json(await getGradeHistory(ctx, idOf(req.params)));
  });
  router.post('/admin/students/:id/grade-history/preview', async (req, res) => {
    res.json(await changeGrade(ctx, idOf(req.params), parseInput(gradeChangeRequestSchema, req.body)));
  });
  router.post('/admin/students/:id/grade-history', async (req, res) => {
    const { preview_token, ...input } = parseInput(applyGradeChangeRequestSchema, req.body);
    res.json(await changeGrade(ctx, idOf(req.params), input, { token:preview_token, userId:authOf(req).userId }));
  });
  router.patch('/admin/students/:id', async (req, res) => {
    res.json(await students.updateStudent(ctx, idOf(req.params), parseInput(updateStudentRequestSchema, req.body)));
  });

  router.get('/admin/parents', async (req, res) => {
    res.json(await parents.listParents(ctx, parseInput(masterDataListQuerySchema, req.query)));
  });
  router.post('/admin/parents', async (req, res) => {
    const issued = await parents.createParent(ctx, parseInput(createParentRequestSchema, req.body));
    // Kode mentah hanya ada di respons ini; jangan di-cache.
    res.status(201).set('Cache-Control', 'no-store').json(issued);
  });
  router.get('/admin/parents/:id', async (req, res) => {
    res.json(await parents.getParent(ctx, idOf(req.params)));
  });
  router.patch('/admin/parents/:id', async (req, res) => {
    res.json(await parents.updateParent(ctx, idOf(req.params), parseInput(updateParentRequestSchema, req.body)));
  });
  router.post('/admin/parents/:id/rotate-access-code', async (req, res) => {
    const issued = await parents.rotateParentAccessCode(ctx, idOf(req.params));
    res.set('Cache-Control', 'no-store').json(issued);
  });

  router.get('/admin/subjects', async (req, res) => {
    res.json(await subjects.listSubjects(ctx, parseInput(masterDataListQuerySchema, req.query)));
  });
  router.post('/admin/subjects', async (req, res) => {
    res.status(201).json(await subjects.createSubject(ctx, parseInput(createSubjectRequestSchema, req.body)));
  });
  router.get('/admin/subjects/:id', async (req, res) => {
    res.json(await subjects.getSubject(ctx, idOf(req.params)));
  });
  router.patch('/admin/subjects/:id', async (req, res) => {
    res.json(await subjects.updateSubject(ctx, idOf(req.params), parseInput(updateSubjectRequestSchema, req.body)));
  });

  return router;
}
