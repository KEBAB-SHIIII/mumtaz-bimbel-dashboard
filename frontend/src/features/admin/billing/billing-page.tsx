import { PaginatedReportList } from '../../shared/paginated-report-list';
import { SessionDisclosure } from '../../shared/session-disclosure';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { CalendarCheck, CircleCheck, Download, ReceiptText, Undo2, UsersRound } from 'lucide-react';
import { todayInBusinessTimeZone, type BillingFamily, type BillingLine, type BillingStudent, type InvoiceScope } from '@mumtaz/contracts';
import { Avatar } from '../../../components/ui/data-display/avatar';
import { Button } from '../../../components/ui/actions/button';
import { DataTable } from '../../../components/ui/data-display/data-table';
import { EmptyState, InlineAlert, NoResultsState } from '../../../components/ui/feedback/states';
import { FormField, Input, SearchSelect } from '../../../components/ui/forms/field';
import { SegmentedControl } from '../../../components/ui/navigation/segmented-tabs';
import { ConfirmDialog, Modal } from '../../../components/ui/overlay/dialog';
import { useNotification } from '../../../components/ui/feedback/notification-provider';
import { Card, PageHeader } from '../../../components/ui/surfaces/layout-primitives';
import { PeriodSelector } from '../../../components/ui/forms/period-selector';
import { QueryView } from '../../../components/ui/feedback/query-view';
import { Skeleton, SkeletonDataTable, SkeletonRegion } from '../../../components/ui/feedback/skeleton';
import { CountUp } from '../../../components/ui/motion/count-up';
import { toApiError } from '../../../lib/api-error';
import { MOBILE_QUERY, useMediaQuery } from '../../../hooks/use-media-query';
import { cn } from '../../../lib/cn';
import { formatLessonDate, formatPeriod, formatRupiah } from '../../../lib/format';
import { usePeriodParam } from '../../../hooks/use-period-param';
import { queryKeys } from '../../../lib/query-keys';
import { useSearchState } from '../../../hooks/use-search-state';
import { cancelFamilyPayment, downloadInvoice, fetchBilling, markFamilyPaid } from '../api';
import { saveBlob } from '../../../lib/download';
import { currentPeriod } from '../../../lib/period';
import { PaymentBadge, paymentLabel, sessionPaymentLabel } from '../../shared/payment-badge';
import {
  BILLING_CANCEL_BUTTON_CLASS,
  BILLING_LINE_HEADERS,
  BillingMobileCard,
  BillingMobileSummary,
  billingLineColumns,
} from '../../shared/billing-lines';

type StatusFilter = 'all' | 'unpaid' | 'paid';
const STATUS_OPTIONS = [
  { value: 'all', label: 'Semua', tone: 'info' },
  { value: 'unpaid', label: 'Belum lunas', tone: 'warning' },
  { value: 'paid', label: 'Lunas', tone: 'success' },
] as const;

const isPayableForPayment = (line: BillingLine) => line.payment.status !== 'paid';
const isPayableForPdf = (line: BillingLine) =>
  line.payment.status === 'unpaid' || (line.payment.status === 'mismatch' && Number(line.payment.outstanding_amount) > 0);

/** Menjumlahkan nominal desimal via integer sen untuk menghindari drift floating-point pada `expected_amount`. */
function sumMoney(amounts: readonly string[]): string {
  const cents = amounts.reduce((sum, item) => sum + Math.round(Number(item) * 100), 0);
  const fixed = (cents / 100).toFixed(2);
  return fixed.endsWith('.00') ? fixed.slice(0, -3) : fixed.replace(/0$/, '');
}

