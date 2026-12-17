import { PaginatedReportList } from './paginated-report-list';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Calendar, CircleCheck, Clock, Download, HandCoins, Landmark, Undo2, UserRound, Wallet } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { SessionDisclosure } from './session-disclosure';
import { SubjectBadge } from './subject-icon';
import { todayInBusinessTimeZone, type PayrollPreviewResponse, type PayrollTutorSummary } from '@mumtaz/contracts';
import { Avatar } from '../../components/ui/data-display/avatar';
import { Button } from '../../components/ui/actions/button';
import { ValidityBadge } from '../../components/ui/data-display/status-badge';
import { EmptyState, InlineAlert, NoResultsState } from '../../components/ui/feedback/states';
import { useNotification } from '../../components/ui/feedback/notification-provider';
import { FormField, Input } from '../../components/ui/forms/field';
import { CountUp } from '../../components/ui/motion/count-up';
import { SegmentedControl } from '../../components/ui/navigation/segmented-tabs';
import { ConfirmDialog, Modal } from '../../components/ui/overlay/dialog';
import { Card } from '../../components/ui/surfaces/layout-primitives';
import { toApiError } from '../../lib/api-error';
import { cn } from '../../lib/cn';
import { saveBlob } from '../../lib/download';
import { formatDuration, formatLessonDate, formatPeriod, formatRupiah } from '../../lib/format';
import { currentPeriod } from '../../lib/period';
import { cancelTutorPayrollPayment, downloadPayrollSlip, markTutorPayrollPaid } from '../admin/api';
import { BILLING_CANCEL_BUTTON_CLASS } from './billing-lines';
import { PayrollPaymentBadge, payrollPaymentLabel } from './payment-badge';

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

/**
 * Kartu rincian sesi khusus tampilan mobile (`< 768px`) pada Honor Saya (Tutor) dan Honor Tutor (Admin).
 * Memakai struktur 3 bagian yang sama dengan kartu Rincian sesi Orang Tua agar konsisten dan terbaca tanpa geser samping.
 */
