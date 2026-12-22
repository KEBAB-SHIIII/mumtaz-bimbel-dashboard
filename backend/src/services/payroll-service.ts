import { and, eq, isNull } from 'drizzle-orm';
import { Decimal } from 'decimal.js';
import type {
  PayrollPaymentStatus,
  PayrollPreviewResponse,
  PayrollSessionLine,
  PayrollTutorSummary,
  Period,
  SessionStatus,
  SessionValidity,
  TutorPayrollResponse,
} from '@mumtaz/contracts';
import { approvalStatusOf } from '@mumtaz/contracts';
import { lessonSessions, payrollPayments, tutors as tutorsTable, users } from '../db/schema.js';
import { money } from '../lib/format.js';
import { notFound } from '../lib/http-error.js';
import type { ServiceContext } from './context.js';
import { sessionsInPeriod, type SessionView } from './attendance/session-query.js';

interface ActivePayrollPayment {
  tutor_id: string;
  paid_amount: string;
  paid_on: string;
}

function payrollPaymentOf(netAmount: string, active: ActivePayrollPayment | undefined): {
  payment_status: PayrollPaymentStatus;
  paid_amount: string;
  paid_on: string | null;
  outstanding_amount: string;
} {
  if (!active) {
    return {
      payment_status: 'unpaid',
      paid_amount: '0',
      paid_on: null,
      outstanding_amount: money(netAmount),
    };
  }
  const outstanding = new Decimal(netAmount).minus(active.paid_amount);
  return {
    payment_status: outstanding.isZero() ? 'paid' : 'mismatch',
    paid_amount: money(active.paid_amount),
    paid_on: active.paid_on,
    outstanding_amount: money(outstanding),
  };
}

/**
 * Nominal sesi hanya bila dihitung (approved) DAN punya snapshot tarif. Potongan Admin dari snapshot;
 * snapshot lama tanpa potongan dianggap Rp0 (sebelum potongan berlaku).
 */
function pricedSnapshot(row: SessionView): { gross: Decimal; fee: Decimal } | null {
  if (row.status !== 'approved' || row.rate_amount_snapshot === null) return null;
  return { gross: new Decimal(row.rate_amount_snapshot), fee: new Decimal(row.admin_fee_snapshot ?? 0) };
}

function toSessionLine(row: SessionView): PayrollSessionLine {
  const priced = pricedSnapshot(row);
  const validity = row.validity as SessionValidity | null;
  return {
    session_id: row.id,
    lesson_date: row.lesson_date,
    student_name: row.student_name,
    student_grade: row.grade,
    grade_source: row.grade_source,
    subject_name: row.subject_name,
    duration_minutes: row.duration_minutes,
    status: row.status as SessionStatus,
    validity,
    approval_status: approvalStatusOf(validity, row.status as SessionStatus),
    counted: priced !== null,
    hourly_rate: row.hourly_rate_snapshot,
    gross_amount: priced ? money(priced.gross) : null,
    admin_fee: priced ? money(priced.fee) : null,
    net_amount: priced ? money(priced.gross.minus(priced.fee)) : null,
  };
}

function summarizeTutor(
  tutorId: string,
  tutorName: string,
  avatarSeed: string,
  rows: SessionView[],
  activePayment: ActivePayrollPayment | undefined,
): PayrollTutorSummary {
  let gross = new Decimal(0);
  let fee = new Decimal(0);
  let counted = 0;
  for (const row of rows) {
    const priced = pricedSnapshot(row);
    if (!priced) continue;
    counted += 1;
    gross = gross.plus(priced.gross);
    fee = fee.plus(priced.fee);
  }
  const approved = rows.filter((row) => row.status === 'approved').length;
  const netAmount = money(gross.minus(fee));
  const payment = payrollPaymentOf(netAmount, activePayment);

  return {
    tutor_id: tutorId,
    tutor_name: tutorName,
    tutor_avatar_seed: avatarSeed,
    counted_sessions: counted,
    not_counted_sessions: rows.length - counted,
    gross_amount: money(gross),
    admin_fee_amount: money(fee),
    net_amount: netAmount,
    ...payment,
    approved_sessions_without_rate: approved - counted,
    sessions: rows
      .map(toSessionLine)
      .sort((a, b) => a.lesson_date.localeCompare(b.lesson_date) || a.session_id.localeCompare(b.session_id)),
  };
}

/**
 * Honor (docs/03 §9; revisi PM D-25): periode berbasis `lesson_date`; hanya sesi dihitung dengan
 * snapshot tarif yang bernominal; aritmetika `decimal.js`; sesi dihitung tanpa tarif tidak diberi
 * nominal palsu, melainkan warning. Status pembayaran bulanan berasal dari baris aktif `payroll_payments`.
 */
