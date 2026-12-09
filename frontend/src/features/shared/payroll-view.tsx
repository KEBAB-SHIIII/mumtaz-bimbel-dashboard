import { PaginatedReportList } from './paginated-report-list';
import { HandCoins, Landmark, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { SessionDisclosure } from './session-disclosure';
import { SubjectBadge } from './subject-icon';
import type { PayrollPreviewResponse, PayrollTutorSummary } from '@mumtaz/contracts';
import { Avatar } from '../../components/ui/data-display/avatar';
import { ValidityBadge } from '../../components/ui/data-display/status-badge';
import { EmptyState, InlineAlert } from '../../components/ui/feedback/states';
import { CountUp } from '../../components/ui/motion/count-up';
import { Card } from '../../components/ui/surfaces/layout-primitives';
import { cn } from '../../lib/cn';
import { formatDuration, formatLessonDate, formatPeriod, formatRupiah } from '../../lib/format';

/** Kolom nominal sesi: angka bila dihitung, selain itu alasan eksplisit (tidak ada angka palsu). */
function AmountCell({ amount, counted }: { amount: string | null; counted: boolean }) {
  if (amount) return <span className="tabular-nums">{formatRupiah(amount)}</span>;
  return <span className="text-meta text-muted">{counted ? 'Tarif belum terkunci' : 'Tidak dihitung'}</span>;
}

export interface PayrollSessionRow {
  session_id: string;
  lesson_date: string;
  student_name: string;
  student_grade: string;
  hourly_rate?: string | null | undefined;
  grade_source?: string | undefined;
  subject_name: string;
  duration_minutes: number;
  validity: PayrollTutorSummary['sessions'][number]['validity'];
  counted: boolean;
  amount: string | null;
}

/** Rincian sesi untuk crosscheck dengan tutor. `amountLabel`: tarif kotor (Admin) atau honor bersih (Tutor). */
export function PayrollSessionLines({ caption, rows, amountLabel }: { caption: string; rows: PayrollSessionRow[]; amountLabel: string }) {
  return (
    // Di layar sempit tabel digeser; wadah dapat difokus agar bisa digulir dengan keyboard.
    <div tabIndex={0} role="region" aria-label={caption} className="overflow-x-auto focus-visible:-outline-offset-2">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border/75 bg-surface-muted/70 text-start text-meta text-muted [&>th]:px-4 [&>th]:py-2.5 [&>th]:font-medium [&>th]:whitespace-nowrap">
            <th scope="col" className="text-start">Tanggal les</th>
            <th scope="col" className="text-start">Siswa</th>
            <th scope="col" className="text-start">Mata pelajaran</th>
            <th scope="col" className="text-start">Durasi</th>
            <th scope="col" className="text-start">Validitas</th>
            <th scope="col" className="text-end">{amountLabel}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((line) => (
            <tr key={line.session_id} className={cn('border-b border-border/75 last:border-0 [&>td]:px-4 [&>td]:py-3', line.counted ? 'text-text' : 'text-muted')}>
              <td className="whitespace-nowrap">{formatLessonDate(line.lesson_date)}</td>
              <td>
                {line.student_name} <span className="whitespace-nowrap text-muted">({line.student_grade})</span>
              </td>
              <td>
                <div className="flex items-center gap-2">
                  <SubjectBadge name={line.subject_name} size="sm" />
                  <span className="min-w-0 break-words">{line.subject_name}</span>
                </div>
              </td>
              <td className="whitespace-nowrap">{formatDuration(line.duration_minutes)}</td>
              <td><ValidityBadge validity={line.validity} variant="caption" /></td>
              <td className="text-end whitespace-nowrap"><AmountCell amount={line.amount} counted={line.counted} />{line.hourly_rate && <p className="text-meta text-muted">{formatRupiah(line.hourly_rate)}/jam</p>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Nominal Rupiah (string desimal dari backend) untuk CountUp; tampilan tetap `formatRupiah`. */
export function rupiahCount(amount: string) {
  return { value: Number(amount), format: (value: number) => formatRupiah(String(value)) };
}

/** Daftar ringkasan angka honor per tutor pada tampilan Admin. */
function Breakdown({ items }: { items: { label: string; value: ReactNode; strong?: boolean }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-3.5 sm:grid-cols-4 sm:px-5">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-meta text-muted">{item.label}</dt>
          <dd className={cn('mt-0.5 tabular-nums', item.strong ? 'font-semibold text-text' : 'text-text')}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Kartu ringkasan honor satu tutor beserta disclosure rincian sesi pada tampilan Admin. */
function TutorPayrollCard({ tutor }: { tutor: PayrollTutorSummary }) {
  const headingId = `payroll-tutor-${tutor.tutor_id}`;

  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
      <div className="flex flex-col gap-3 border-b border-border/75 bg-surface-muted/55 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar seed={tutor.tutor_id} name={tutor.tutor_name} size={40} decorative />
          <div className="min-w-0">
            <h2 id={headingId} className="break-words text-card-title text-text">{tutor.tutor_name}</h2>
            <p className="text-meta text-muted">{tutor.counted_sessions} sesi dihitung</p>
          </div>
        </div>
        <div className="border-t border-border/60 pt-2.5 sm:border-t-0 sm:pt-0 sm:text-end">
          <div className="flex items-baseline justify-between gap-3 sm:block">
            <span className="block text-meta text-muted">Total pendapatan bersih tutor</span>
            <span className="block text-base font-semibold tabular-nums text-text">{formatRupiah(tutor.net_amount)}</span>
          </div>
        </div>
      </div>

      <Breakdown
        items={[
          { label: 'Jumlah sesi valid', value: `${tutor.counted_sessions} sesi` },
          { label: 'Subtotal (kotor)', value: formatRupiah(tutor.gross_amount) },
          { label: 'Potongan admin', value: `− ${formatRupiah(tutor.admin_fee_amount)}` },
          { label: 'Total (pendapatan bersih)', value: formatRupiah(tutor.net_amount), strong: true },
        ]}
      />
      <SessionDisclosure count={tutor.sessions.length} defaultOpen={false}>
        <PayrollSessionLines
          caption={`Rincian sesi ${tutor.tutor_name}`}
          amountLabel="Tarif (kotor)"
          rows={tutor.sessions.map((line) => ({ ...line, amount: line.gross_amount }))}
        />
      </SessionDisclosure>
    </section>
  );
}

/** Menampilkan peringatan inline bila ada sesi yang tarifnya belum tersedia di Master Data. */
export function PayrollWarnings({ warnings }: { warnings: string[] }) {
  return warnings.map((warning) => (
    <InlineAlert key={warning} tone="warning" title="Tarif belum tersedia">
      {warning}
    </InlineAlert>
  ));
}

/**
 * Honor Tutor (Admin; revisi PM): crosscheck absensi dengan tutor. Semua nominal dari backend;
 * frontend tidak menghitung ulang. Tidak ada status "sudah dibayar".
 */
export function AdminPayrollView({ payroll, tutorId = '' }: { payroll: PayrollPreviewResponse; tutorId?: string }) {
  const tutors = tutorId ? payroll.tutors.filter((tutor) => tutor.tutor_id === tutorId) : payroll.tutors;
  return (
    <>
      <PayrollWarnings warnings={payroll.warnings} />
      <div className="@container">
        <dl className="grid grid-cols-1 gap-2.5 @xl:grid-cols-3 sm:gap-3.5">
          <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-4 shadow-xs sm:p-5">
            <dt className="flex items-center gap-2 text-xs font-medium text-muted sm:text-sm">
              <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-lg bg-info-subtle text-info">
                <Wallet aria-hidden="true" strokeWidth={1.85} className="size-4" />
              </span>
              <span>Total pendapatan kotor</span>
            </dt>
            <dd className="mt-2 sm:mt-3">
              <span className="block text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] text-text tabular-nums sm:text-[1.65rem]">
                <CountUp {...rupiahCount(payroll.totals.gross_amount)} />
              </span>
              <span className="mt-1 block text-meta text-muted">Total tarif les sesi valid</span>
            </dd>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-primary/20 bg-primary-subtle/25 p-4 shadow-xs sm:p-5">
            <dt className="flex items-center gap-2 text-xs font-medium text-text/80 sm:text-sm">
              <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary-subtle text-primary">
                <Landmark aria-hidden="true" strokeWidth={1.85} className="size-4" />
              </span>
              <span>Total pendapatan bersih</span>
            </dt>
            <dd className="mt-2 sm:mt-3">
              <span className="block text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] text-text tabular-nums sm:text-[1.65rem]">
                <CountUp {...rupiahCount(payroll.totals.admin_fee_amount)} />
              </span>
              <span className="mt-1 block text-meta text-muted">Potongan admin untuk bimbel</span>
            </dd>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-warning/25 bg-warning-subtle/35 p-4 shadow-xs sm:p-5">
            <dt className="flex items-center gap-2 text-xs font-medium text-text/80 sm:text-sm">
              <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-lg bg-warning-subtle text-warning">
                <HandCoins aria-hidden="true" strokeWidth={1.85} className="size-4" />
              </span>
              <span>Total gaji yang harus dibayarkan</span>
            </dt>
            <dd className="mt-2 sm:mt-3">
              <span className="block text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] text-text tabular-nums sm:text-[1.65rem]">
                <CountUp {...rupiahCount(payroll.totals.net_amount)} />
              </span>
              <span className="mt-1 block text-meta text-muted">Pendapatan bersih seluruh tutor</span>
            </dd>
          </div>
        </dl>
      </div>
      {tutors.length === 0 ? (
        <Card className="rounded-xl shadow-xs">
          <EmptyState title="Belum ada sesi" description={`Tidak ada sesi pada ${formatPeriod(payroll.period)}.`} />
        </Card>
      ) : (
        <PaginatedReportList items={tutors} renderItem={(tutor) => <TutorPayrollCard key={tutor.tutor_id} tutor={tutor} />} />
      )}
    </>
  );
}