function BillingMetricsSkeleton() {
  return (
    <SkeletonRegion label="Memuat ringkasan penagihan…" className="@container">
      <div className="grid grid-cols-2 gap-2.5 @xl:grid-cols-3 sm:gap-3.5">
        <div className="col-span-2 rounded-xl border border-border bg-surface p-4 shadow-xs @xl:col-span-1 sm:p-5">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="mt-2.5 h-7 w-40 sm:h-8" />
        </div>
        {[0, 1].map((i) => (
          <div key={i} className="rounded-xl border border-border bg-surface p-3.5 shadow-xs sm:p-5">
            <Skeleton className="h-3.5 w-24 sm:w-28" />
            <Skeleton className="mt-2.5 h-7 w-14 sm:h-8" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** Nama pihak yang ditagih: orang tua ("Sari & Budi"), atau nama murid bila belum terhubung ke orang tua. */
function billedName(family: BillingFamily) {
  return family.parent_names.length > 0 ? family.parent_names.join(' & ') : (family.students[0]?.student_name ?? '');
}

/** Rincian satu anak di dalam kartu keluarga: sub-header (nama · kelas · sekolah, subtotal) + tabel sesi. */
function StudentLines({
  student,
  period,
  showPayment,
  onMarkLine,
  onCancelLine,
}: {
  student: BillingStudent;
  period: string;
  showPayment: boolean;
  onMarkLine: (line: BillingLine) => void;
  onCancelLine: (line: BillingLine) => void;
}) {
  const columns = useMemo(
    () =>
      billingLineColumns<BillingLine>({
        actions: {
          onMark: onMarkLine,
          onCancel: onCancelLine,
        },
      }),
    [onMarkLine, onCancelLine],
  );

  return (
    <section aria-label={`Tagihan ${student.student_name}`} className="border-t border-border/75 first:border-t-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border/60 bg-surface-muted/25 px-3.5 py-2 sm:px-5 sm:py-2.5">
        <div className="min-w-0">
          <h3 className="break-words text-sm font-semibold text-text">{student.student_name}</h3>
          <p className="text-meta text-pretty text-muted">{student.grade} · {student.school_name}</p>
        </div>
        <p className="flex flex-wrap items-center gap-2 text-meta text-muted tabular-nums">
          {showPayment && (
            <PaymentBadge
              status={student.payment.status}
              paidOn={student.payment.paid_on}
              outstanding={student.payment.outstanding_amount}
              paidSessions={student.payment.paid_sessions}
              totalSessions={student.sessions}
              variant="caption"
            />
          )}
          <span>Subtotal · {student.sessions} sesi · <span className="font-semibold text-text">{formatRupiah(student.total_amount)}</span></span>
        </p>
      </div>
      <DataTable
        caption={`Rincian tagihan ${student.student_name} ${formatPeriod(period)}`}
        columns={columns}
        data={student.lines}
        getRowId={(row) => row.session_id}
        footer={[
          '',
          'Subtotal',
          '',
          '',
          '',
          `${student.sessions} sesi`,
          <span key="total" className="block text-right tabular-nums">{formatRupiah(student.total_amount)}</span>,
          '',
          '',
        ]}
        mobileContainerClassName="bg-surface-muted/50 p-3"
        renderMobileCard={(line) => (
          <BillingMobileCard
            line={line}
            actions={{
              onMark: () => onMarkLine(line),
              onCancel: () => onCancelLine(line),
            }}
          />
        )}
        renderMobileFooter={() => <BillingMobileSummary sessions={student.sessions} totalAmount={student.total_amount} label="Subtotal" />}
      />
    </section>
  );
}

/** Dialog tandai lunas untuk satu sesi atau sisa tagihan keluarga + tanggal bayar (maks hari ini, WIB). */
function MarkPaidDialog({
  family,
  period,
  lines,
  open,
  onClose,
}: {
  family: BillingFamily;
  period: string;
  lines: BillingLine[];
  open: boolean;
  onClose: () => void;
}) {
  const today = todayInBusinessTimeZone();
  const [paidOn, setPaidOn] = useState(today);
  const queryClient = useQueryClient();
  const notify = useNotification();
  const name = billedName(family);
  const sessionIds = lines.map((line) => line.session_id);
  const expectedAmount = sumMoney(lines.map((line) => line.amount));
  const hasMismatch = lines.some((line) => line.payment.status === 'mismatch');
  const allMismatch = lines.length > 0 && lines.every((line) => line.payment.status === 'mismatch');
  const idSet = new Set(sessionIds);
  const coveredStudents = family.students
    .filter((student) => student.lines.some((line) => idSet.has(line.session_id)))
    .map((student) => student.student_name);

  const mutation = useMutation({
    mutationFn: () =>
      markFamilyPaid(family.family_id, {
        period,
        paid_on: paidOn,
        session_ids: sessionIds,
        expected_amount: expectedAmount,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'billing'] });
      notify({
        status: 'success',
        title: `${lines.length} sesi ditandai lunas`,
        description: `${name} · ${formatPeriod(period)}`,
      });
      onClose();
    },
    onError: async (error) => {
      // Tagihan berubah sejak dimuat: segarkan agar Admin melihat total terbaru sebelum mencoba lagi.
      if (toApiError(error).status === 409) await queryClient.invalidateQueries({ queryKey: ['admin', 'billing'] });
    },
  });

  const actionTitle = allMismatch ? 'Perbarui pelunasan' : 'Tandai lunas';
  const totalLabel = lines.length === family.sessions ? 'Total tagihan' : 'Total sesi dipilih';

  return (
    <Modal
      open={open}
      onClose={mutation.isPending ? () => undefined : onClose}
      title={actionTitle}
      description={`${name} · ${formatPeriod(period)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>Batal</Button>
          <Button variant="primary" onClick={() => mutation.mutate()} loading={mutation.isPending} disabled={!paidOn || paidOn > today || lines.length === 0}>
            {actionTitle}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <dl className="rounded-lg border border-border bg-surface-muted/50 px-3.5 py-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">{totalLabel} · {lines.length} sesi</dt>
            <dd className="font-semibold text-text tabular-nums">{formatRupiah(expectedAmount)}</dd>
          </div>
          {lines.length === 1 && lines[0] ? (
            <div className="mt-1.5 flex items-start justify-between gap-3">
              <dt className="text-muted">Sesi</dt>
              <dd className="text-end text-text">{formatLessonDate(lines[0].lesson_date)} · {lines[0].subject_name}</dd>
            </div>
          ) : (
            <div className="mt-1.5 flex items-start justify-between gap-3">
              <dt className="text-muted">Anak</dt>
              <dd className="text-end text-text">{coveredStudents.join(', ')}</dd>
            </div>
          )}
          {hasMismatch && (
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <dt className="text-muted">Status sekarang</dt>
              <dd className="text-end font-medium text-danger">
                {lines.length === 1 && lines[0]
                  ? sessionPaymentLabel(lines[0].payment)
                  : paymentLabel(family.payment_status, family.paid_on, family.outstanding_amount, family.paid_sessions, family.sessions)}
              </dd>
            </div>
          )}
        </dl>
        {period === currentPeriod() && (
          <InlineAlert tone="warning" title="Bulan ini belum selesai">
            Sesi yang ditandai sekarang akan tetap Lunas. Sesi baru yang disetujui setelah ini akan tercatat terpisah sebagai Belum lunas.
          </InlineAlert>
        )}
        <FormField id={`paid-on-${family.family_id}`} label="Tanggal bayar" required>
          <Input id={`paid-on-${family.family_id}`} type="date" max={today} value={paidOn} onChange={(event) => setPaidOn(event.target.value)} required />
        </FormField>
        {mutation.isError && (
          <InlineAlert tone="danger" title="Gagal menyimpan">{toApiError(mutation.error).message}</InlineAlert>
        )}
      </div>
    </Modal>
  );
}

/** Aksi status lunas di header kartu keluarga. */
function PaymentActions({
  family,
  payableCount,
  onMarkRemaining,
  onCancelAll,
}: {
  family: BillingFamily;
  payableCount: number;
  onMarkRemaining: () => void;
  onCancelAll: () => void;
}) {
  const name = billedName(family);

  if (family.payment_status === 'paid') {
    return (
      <Button
        variant="danger-ghost"
        size="sm"
        className={`shrink-0 ${BILLING_CANCEL_BUTTON_CLASS}`}
        icon={<Undo2 aria-hidden className="size-4" />}
        aria-label={`Batalkan lunas ${name}`}
        onClick={onCancelAll}
      >
        Batalkan lunas
      </Button>
    );
  }

  const label =
    family.payment_status === 'partial'
      ? `Lunasi sisa (${payableCount})`
      : family.payment_status === 'mismatch'
        ? 'Perbarui pelunasan'
        : 'Tandai lunas';
  const ariaLabel =
    family.payment_status === 'partial'
      ? `Lunasi sisa ${name}`
      : `${label} ${name}`;

  return (
    <Button
      variant="primary"
      size="sm"
      className="shrink-0"
      icon={<CircleCheck aria-hidden className="size-4" />}
      aria-label={ariaLabel}
      onClick={onMarkRemaining}
    >
      {label}
    </Button>
  );
}

type CancelTarget = { mode: 'family' } | { mode: 'session'; line: BillingLine };

/** Satu kartu = satu keluarga (pihak yang ditagih): total gabungan, invoice PDF gabungan, rincian per anak. */
function FamilyInvoice({ family, period }: { family: BillingFamily; period: string }) {
  const [markLines, setMarkLines] = useState<BillingLine[] | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CancelTarget | null>(null);

  const queryClient = useQueryClient();
  const notify = useNotification();
  const headingId = `invoice-${family.family_id}`;
  const name = billedName(family);
  const linked = family.parent_names.length > 0;

  const allLines = useMemo(() => family.students.flatMap((student) => student.lines), [family.students]);
  const payableLines = useMemo(() => allLines.filter(isPayableForPayment), [allLines]);
  const hasPayablePdfLines = useMemo(() => allLines.some(isPayableForPdf), [allLines]);
  const headerPdfScope: InvoiceScope = hasPayablePdfLines ? 'unpaid' : 'all';

  // HP: nominal pindah ke baris nama (satu elemen saja yang dirender, tanpa duplikasi teks).
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const download = useMutation({
    mutationFn: (scope: InvoiceScope) => downloadInvoice(family.family_id, period, scope),
    onSuccess: ({ blob, fileName }) => saveBlob(blob, fileName),
  });

  const cancel = useMutation({
    mutationFn: (target: CancelTarget) =>
      cancelFamilyPayment(family.family_id, period, target.mode === 'session' ? target.line.session_id : undefined),
    onSuccess: async (_data, target) => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'billing'] });
      notify({
        status: 'success',
        title: target.mode === 'session' ? 'Status lunas sesi dibatalkan' : 'Status lunas dibatalkan',
        description: `${name} · ${formatPeriod(period)}`,
      });
      setCancelTarget(null);
    },
  });

  return (
    <section aria-labelledby={headingId} className="@container overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
      <div className="flex flex-col gap-2.5 border-b border-border/75 bg-surface-muted/45 px-3.5 py-3 @2xl:flex-row @2xl:items-center @2xl:justify-between @2xl:gap-3 @2xl:px-5 @2xl:py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar seed={family.family_avatar_seed} name={name} size={40} decorative className="size-9 @2xl:size-10" />
          <div className="min-w-0 flex-1">
            <h2 id={headingId} className="break-words text-card-title text-text">{name}</h2>
            {linked ? (
              <p className="text-meta text-pretty text-muted">
                {family.students.length > 1 ? `${family.students.length} anak: ` : 'Anak: '}
                {family.students.map((student) => student.student_name).join(', ')}
              </p>
            ) : (
              <p className="text-meta text-pretty text-muted">
                {family.students[0]?.grade} · {family.students[0]?.school_name} ·{' '}
                <span className="font-medium text-warning">Belum terhubung ke orang tua</span>
              </p>
            )}
          </div>
          {/* HP: nominal di baris nama agar kartu lebih pendek; desktop memakai blok nominal di kanan. */}
          {isMobile && (
            <span className="shrink-0 self-start text-sm font-semibold tabular-nums text-text">
              {family.payment_status === 'partial'
                ? `Sisa ${formatRupiah(family.outstanding_amount)}`
                : formatRupiah(family.total_amount)}
            </span>
          )}
        </div>
        {/* HP: status & tombol di bawah profil, rata kiri mulai dari bawah avatar. */}
        <div className="flex flex-col items-start gap-2 @2xl:flex-row @2xl:flex-nowrap @2xl:items-center @2xl:justify-end @2xl:gap-x-4">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-start @2xl:block @2xl:text-end">
            <div className="flex flex-wrap items-center gap-2 @2xl:justify-end">
              {!isMobile && (
                <span className="order-1 text-base font-semibold tabular-nums text-text @2xl:order-2">
                  {family.payment_status === 'partial'
                    ? `Sisa ${formatRupiah(family.outstanding_amount)}`
                    : formatRupiah(family.total_amount)}
                </span>
              )}
              <span className="order-2 inline-flex @2xl:order-1">
                <PaymentBadge
                  status={family.payment_status}
                  paidOn={family.paid_on}
                  outstanding={family.outstanding_amount}
                  paidSessions={family.paid_sessions}
                  totalSessions={family.sessions}
                  variant="caption"
                />
              </span>
            </div>
            <p className="text-meta text-muted tabular-nums @2xl:mt-1">
              {family.payment_status === 'partial' ? (
                <>Terbayar {formatRupiah(family.paid_amount)}</>
              ) : family.payment_status === 'mismatch' ? (
                <>Terbayar {formatRupiah(family.paid_amount)} · {family.sessions} sesi</>
              ) : (
                <>{family.sessions} sesi</>
              )}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 @2xl:border-s @2xl:border-border/75 @2xl:ps-4">
            <PaymentActions
              family={family}
              payableCount={payableLines.length}
              onMarkRemaining={() => setMarkLines(payableLines)}
              onCancelAll={() => setCancelTarget({ mode: 'family' })}
            />
            <Button
              variant="secondary"
              size="sm"
              className="shrink-0"
              icon={<Download aria-hidden className="size-4" />}
              loading={download.isPending}
              aria-label={`Unduh invoice PDF ${name}`}
              onClick={() => download.mutate(headerPdfScope)}
            >
              PDF
            </Button>
          </div>
        </div>
      </div>
      {download.isError && (
        <div className="px-4 pt-3 sm:px-5">
          <InlineAlert tone="danger" title="Invoice gagal diunduh">{toApiError(download.error).message}</InlineAlert>
        </div>
      )}
      <SessionDisclosure count={family.sessions} defaultOpen={false}>
        {family.students.map((student) => (
          <StudentLines
            key={student.student_id}
            student={student}
            period={period}
            showPayment={family.students.length > 1 && (student.payment.status !== family.payment_status || student.payment.status === 'partial')}
            onMarkLine={(line) => setMarkLines([line])}
            onCancelLine={(line) => setCancelTarget({ mode: 'session', line })}
          />
        ))}
      </SessionDisclosure>

      {markLines && (
        <MarkPaidDialog
          family={family}
          period={period}
          lines={markLines}
          open
          onClose={() => setMarkLines(null)}
        />
      )}

      <ConfirmDialog
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) cancel.mutate(cancelTarget);
        }}
        title={cancelTarget?.mode === 'session' ? 'Batalkan status lunas sesi?' : 'Batalkan status lunas?'}
        description={
          cancelTarget?.mode === 'session'
            ? `Status lunas sesi ${formatLessonDate(cancelTarget.line.lesson_date)} (${cancelTarget.line.subject_name}) akan dikembalikan ke Belum lunas. Riwayat pembayaran tetap tersimpan.`
            : `Tagihan ${name} ${formatPeriod(period)} akan kembali berstatus Belum lunas. Riwayat pembayaran tetap tersimpan.`
        }
        confirmLabel="Batalkan lunas"
        cancelLabel="Kembali"
        tone="danger"
        loading={cancel.isPending}
      >
        {cancel.isError && <InlineAlert tone="danger" title="Gagal membatalkan">{toApiError(cancel.error).message}</InlineAlert>}
      </ConfirmDialog>
    </section>
  );
}

/**
 * Penagihan Orang Tua (revisi PM; menggantikan Rekap): sesi yang dihitung per murid dengan tarif per
 * sesi, subtotal, dan total tagihan; invoice PDF per murid dibuat backend.
 */
export function BillingPage() {
  const [period, setPeriod] = usePeriodParam();
  const { values, update } = useSearchState(['family', 'status'] as const);
  const statusFilter: StatusFilter = values.status === 'unpaid' || values.status === 'paid' ? values.status : 'all';
  const billing = useQuery({
    queryKey: queryKeys.admin.billing(period),
    queryFn: () => fetchBilling(period),
    placeholderData: keepPreviousData,
  });
  const families = billing.data?.families ?? [];
  // Opsi filter = keluarga: label nama orang tua, petunjuk nama anak (mengetik salah satunya sama-sama cocok).
  const familyOptions = families.map((family) => ({
    value: family.family_id,
    label: billedName(family),
    hint: family.students.map((student) => student.student_name).join(', '),
  }));

  return (
    <>
      <PageHeader
        title="Penagihan Orang Tua"
        description={`Tagihan les ${formatPeriod(period)} per orang tua (berdasarkan tanggal les). Hanya sesi Valid yang ditagihkan.`}
      />

      <div
        role="search"
        aria-label="Filter penagihan"
        className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface p-3 shadow-xs md:flex-row md:items-center md:justify-between md:gap-3"
      >
        <div className="w-full md:w-72">
          <label htmlFor="billing-family-filter" className="sr-only">Orang tua atau anak</label>
          <SearchSelect
            id="billing-family-filter"
            placeholder="Cari nama orang tua atau anak…"
            value={values.family}
            onChange={(next) => update({ family: next })}
            items={[{ value: '', label: 'Semua orang tua' }, ...familyOptions]}
          />
        </div>
        <div className="w-full md:w-auto">
          <PeriodSelector value={period} onChange={setPeriod} hideLabel fullWidthOnMobile />
        </div>
      </div>

      <QueryView
        query={billing}
        skeleton={
          <>
            <BillingMetricsSkeleton />
            <div className="rounded-xl border border-border bg-surface shadow-xs">
              <SkeletonDataTable headers={BILLING_LINE_HEADERS} rows={4} />
            </div>
          </>
        }
      >
        {(data) => {
          const shown = data.families.filter(
            (family) =>
              (!values.family || family.family_id === values.family) &&
              (statusFilter === 'all' || (statusFilter === 'paid' ? family.payment_status === 'paid' : family.payment_status !== 'paid')),
          );
          return (
          <>
            <div className="@container">
              <dl className="grid grid-cols-2 gap-2.5 @xl:grid-cols-3 sm:gap-3.5">
                <div className="col-span-2 flex flex-col justify-between rounded-xl border border-primary/20 bg-primary-subtle/25 p-4 shadow-xs @xl:col-span-1 sm:p-5">
                  <dt className="flex items-center gap-2 text-xs font-medium text-text/80 sm:text-sm">
                    <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary-subtle text-primary">
                      <ReceiptText className="size-4" />
                    </span>
                    <span>Total tagihan</span>
                  </dt>
                  <dd className="mt-2 sm:mt-3">
                    <span className="block text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] text-text tabular-nums sm:text-[1.75rem]">
                      <CountUp value={Number(data.total_amount)} format={(value) => formatRupiah(String(value))} />
                    </span>
                    <span className="mt-1.5 block text-meta text-muted tabular-nums">
                      Terbayar {formatRupiah(data.paid_amount)} ·{' '}
                      {data.outstanding_amount.startsWith('-')
                        ? `Lebih bayar ${formatRupiah(data.outstanding_amount.slice(1))}`
                        : `Belum ${formatRupiah(data.outstanding_amount)}`}
                    </span>
                  </dd>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-3.5 shadow-xs sm:p-5">
                  <dt className="flex items-center gap-2 text-xs font-medium text-muted sm:text-sm">
                    <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-lg bg-info-subtle text-info">
                      <CalendarCheck className="size-4" />
                    </span>
                    <span>Jumlah sesi ditagih</span>
                  </dt>
                  <dd className="mt-2 sm:mt-3">
                    <span className="block text-2xl font-semibold tracking-tight text-text tabular-nums sm:text-[1.75rem]">
                      <CountUp value={data.total_sessions} />
                    </span>
                  </dd>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-3.5 shadow-xs sm:p-5">
                  <dt className="flex items-center gap-2 text-xs font-medium text-muted sm:text-sm">
                    <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary-subtle text-primary">
                      <UsersRound className="size-4" />
                    </span>
                    <span>Orang tua ditagih</span>
                  </dt>
                  <dd className="mt-2 sm:mt-3">
                    <span className="block text-2xl font-semibold tracking-tight text-text tabular-nums sm:text-[1.75rem]">
                      <CountUp value={data.families.length} />
                    </span>
                  </dd>
                </div>
              </dl>
            </div>
            {data.warnings.length > 0 && (
              <InlineAlert tone="warning" title="Ada sesi yang belum memiliki tarif">
                <ul className="list-disc ps-5">
                  {data.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              </InlineAlert>
            )}
            {(data.families.length > 0 || statusFilter !== 'all') && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SegmentedControl
                  label="Status pembayaran"
                  options={STATUS_OPTIONS}
                  value={statusFilter}
                  onChange={(next) => update({ status: next === 'all' ? '' : next })}
                />
              </div>
            )}
            {shown.length === 0 ? (
              <Card className="rounded-xl shadow-xs">
                {values.family || statusFilter !== 'all' ? (
                  <NoResultsState onReset={() => update({ family: '', status: '' })} />
                ) : (
                  <EmptyState title="Belum ada tagihan" description={`Belum ada sesi yang ditagihkan pada ${formatPeriod(period)}.`} />
                )}
              </Card>
            ) : (
              <div className={cn('flex flex-col gap-3 transition-opacity duration-200 sm:gap-4 motion-reduce:transition-none', billing.isFetching && 'opacity-60')} aria-busy={billing.isFetching || undefined}>
                <PaginatedReportList items={shown} renderItem={(family) => (
                  <FamilyInvoice key={family.family_id} family={family} period={data.period} />
                )} />
              </div>
            )}
          </>
          );
        }}
      </QueryView>
    </>
  );
}
