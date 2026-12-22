import { and, count, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { Decimal } from 'decimal.js';
import type {
  BillingFamily,
  BillingLine,
  BillingQuery,
  BillingResponse,
  BillingStudent,
  ParentBillingResponse,
  ParentBillsResponse,
} from '@mumtaz/contracts';
import { lessonSessions, parentStudents, users } from '../../db/schema.js';
import { money } from '../../lib/format.js';
import { notFound } from '../../lib/http-error.js';
import type { ServiceContext } from '../context.js';
import { hhmm, lessonDateInPeriod, sessionsInPeriod, type SessionView } from '../attendance/session-query.js';
import { assertParentLinked } from '../parent-service.js';
import { activeSessionPayments, aggregatePayments, sessionPaymentOf } from './payment-status.js';

type PendingBillingLine = Omit<BillingLine, 'payment'>;

function toPendingLine(row: SessionView, amount: Decimal): PendingBillingLine {
  return {
    session_id: row.id,
    lesson_date: row.lesson_date,
    start_time: hhmm(row.start_time),
    end_time: hhmm(row.end_time),
    tutor_name: row.tutor_name,
    subject_name: row.subject_name,
    duration_minutes: row.duration_minutes,
    amount: money(amount),
    grade: row.grade,
    grade_source: row.grade_source,
    hourly_rate: row.hourly_rate_snapshot,
  };
}

const byLessonTime = (a: SessionView, b: SessionView) =>
  a.lesson_date.localeCompare(b.lesson_date) ||
  (hhmm(a.start_time) ?? '').localeCompare(hhmm(b.start_time) ?? '') ||
  a.id.localeCompare(b.id);

export interface StudentBilling {
  students: BillingStudent[];
  /** Sesi dihitung tanpa tarif (kelas tidak didukung): tidak ditagih, perlu dicek Admin. */
  warnings: string[];
}

/**
 * Tagihan per murid: hanya sesi yang dihitung (approved; Valid atau Perlu revisi yang Disetujui) dengan
 * tarif les snapshot (kotor) per sesi. Sesi dihitung tanpa tarif tidak diberi nominal palsu; muncul sebagai
 * peringatan. Dipakai Penagihan Admin (dikelompokkan per keluarga) dan Tagihan Orang Tua (satu anak).
 */
export async function billStudents(
  ctx: ServiceContext,
  period: BillingQuery['period'],
  studentId?: string,
  studentIds?: readonly string[],
): Promise<StudentBilling> {
  if (studentIds && studentIds.length === 0) return { students: [], warnings: [] };
  const rows = (
    await sessionsInPeriod(
      ctx.db,
      period,
      and(
        eq(lessonSessions.status, 'approved'),
        studentId ? eq(lessonSessions.student_id, studentId) : undefined,
        studentIds ? inArray(lessonSessions.student_id, [...studentIds]) : undefined,
      ),
    )
  ).sort(byLessonTime);

  const byStudent = new Map<string, { first: SessionView; lines: PendingBillingLine[]; total: Decimal }>();
  const pricedSessionIds: string[] = [];
  const unpriced = new Map<string, number>();
  for (const row of rows) {
    if (row.rate_amount_snapshot === null) {
      unpriced.set(row.student_name, (unpriced.get(row.student_name) ?? 0) + 1);
      continue;
    }
    const amount = new Decimal(row.rate_amount_snapshot);
    const entry = byStudent.get(row.student_id) ?? { first: row, lines: [], total: new Decimal(0) };
    entry.lines.push(toPendingLine(row, amount));
    entry.total = entry.total.plus(amount);
    byStudent.set(row.student_id, entry);
    pricedSessionIds.push(row.id);
  }

  const payments = await activeSessionPayments(ctx.db, pricedSessionIds);
  const students: BillingStudent[] = [...byStudent.entries()]
    .map(([id, entry]) => {
      const lines: BillingLine[] = entry.lines.map((line) => ({
        ...line,
        payment: sessionPaymentOf(line.amount, payments.get(line.session_id)),
      }));
      return {
        student_id: id,
        student_name: entry.first.student_name,
        grade: [...new Set(lines.map((line) => line.grade))].join(' → '),
        school_name: entry.first.school_name,
        sessions: lines.length,
        total_amount: money(entry.total),
        payment: aggregatePayments(lines.map((line) => line.payment)),
        lines,
      };
    })
    .sort(byStudentName);

  return {
    students,
    warnings: [...unpriced.entries()].map(
      ([name, count]) => `${name}: ${count} sesi dihitung belum memiliki tarif (kelas tidak didukung); tidak ditagihkan.`,
    ),
  };
}

const byStudentName = (a: BillingStudent, b: BillingStudent) =>
  a.student_name.localeCompare(b.student_name, 'id') || a.student_id.localeCompare(b.student_id);

/**
 * Kelompokkan murid bertagihan per keluarga: komponen terhubung dari relasi `parent_students` (orang tua
 * aktif) di antara murid-murid itu (union-find). Ayah & ibu yang terhubung ke anak yang sama menjadi satu
 * keluarga, sehingga tiap murid muncul tepat sekali dan total tidak dobel.
 */
async function groupByFamily(ctx: ServiceContext, students: BillingStudent[]): Promise<BillingFamily[]> {
  const links =
    students.length === 0
      ? []
      : await ctx.db
          .select({
            student_id: parentStudents.student_id,
            parent_id: users.id,
            full_name: users.full_name,
            avatar_seed: users.avatar_seed,
          })
          .from(parentStudents)
          .innerJoin(users, eq(users.id, parentStudents.parent_user_id))
          .where(and(inArray(parentStudents.student_id, students.map((student) => student.student_id)), eq(users.is_active, true)));

  // Union-find atas node `s:<murid>` dan `p:<orang tua>`.
  const root = new Map<string, string>();
  const find = (node: string): string => {
    const parent = root.get(node) ?? node;
    if (parent === node) return node;
    const top = find(parent);
    root.set(node, top);
    return top;
  };
  const union = (a: string, b: string) => {
    const [ra, rb] = [find(a), find(b)];
    if (ra !== rb) root.set(ra, rb);
  };
  for (const link of links) union(`s:${link.student_id}`, `p:${link.parent_id}`);

  const parentNames = new Map(links.map((link) => [link.parent_id, link.full_name]));
  const parentAvatars = new Map(links.map((link) => [link.parent_id, link.avatar_seed]));
  const groups = new Map<string, { students: BillingStudent[]; parentIds: Set<string> }>();
  for (const student of students) {
    const key = find(`s:${student.student_id}`);
    const group = groups.get(key) ?? { students: [], parentIds: new Set<string>() };
    group.students.push(student);
    groups.set(key, group);
  }
  for (const link of links) groups.get(find(`p:${link.parent_id}`))?.parentIds.add(link.parent_id);

  const families: BillingFamily[] = [...groups.values()].map((group) => {
    const parentIds = [...group.parentIds].sort();
    const memberStudents = group.students.sort(byStudentName);
    const paymentSummary = aggregatePayments(memberStudents.flatMap((student) => student.lines.map((line) => line.payment)));
    const familyId = parentIds[0] ?? (memberStudents[0] as BillingStudent).student_id;
    return {
      family_id: familyId,
      family_avatar_seed: parentAvatars.get(familyId) ?? familyId,
      parent_names: parentIds
        .map((id) => parentNames.get(id) ?? '')
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, 'id')),
      sessions: memberStudents.reduce((sum, student) => sum + student.sessions, 0),
      total_amount: money(memberStudents.reduce((sum, student) => sum.plus(student.total_amount), new Decimal(0))),
      payment_status: paymentSummary.status,
      paid_sessions: paymentSummary.paid_sessions,
      paid_amount: paymentSummary.paid_amount,
      paid_on: paymentSummary.paid_on,
      outstanding_amount: paymentSummary.outstanding_amount,
      students: memberStudents,
    };
  });

  // Keluarga berorang tua dulu (urut nama orang tua pertama), lalu murid tanpa orang tua (urut nama murid).
  const label = (family: BillingFamily) => family.parent_names[0] ?? family.students[0]?.student_name ?? '';
  return families.sort(
    (a, b) =>
      Number(a.parent_names.length === 0) - Number(b.parent_names.length === 0) ||
      label(a).localeCompare(label(b), 'id') ||
      a.family_id.localeCompare(b.family_id),
  );
}

