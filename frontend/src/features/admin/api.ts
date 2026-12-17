import { gradeHistoryResponseSchema, gradeChangePreviewSchema, type GradeChangeRequest } from '@mumtaz/contracts';
import { z, type z as ZodNamespace } from 'zod';
import {
  adminAttendanceDetailSchema,
  adminAttendanceListItemSchema,
  adminAttendanceOptionsSchema,
  adminDashboardChartsSchema,
  adminDashboardSummarySchema,
  adminRegistrationSourcesSchema,
  adminRevenueSchema,
  adminStudentGrowthSchema,
  paginatedSchema,
  parentAccessCodeIssuedSchema,
  parentSchema,
  payrollPreviewResponseSchema,
  payrollTutorSummarySchema,
  billingFamilySchema,
  billingResponseSchema,
  sheetExportResponseSchema,
  sheetExportRunSchema,
  studentSchema,
  subjectSchema,
  tutorCredentialIssuedSchema,
  tutorSchema,
  type AdminAttendanceListQuery,
  type AdminCreateAttendanceRequest,
  type AdminUpdateAttendanceRequest,
  type InvoiceScope,
  type MarkFamilyPaidRequest,
  type MarkPayrollPaidRequest,
  type Paginated,
  type SetValidityRequest,
  type SheetExportRequest,
} from '@mumtaz/contracts';
import { apiClient } from '../../lib/api-client';
import { fileNameFromDisposition } from '../../lib/download';

type QueryParams = Record<string, string | number | boolean | undefined>;

/** Buang parameter kosong agar URL bersih dan query key stabil. */
function compact(params: QueryParams): QueryParams {
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== ''));
}

async function get<S extends ZodNamespace.ZodType>(schema: S, url: string, params?: QueryParams): Promise<z.output<S>> {
  const { data } = await apiClient.get<unknown>(url, params ? { params: compact(params) } : undefined);
  return schema.parse(data);
}

// --- Dashboard, penagihan, honor -------------------------------------------------

export const fetchAdminDashboard = (period: string) =>
  get(adminDashboardSummarySchema, '/admin/dashboard/summary', { period });

/** Grafik pendapatan Jan–Des; tanpa `year` backend memilih tahun terbaru yang punya data. */
export const fetchAdminRevenue = (year?: number) =>
  get(adminRevenueSchema, '/admin/dashboard/revenue', { year });

/** Grafik peringkat tutor, komposisi jenjang, dan pertumbuhan murid untuk periode terpilih. */
export const fetchAdminDashboardCharts = (period: string) =>
  get(adminDashboardChartsSchema, '/admin/dashboard/charts', { period });

/** Pertumbuhan murid aktif Jan–Des; tanpa `year` backend memilih tahun terbaru yang punya data. */
export const fetchAdminStudentGrowth = (year?: number) =>
  get(adminStudentGrowthSchema, '/admin/dashboard/student-growth', { year });

/** Jumlah murid aktif per sumber pendaftaran (grafik dashboard). */
export const fetchAdminRegistrationSources = () =>
  get(adminRegistrationSourcesSchema, '/admin/dashboard/registration-sources');

/** Tagihan per keluarga (orang tua); filter nama orang tua/anak dilakukan di klien. */
export const fetchBilling = (period: string) => get(billingResponseSchema, '/admin/billing', { period });

/** Unduh invoice PDF gabungan satu keluarga (Axios + cookie session); default hanya sesi belum lunas (Opsi B). */
export async function downloadInvoice(familyId: string, period: string, scope: InvoiceScope = 'unpaid'): Promise<{ blob: Blob; fileName: string }> {
  const response = await apiClient.get<Blob>(`/admin/billing/families/${encodeURIComponent(familyId)}/invoice.pdf`, {
    params: { period, scope },
    responseType: 'blob',
  });
  const fileName = fileNameFromDisposition(response.headers['content-disposition'], `tagihan-${period}.pdf`);
  return { blob: response.data, fileName };
}