export async function getPayrollPreview(
  ctx: ServiceContext,
  period: Period,
  options: { tutorId?: string } = {},
): Promise<PayrollPreviewResponse> {
  const [rows, paymentRows, avatarRows] = await Promise.all([
    sessionsInPeriod(
      ctx.db,
      period,
      options.tutorId ? eq(lessonSessions.tutor_id, options.tutorId) : undefined,
    ),
    ctx.db
      .select({
        tutor_id: payrollPayments.tutor_id,
        paid_amount: payrollPayments.paid_amount,
        paid_on: payrollPayments.paid_on,
      })
      .from(payrollPayments)
      .where(
        and(
          eq(payrollPayments.period, period),
          isNull(payrollPayments.cancelled_at),
          ...(options.tutorId ? [eq(payrollPayments.tutor_id, options.tutorId)] : []),
        ),
      ),
    // Avatar sama dengan yang tampil di akun tutor: pilihan Profil, atau default dari `users.id`.
    ctx.db
      .select({ tutor_id: tutorsTable.id, user_id: users.id, avatar_seed: users.avatar_seed })
      .from(tutorsTable)
      .innerJoin(users, eq(users.id, tutorsTable.user_id))
      .where(options.tutorId ? eq(tutorsTable.id, options.tutorId) : undefined),
  ]);

  const avatarByTutor = new Map(avatarRows.map((row) => [row.tutor_id, row.avatar_seed ?? row.user_id] as const));

  const paymentByTutor = new Map(paymentRows.map((row) => [row.tutor_id, row] as const));
  const byTutor = new Map<string, { name: string; rows: SessionView[] }>();
  for (const row of rows) {
    const group = byTutor.get(row.tutor_id) ?? { name: row.tutor_name, rows: [] };
    group.rows.push(row);
    byTutor.set(row.tutor_id, group);
  }

  const tutors = [...byTutor.entries()]
    .map(([tutorId, group]) =>
      summarizeTutor(tutorId, group.name, avatarByTutor.get(tutorId) ?? tutorId, group.rows, paymentByTutor.get(tutorId)),
    )
    .sort((a, b) => a.tutor_name.localeCompare(b.tutor_name) || a.tutor_id.localeCompare(b.tutor_id));

  const sum = (key: 'gross_amount' | 'admin_fee_amount' | 'net_amount' | 'paid_amount' | 'outstanding_amount') =>
    money(tutors.reduce((total, tutor) => total.plus(tutor[key]), new Decimal(0)));
  const warnings = tutors
    .filter((tutor) => tutor.approved_sessions_without_rate > 0)
    .map(
      (tutor) =>
        `${tutor.tutor_name}: ${tutor.approved_sessions_without_rate} sesi dihitung belum memiliki tarif (kelas murid tidak didukung); nominal tidak dihitung.`,
    );

  return {
    period,
    tutors,
    totals: { gross_amount: sum('gross_amount'), admin_fee_amount: sum('admin_fee_amount'), net_amount: sum('net_amount') },
    paid_amount: sum('paid_amount'),
    outstanding_amount: sum('outstanding_amount'),
    warnings,
  };
}

/**
 * Honor Saya: tutor login saja dan HANYA pendapatan bersih (revisi PM); tarif kotor dan potongan
 * Admin tidak pernah dikirim ke Tutor.
 */
export async function getTutorPayroll(ctx: ServiceContext, tutorId: string, period: Period): Promise<TutorPayrollResponse> {
  const preview = await getPayrollPreview(ctx, period, { tutorId });
  const tutor = preview.tutors[0];
  return {
    period,
    counted_sessions: tutor?.counted_sessions ?? 0,
    not_counted_sessions: tutor?.not_counted_sessions ?? 0,
    net_amount: tutor?.net_amount ?? '0',
    payment_status: tutor?.payment_status ?? 'unpaid',
    paid_amount: tutor?.paid_amount ?? '0',
    paid_on: tutor?.paid_on ?? null,
    outstanding_amount: tutor?.outstanding_amount ?? '0',
    sessions: (tutor?.sessions ?? []).map(({ gross_amount: _gross, admin_fee: _fee, hourly_rate: _hourly, ...line }) => line),
    warnings: tutor && tutor.approved_sessions_without_rate > 0
      ? [`${tutor.approved_sessions_without_rate} sesi dihitung belum memiliki tarif; hubungi Admin.`]
      : [],
  };
}

export interface TutorSlipSession {
  session_id: string;
  lesson_date: string;
  student_name: string;
  student_grade: string;
  subject_name: string;
  duration_minutes: number;
  validity: SessionValidity | null;
  counted: boolean;
  net_amount: string | null;
}

export interface TutorSlipData {
  tutor_id: string;
  tutor_name: string;
  counted_sessions: number;
  not_counted_sessions: number;
  net_amount: string;
  payment_status: PayrollPaymentStatus;
  paid_amount: string;
  paid_on: string | null;
  outstanding_amount: string;
  sessions: TutorSlipSession[];
}

/** Data slip gaji bersama (Opsi A): hanya honor bersih & tanpa field kotor/potongan admin. */
export async function getTutorSlipData(ctx: ServiceContext, tutorId: string, period: Period): Promise<TutorSlipData> {
  const preview = await getPayrollPreview(ctx, period, { tutorId });
  const tutor = preview.tutors[0];
  if (!tutor) throw notFound('Data honor tutor pada periode ini');

  return {
    tutor_id: tutor.tutor_id,
    tutor_name: tutor.tutor_name,
    counted_sessions: tutor.counted_sessions,
    not_counted_sessions: tutor.not_counted_sessions,
    net_amount: tutor.net_amount,
    payment_status: tutor.payment_status,
    paid_amount: tutor.paid_amount,
    paid_on: tutor.paid_on,
    outstanding_amount: tutor.outstanding_amount,
    sessions: tutor.sessions.map((line) => ({
      session_id: line.session_id,
      lesson_date: line.lesson_date,
      student_name: line.student_name,
      student_grade: line.student_grade,
      subject_name: line.subject_name,
      duration_minutes: line.duration_minutes,
      validity: line.validity,
      counted: line.counted,
      net_amount: line.net_amount,
    })),
  };
}