/** `GET /admin/billing` — tagihan per keluarga (kartu & invoice per orang tua). */
export async function getBilling(ctx: ServiceContext, query: BillingQuery): Promise<BillingResponse> {
  const { students, warnings } = await billStudents(ctx, query.period, query.student_id);
  const families = await groupByFamily(ctx, students);
  return {
    period: query.period,
    families,
    total_sessions: families.reduce((sum, family) => sum + family.sessions, 0),
    total_amount: money(families.reduce((sum, family) => sum.plus(family.total_amount), new Decimal(0))),
    paid_amount: money(students.reduce((sum, student) => sum.plus(student.payment.paid_amount), new Decimal(0))),
    outstanding_amount: money(students.reduce((sum, student) => sum.plus(student.payment.outstanding_amount), new Decimal(0))),
    warnings,
  };
}

/**
 * Kandidat murid dalam komponen keluarga `familyId` (orang tua aktif atau murid tanpa orang tua),
 * dihitung dari relasi `parent_students` yang kecil tanpa memindai sesi seluruh bimbel.
 */
async function familyStudentIds(ctx: ServiceContext, familyId: string): Promise<string[]> {
  const links = await ctx.db
    .select({ student_id: parentStudents.student_id, parent_id: parentStudents.parent_user_id })
    .from(parentStudents)
    .innerJoin(users, eq(users.id, parentStudents.parent_user_id))
    .where(eq(users.is_active, true));

  const parentIds = new Set(links.map((link) => link.parent_id));
  if (!parentIds.has(familyId) && !links.some((link) => link.student_id === familyId)) {
    // Murid tanpa orang tua aktif (atau id yang tidak ada di relasi): kandidat tunggal.
    return [familyId];
  }

  const root = new Map<string, string>();
  const find = (node: string): string => {
    const parent = root.get(node) ?? node;
    if (parent === node) return node;
    const top = find(parent);
    root.set(node, top);
    return top;
  };
  const union = (a: string, b: string) => {
    const [ra, rb] = [find(a), find(b)];
    if (ra !== rb) root.set(ra, rb);
  };
  for (const link of links) union(`s:${link.student_id}`, `p:${link.parent_id}`);

  const start = parentIds.has(familyId) ? `p:${familyId}` : `s:${familyId}`;
  const componentRoot = find(start);
  const members = new Set<string>();
  for (const link of links) {
    if (find(`s:${link.student_id}`) === componentRoot) members.add(link.student_id);
  }
  if (start.startsWith('s:')) members.add(familyId);
  return [...members];
}