/** Tandai lunas sesi terpilih milik satu keluarga; `expected_amount` mencegah menimpa data usang (409). */
export async function markFamilyPaid(familyId: string, input: MarkFamilyPaidRequest) {
  const { data } = await apiClient.post<unknown>(`/admin/billing/families/${encodeURIComponent(familyId)}/payment`, input);
  return billingFamilySchema.parse(data);
}

/** Batalkan status lunas satu sesi atau seluruh sesi keluarga pada periode (riwayat tetap tersimpan di server). */
export async function cancelFamilyPayment(familyId: string, period: string, sessionId?: string) {
  const params = sessionId ? { period, session_id: sessionId } : { period };
  const { data } = await apiClient.delete<unknown>(`/admin/billing/families/${encodeURIComponent(familyId)}/payment`, { params });
  return billingFamilySchema.parse(data);
}

export const fetchPayrollPreview = (period: string) =>
  get(payrollPreviewResponseSchema, '/admin/payroll/preview', { period });

/** Unduh slip gaji PDF bersih satu tutor (Admin dapat mengunduh kapan saja). */
export async function downloadPayrollSlip(tutorId: string, period: string): Promise<{ blob: Blob; fileName: string }> {
  const response = await apiClient.get<Blob>(`/admin/payroll/tutors/${encodeURIComponent(tutorId)}/slip.pdf`, {
    params: { period },
    responseType: 'blob',
  });
  const fileName = fileNameFromDisposition(response.headers['content-disposition'], `slip-gaji-${period}.pdf`);
  return { blob: response.data, fileName };
}

/** Tandai gaji bulanan satu tutor sudah dibayarkan. */
export async function markTutorPayrollPaid(tutorId: string, input: MarkPayrollPaidRequest) {
  const { data } = await apiClient.post<unknown>(`/admin/payroll/tutors/${encodeURIComponent(tutorId)}/payment`, input);
  return payrollTutorSummarySchema.parse(data);
}

/** Batalkan status dibayarkan gaji bulanan tutor pada periode (soft cancel; riwayat tetap tersimpan). */
export async function cancelTutorPayrollPayment(tutorId: string, period: string) {
  const { data } = await apiClient.delete<unknown>(`/admin/payroll/tutors/${encodeURIComponent(tutorId)}/payment`, {
    params: { period },
  });
  return payrollTutorSummarySchema.parse(data);
}

// --- Data Absensi ----------------------------------------------------------------

export type AttendanceFilters = Partial<Omit<AdminAttendanceListQuery, 'period'>> & { period: string };

export const fetchAdminAttendance = (filters: AttendanceFilters) =>
  get(paginatedSchema(adminAttendanceListItemSchema), '/admin/attendance', filters);

/** Jumlah sesi beranomali aktif pada periode (endpoint hitung ringan untuk badge sidebar). */
const adminAttendanceAnomalyCountSchema = z.object({ count: z.number().int().nonnegative() });
export const fetchAdminAttendanceAnomalyCount = (period: string) =>
  get(adminAttendanceAnomalyCountSchema, '/admin/attendance/anomaly-count', { period });

export const fetchAdminAttendanceDetail = (id: string) =>
  get(adminAttendanceDetailSchema, `/admin/attendance/${encodeURIComponent(id)}`);

export const fetchAdminAttendanceOptions = () => get(adminAttendanceOptionsSchema, '/admin/attendance-options');

/** Koreksi label validitas AI / pilih status approval sesi Perlu revisi. */
export async function setAttendanceValidity(id: string, input: SetValidityRequest) {
  const { data } = await apiClient.patch<unknown>(`/admin/attendance/${encodeURIComponent(id)}/validity`, input);
  return adminAttendanceDetailSchema.parse(data);
}

export async function createAttendance(input: AdminCreateAttendanceRequest) {
  const { data } = await apiClient.post<unknown>('/admin/attendance', input);
  return adminAttendanceDetailSchema.parse(data);
}

export async function updateAttendance(id: string, input: AdminUpdateAttendanceRequest) {
  const { data } = await apiClient.put<unknown>(`/admin/attendance/${encodeURIComponent(id)}`, input);
  return adminAttendanceDetailSchema.parse(data);
}