function PayrollMobileCard({
  line,
  number,
  amountLabel,
}: {
  line: PayrollSessionRow;
  number: number;
  amountLabel: string;
}) {
  return (
    <article
      className={cn(
        'overflow-hidden rounded-xl border bg-surface shadow-xs',
        line.counted ? 'border-border/90' : 'border-border/75 bg-surface/85',
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-surface-muted/45 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-primary-subtle px-1.5 py-0.5 text-meta font-semibold text-primary tabular-nums">
            #{number}
          </span>
          <h3 className="flex min-w-0 items-center gap-1.5 text-sm font-semibold leading-snug text-balance break-words text-text">
            <Calendar aria-hidden="true" className="size-3.5 shrink-0 text-primary/80" />
            <time dateTime={line.lesson_date}>{formatLessonDate(line.lesson_date)}</time>
          </h3>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-meta font-medium text-text tabular-nums ring-1 ring-inset ring-border/75">
          <Clock aria-hidden="true" className="size-3 shrink-0 text-muted" />
          {formatDuration(line.duration_minutes)}
        </span>
      </header>

      <div className="flex flex-col gap-2.5 px-3.5 py-3">
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-surface-muted/50 px-3 py-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-meta font-medium text-muted">
              <UserRound aria-hidden="true" className="size-3.5 shrink-0 text-primary/80" />
              Siswa
            </p>
            <p className="mt-0.5 text-sm font-medium leading-snug break-words text-text">{line.student_name}</p>
          </div>
          <span className="inline-flex shrink-0 items-center rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-medium text-muted ring-1 ring-inset ring-border/70">
            {line.student_grade}
          </span>
        </div>

        <div className="rounded-lg border border-primary/15 bg-primary-subtle/30 px-3 py-2.5">
          <div className="flex items-stretch gap-2.5">
            <span aria-hidden="true" className="my-0.5 w-0.5 shrink-0 rounded-full bg-primary/55" />
            <div className="min-w-0 flex-1">
              <p className="text-meta font-semibold text-primary">Mata pelajaran</p>
              <div className="mt-1 flex items-center gap-2">
                <SubjectBadge name={line.subject_name} size="sm" />
                <p className="min-w-0 text-sm font-medium leading-snug text-pretty break-words text-text">
                  {line.subject_name}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <footer className="border-t border-border/75 bg-surface-muted/30 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div>
              <p className="text-meta font-medium text-muted">{amountLabel}</p>
              {line.hourly_rate && (
                <p className="text-meta text-muted/90 tabular-nums">{formatRupiah(line.hourly_rate)}/jam</p>
              )}
            </div>
            <ValidityBadge validity={line.validity} variant="caption" />
          </div>
          <p className={cn('text-[15px] font-semibold tracking-tight tabular-nums', line.amount ? 'text-text' : 'text-muted')}>
            <AmountCell amount={line.amount} counted={line.counted} />
          </p>
        </div>
      </footer>
    </article>
  );
}

/** Rincian sesi untuk crosscheck dengan tutor. Mobile menampilkan daftar kartu; desktop menampilkan tabel. */
export function PayrollSessionLines({ caption, rows, amountLabel }: { caption: string; rows: PayrollSessionRow[]; amountLabel: string }) {
  return (
    <>
      <ul aria-label={caption} className="flex flex-col gap-3 bg-surface-muted/50 p-3 md:hidden">
        {rows.map((line, index) => (
          <li key={line.session_id}>
            <PayrollMobileCard line={line} number={index + 1} amountLabel={amountLabel} />
          </li>
        ))}
      </ul>

      <div tabIndex={0} role="region" aria-label={caption} className="hidden overflow-x-auto focus-visible:-outline-offset-2 md:block">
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
    </>
  );
}

/** Nominal Rupiah (string desimal dari backend) untuk CountUp; tampilan tetap `formatRupiah`. */
export function rupiahCount(amount: string) {
  return { value: Number(amount), format: (value: number) => formatRupiah(String(value)) };
}

type BreakdownTone = 'default' | 'muted' | 'highlight';

/** Ringkasan metrik 4 kolom Honor Tutor dengan garis pemisah bersih di dalam kartu. */
function Breakdown({ items }: { items: { label: string; value: ReactNode; tone?: BreakdownTone }[] }) {
  return (
    <dl className="grid grid-cols-2 bg-surface @xl:grid-cols-4">
      {items.map((item, index) => (
        <div
          key={item.label}
          className={cn(
            'min-w-0 border-border/70 px-4 py-3 sm:px-5 sm:py-3.5',
            index < 2 && 'border-b @xl:border-b-0',
            index % 2 === 0 && 'border-e',
            index === 1 && '@xl:border-e',
            item.tone === 'highlight' && 'bg-primary-subtle/25',
          )}
        >
          <dt className={cn('text-xs font-medium', item.tone === 'highlight' ? 'text-text/80' : 'text-muted')}>
            {item.label}
          </dt>
          <dd
            className={cn(
              'mt-1 text-sm font-semibold tabular-nums sm:text-base',
              item.tone === 'highlight' ? 'text-primary' : item.tone === 'muted' ? 'text-muted' : 'text-text',
            )}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

type PayrollStatusFilter = 'all' | 'unpaid' | 'paid';
const PAYROLL_STATUS_OPTIONS = [
  { value: 'all', label: 'Semua', tone: 'info' },
  { value: 'unpaid', label: 'Belum dibayarkan', tone: 'warning' },
  { value: 'paid', label: 'Sudah dibayarkan', tone: 'success' },
] as const;

/** Dialog pencatatan pembayaran gaji bulanan satu tutor dengan pengaman nominal terbaru (`expected_net_amount`). */
function MarkPayrollPaidDialog({
  tutor,
  period,
  open,
  onClose,
}: {
  tutor: PayrollTutorSummary;
  period: string;
  open: boolean;
  onClose: () => void;
}) {
  const today = todayInBusinessTimeZone();
  const [paidOn, setPaidOn] = useState(today);
  const queryClient = useQueryClient();
  const notify = useNotification();
  const isMismatch = tutor.payment_status === 'mismatch';
  const actionTitle = isMismatch ? 'Perbarui pembayaran' : 'Tandai dibayarkan';

  const mutation = useMutation({
    mutationFn: () =>
      markTutorPayrollPaid(tutor.tutor_id, {
        period,
        paid_on: paidOn,
        expected_net_amount: tutor.net_amount,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'payroll'] });
      notify({
        status: 'success',
        title: isMismatch ? 'Pembayaran gaji diperbarui' : 'Gaji tutor ditandai dibayarkan',
        description: `${tutor.tutor_name} · ${formatPeriod(period)}`,
      });
      onClose();
    },
    onError: async (error) => {
      if (toApiError(error).status === 409) await queryClient.invalidateQueries({ queryKey: ['admin', 'payroll'] });
    },
  });

  return (
    <Modal
      open={open}
      onClose={mutation.isPending ? () => undefined : onClose}
      title={isMismatch ? 'Perbarui pembayaran gaji' : 'Tandai gaji sudah dibayarkan'}
      description={`${tutor.tutor_name} · ${formatPeriod(period)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>Batal</Button>
          <Button
            variant="primary"
            onClick={() => mutation.mutate()}
            loading={mutation.isPending}
            disabled={!paidOn || paidOn > today || tutor.counted_sessions === 0}
          >
            {actionTitle}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <dl className="rounded-lg border border-border bg-surface-muted/50 px-3.5 py-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">Total pendapatan bersih tutor · {tutor.counted_sessions} sesi valid</dt>
            <dd className="font-semibold text-text tabular-nums">{formatRupiah(tutor.net_amount)}</dd>
          </div>
          {isMismatch && (
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <dt className="text-muted">Status sekarang</dt>
              <dd className="text-end font-medium text-danger">
                {payrollPaymentLabel(tutor.payment_status, tutor.paid_on, tutor.outstanding_amount)}
              </dd>
            </div>
          )}
        </dl>
        {period === currentPeriod() && (
          <InlineAlert tone="warning" title="Bulan ini belum selesai">
            Jika ada sesi baru yang disetujui setelah pembayaran dicatat, status akan ditandai sebagai selisih agar dapat diperbarui.
          </InlineAlert>
        )}
        <FormField id={`payroll-paid-on-${tutor.tutor_id}`} label="Tanggal bayar" required>
          <Input
            id={`payroll-paid-on-${tutor.tutor_id}`}
            type="date"
            max={today}
            value={paidOn}
            onChange={(event) => setPaidOn(event.target.value)}
            required
          />
        </FormField>
        {mutation.isError && (
          <InlineAlert tone="danger" title="Gagal menyimpan pembayaran">
            {toApiError(mutation.error).message}
          </InlineAlert>
        )}
      </div>
    </Modal>
  );
}

/** Kartu ringkasan honor satu tutor beserta status pembayaran, slip PDF, dan disclosure rincian sesi. */
function TutorPayrollCard({ tutor, period }: { tutor: PayrollTutorSummary; period: string }) {
  const [markOpen, setMarkOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const queryClient = useQueryClient();
  const notify = useNotification();
  const headingId = `payroll-tutor-${tutor.tutor_id}`;
  const isPaid = tutor.payment_status === 'paid';
  const isMismatch = tutor.payment_status === 'mismatch';
  const canPay = !isPaid && tutor.counted_sessions > 0;

  const download = useMutation({
    mutationFn: () => downloadPayrollSlip(tutor.tutor_id, period),
    onSuccess: ({ blob, fileName }) => saveBlob(blob, fileName),
  });

  const cancel = useMutation({
    mutationFn: () => cancelTutorPayrollPayment(tutor.tutor_id, period),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'payroll'] });
      notify({
        status: 'success',
        title: 'Status dibayarkan dibatalkan',
        description: `${tutor.tutor_name} · ${formatPeriod(period)}`,
      });
      setCancelOpen(false);
    },
  });

  return (
    <section aria-labelledby={headingId} className="@container overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
      <div className="flex flex-col gap-3 border-b border-border/75 bg-surface-muted/45 px-4 py-3.5 @2xl:flex-row @2xl:items-center @2xl:justify-between sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar seed={tutor.tutor_id} name={tutor.tutor_name} size={40} decorative />
          <div className="min-w-0">
            <h2 id={headingId} className="break-words text-card-title leading-tight text-text">{tutor.tutor_name}</h2>
            <p className="mt-0.5 text-meta text-muted">{tutor.counted_sessions} sesi dihitung</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-border/60 pt-3 @2xl:flex-nowrap @2xl:justify-end @2xl:border-t-0 @2xl:pt-0">
          <div className="min-w-0 text-start @2xl:text-end">
            <div className="flex flex-wrap items-center gap-2 @2xl:justify-end">
              <span className="order-1 text-base font-semibold leading-tight tabular-nums text-text @2xl:order-2">
                {formatRupiah(tutor.net_amount)}
              </span>
              <span className="order-2 inline-flex @2xl:order-1">
                <PayrollPaymentBadge
                  status={tutor.payment_status}
                  paidOn={tutor.paid_on}
                  outstanding={tutor.outstanding_amount}
                  variant="caption"
                />
              </span>
            </div>
            <p className="mt-0.5 text-meta text-muted tabular-nums">
              Total pendapatan bersih tutor{isMismatch ? ` · Dibayarkan ${formatRupiah(tutor.paid_amount)}` : ''}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 @2xl:border-s @2xl:border-border/75 @2xl:ps-4">
            {canPay && (
              <Button
                variant="primary"
                size="sm"
                className="shrink-0"
                icon={<CircleCheck aria-hidden className="size-4" />}
                aria-label={`${isMismatch ? 'Perbarui pembayaran' : 'Tandai dibayarkan'} ${tutor.tutor_name}`}
                onClick={() => setMarkOpen(true)}
              >
                {isMismatch ? 'Perbarui pembayaran' : 'Tandai dibayarkan'}
              </Button>
            )}
            {(isPaid || isMismatch) && (
              <Button
                variant="secondary"
                size="sm"
                className={cn('shrink-0', BILLING_CANCEL_BUTTON_CLASS)}
                icon={<Undo2 aria-hidden className="size-4" />}
                aria-label={`Batalkan pembayaran ${tutor.tutor_name}`}
                onClick={() => setCancelOpen(true)}
              >
                Batalkan
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              className="shrink-0"
              icon={<Download aria-hidden className="size-4" />}
              loading={download.isPending}
              aria-label={`Unduh slip gaji PDF ${tutor.tutor_name}`}
              onClick={() => download.mutate()}
            >
              PDF
            </Button>
          </div>
        </div>
      </div>

      {(download.isError || cancel.isError) && (
        <div className="border-b border-border/75 px-4 py-3 sm:px-5">
          <InlineAlert tone="danger" title={download.isError ? 'Gagal mengunduh slip gaji' : 'Gagal membatalkan status pembayaran'}>
            {toApiError(download.error ?? cancel.error).message}
          </InlineAlert>
        </div>
      )}

      {markOpen && (
        <MarkPayrollPaidDialog tutor={tutor} period={period} open={markOpen} onClose={() => setMarkOpen(false)} />
      )}
      <ConfirmDialog
        open={cancelOpen}
        onClose={() => !cancel.isPending && setCancelOpen(false)}
        onConfirm={() => cancel.mutate()}
        title="Batalkan status dibayarkan?"
        description={`Status pembayaran gaji ${tutor.tutor_name} untuk ${formatPeriod(period)} akan dikembalikan ke Belum dibayarkan. Riwayat pencatatan sebelumnya tetap tersimpan.`}
        confirmLabel="Batalkan pembayaran"
        tone="danger"
        loading={cancel.isPending}
      />

      <Breakdown
        items={[
          { label: 'Jumlah sesi valid', value: `${tutor.counted_sessions} sesi`, tone: 'default' },
          { label: 'Subtotal (kotor)', value: formatRupiah(tutor.gross_amount), tone: 'default' },
          { label: 'Potongan admin', value: `− ${formatRupiah(tutor.admin_fee_amount)}`, tone: 'muted' },
          { label: 'Total (pendapatan bersih)', value: formatRupiah(tutor.net_amount), tone: 'highlight' },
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
 * Honor Tutor (Admin): crosscheck absensi dengan tutor serta pencatatan pembayaran gaji bulanan.
 * Semua nominal dan status berasal dari backend; frontend tidak menghitung ulang.
 */
export function AdminPayrollView({
  payroll,
  tutorId = '',
  status = '',
  onStatusChange,
  onResetFilters,
  isFetching = false,
}: {
  payroll: PayrollPreviewResponse;
  tutorId?: string;
  status?: string;
  onStatusChange?: (next: string) => void;
  onResetFilters?: () => void;
  isFetching?: boolean;
}) {
  const statusFilter: PayrollStatusFilter = status === 'paid' || status === 'unpaid' ? status : 'all';
  const tutors = payroll.tutors.filter((tutor) => {
    if (tutorId && tutor.tutor_id !== tutorId) return false;
    if (statusFilter === 'paid') return tutor.payment_status === 'paid';
    if (statusFilter === 'unpaid') return tutor.payment_status !== 'paid';
    return true;
  });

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
              <span className="mt-1 block text-meta text-muted tabular-nums">
                Dibayarkan {formatRupiah(payroll.paid_amount)} ·{' '}
                {payroll.outstanding_amount.startsWith('-')
                  ? `Lebih bayar ${formatRupiah(payroll.outstanding_amount.slice(1))}`
                  : `Sisa ${formatRupiah(payroll.outstanding_amount)}`}
              </span>
            </dd>
          </div>
        </dl>
      </div>
      {(payroll.tutors.length > 0 || statusFilter !== 'all') && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedControl
            label="Status pembayaran"
            options={PAYROLL_STATUS_OPTIONS}
            value={statusFilter}
            onChange={(next) => onStatusChange?.(next)}
          />
        </div>
      )}
      {tutors.length === 0 ? (
        <Card className="rounded-xl shadow-xs">
          {tutorId || statusFilter !== 'all' ? (
            <NoResultsState onReset={onResetFilters ?? (() => undefined)} />
          ) : (
            <EmptyState title="Belum ada sesi" description={`Tidak ada sesi pada ${formatPeriod(payroll.period)}.`} />
          )}
        </Card>
      ) : (
        <div className={cn('flex flex-col gap-3 transition-opacity duration-200 sm:gap-4 motion-reduce:transition-none', isFetching && 'opacity-60')} aria-busy={isFetching || undefined}>
          <PaginatedReportList items={tutors} renderItem={(tutor) => <TutorPayrollCard key={tutor.tutor_id} tutor={tutor} period={payroll.period} />} />
        </div>
      )}
    </>
  );
}