/** Tagihan satu keluarga untuk invoice gabungan; 404 bila keluarga tidak bertagihan pada periode. */
export async function getFamilyBilling(ctx: ServiceContext, familyId: string, period: BillingQuery['period']): Promise<BillingFamily> {
  const memberIds = await familyStudentIds(ctx, familyId);
  const { students } = await billStudents(ctx, period, undefined, memberIds);
  const families = await groupByFamily(ctx, students);
  const family = families.find((item) => item.family_id === familyId);
  if (!family) throw notFound('Tagihan keluarga pada periode ini');
  return family;
}

/**
 * `GET /parent/students/:student_id/billing` — tagihan satu anak yang terhubung, dihitung dengan aturan
 * yang sama persis dengan Penagihan Admin (`billStudents`). Anak tak terhubung → 403. Periode tanpa sesi
 * dihitung → total 0 (bukan 404). `pending_sessions` = sesi yang masih menunggu validasi/persetujuan.
 */
export async function getParentBilling(
  ctx: ServiceContext,
  parentUserId: string,
  studentId: string,
  period: BillingQuery['period'],
): Promise<ParentBillingResponse> {
  await assertParentLinked(ctx, parentUserId, studentId);
  const [billing, [pending]] = await Promise.all([
    billStudents(ctx, period, studentId),
    ctx.db
      .select({ n: count() })
      .from(lessonSessions)
      .where(
        and(
          eq(lessonSessions.student_id, studentId),
          lessonDateInPeriod(period),
          inArray(lessonSessions.status, ['pending', 'revision_requested']),
        ),
      ),
  ]);
  const student = billing.students[0];
  return {
    period,
    student_id: studentId,
    sessions: student?.sessions ?? 0,
    total_amount: student?.total_amount ?? money(0),
    pending_sessions: pending?.n ?? 0,
    payment_status: student?.payment.status ?? 'unpaid',
    paid_sessions: student?.payment.paid_sessions ?? 0,
    paid_amount: student?.payment.paid_amount ?? money(0),
    paid_on: student?.payment.paid_on ?? null,
    outstanding_amount: student?.payment.outstanding_amount ?? money(0),
    lines: (student?.lines ?? []).map(({ grade_source: _source, ...line }) => line),
  };
}