export async function deleteAttendance(id: string) {
  await apiClient.delete(`/admin/attendance/${encodeURIComponent(id)}`);
}

// --- Master Data -------------------------------------------------------------------

export const MASTER_DATA_SCHEMAS = {
  tutors: tutorSchema,
  students: studentSchema,
  parents: parentSchema,
  subjects: subjectSchema,
} as const;

export type MasterDataEntity = keyof typeof MASTER_DATA_SCHEMAS;
export type MasterDataRow<E extends MasterDataEntity> = z.output<(typeof MASTER_DATA_SCHEMAS)[E]>;

export function fetchMasterData<E extends MasterDataEntity>(entity: E, params: QueryParams): Promise<Paginated<MasterDataRow<E>>> {
  return get(paginatedSchema(MASTER_DATA_SCHEMAS[entity]), `/admin/${entity}`, params) as Promise<Paginated<MasterDataRow<E>>>;
}

export async function createMasterData<E extends MasterDataEntity>(entity: E, body: object): Promise<MasterDataRow<E>> {
  const { data } = await apiClient.post<unknown>(`/admin/${entity}`, body);
  return MASTER_DATA_SCHEMAS[entity].parse(data) as MasterDataRow<E>;
}

export async function updateMasterData<E extends MasterDataEntity>(entity: E, id: string, body: object): Promise<MasterDataRow<E>> {
  const { data } = await apiClient.patch<unknown>(`/admin/${entity}/${encodeURIComponent(id)}`, body);
  return MASTER_DATA_SCHEMAS[entity].parse(data) as MasterDataRow<E>;
}

/** Respons create/reset tutor memuat password sementara SEKALI (tidak disimpan di cache). */
export async function createTutor(body: object) {
  const { data } = await apiClient.post<unknown>('/admin/tutors', body);
  return tutorCredentialIssuedSchema.parse(data);
}

export async function resetTutorPassword(id: string) {
  const { data } = await apiClient.post<unknown>(`/admin/tutors/${encodeURIComponent(id)}/reset-password`);
  return tutorCredentialIssuedSchema.parse(data);
}

/** Respons create parent memuat kode akses mentah SEKALI (tidak disimpan di cache). */
export async function createParent(body: object) {
  const { data } = await apiClient.post<unknown>('/admin/parents', body);
  return parentAccessCodeIssuedSchema.parse(data);
}

export async function rotateParentAccessCode(id: string) {
  const { data } = await apiClient.post<unknown>(`/admin/parents/${encodeURIComponent(id)}/rotate-access-code`);
  return parentAccessCodeIssuedSchema.parse(data);
}

// --- Ekspor Google Sheets (on-demand Admin) ------------------------------------------

/** Ekspor delapan kolom absensi periode ke tab `Absensi YYYY-MM` (replace isi tab). */
export async function exportAttendanceToSheets(input: SheetExportRequest) {
  const { data } = await apiClient.post<unknown>('/admin/reports/google-sheets/attendance', input);
  return sheetExportResponseSchema.parse(data).export;
}

export const fetchExportHistory = (params: { page?: number; page_size?: number; period?: string }) =>
  get(paginatedSchema(sheetExportRunSchema), '/admin/reports/google-sheets/attendance/history', params);

export const fetchGradeHistory = (id: string) => get(gradeHistoryResponseSchema, `/admin/students/${encodeURIComponent(id)}/grade-history`);
export async function previewGradeChange(id: string, input: GradeChangeRequest) {
  const {data} = await apiClient.post(`/admin/students/${encodeURIComponent(id)}/grade-history/preview`, input);
  return gradeChangePreviewSchema.parse(data);
}
export async function applyGradeChange(id: string, input: GradeChangeRequest, token: string) {
  const {data} = await apiClient.post(`/admin/students/${encodeURIComponent(id)}/grade-history`, {...input, preview_token:token});
  return gradeChangePreviewSchema.parse(data);
}