/**
 * `GET /parent/students/:student_id/bills` - semua bulan bertagihan satu anak (terbaru dulu) beserta status
 * pelunasan per sesi, untuk ringkasan dan pantauan status bayar.
 */
export async function getParentBills(ctx: ServiceContext, parentUserId: string, studentId: string): Promise<ParentBillsResponse> {
  await assertParentLinked(ctx, parentUserId, studentId);
  const periodOf = sql<string>`to_char(${lessonSessions.lesson_date}, 'YYYY-MM')`;
  const [sessionRows, pending] = await Promise.all([
    ctx.db
      .select({ id: lessonSessions.id, period: periodOf, amount: lessonSessions.rate_amount_snapshot })
      .from(lessonSessions)
      .where(
        and(
          eq(lessonSessions.student_id, studentId),
          eq(lessonSessions.status, 'approved'),
          isNotNull(lessonSessions.rate_amount_snapshot),
        ),
      )
      .orderBy(desc(periodOf), desc(lessonSessions.lesson_date)),
    ctx.db
      .select({ period: periodOf, n: count() })
      .from(lessonSessions)
      .where(and(eq(lessonSessions.student_id, studentId), inArray(lessonSessions.status, ['pending', 'revision_requested'])))
      .groupBy(periodOf),
  ]);
  const pendingOf = new Map(pending.map((row) => [row.period, row.n]));
  const payments = await activeSessionPayments(
    ctx.db,
    sessionRows.map((row) => row.id),
  );

  const byPeriod = new Map<string, { total: Decimal; items: ReturnType<typeof sessionPaymentOf>[] }>();
  for (const row of sessionRows) {
    const amountStr = money(row.amount ?? '0');
    const entry = byPeriod.get(row.period) ?? { total: new Decimal(0), items: [] };
    entry.total = entry.total.plus(amountStr);
    entry.items.push(sessionPaymentOf(amountStr, payments.get(row.id)));
    byPeriod.set(row.period, entry);
  }

  return {
    student_id: studentId,
    bills: [...byPeriod.entries()].map(([period, entry]) => {
      const summary = aggregatePayments(entry.items);
      return {
        period,
        sessions: entry.items.length,
        total_amount: money(entry.total),
        pending_sessions: pendingOf.get(period) ?? 0,
        payment_status: summary.status,
        paid_sessions: summary.paid_sessions,
        paid_amount: summary.paid_amount,
        paid_on: summary.paid_on,
        outstanding_amount: summary.outstanding_amount,
      };
    }),
  };
}
