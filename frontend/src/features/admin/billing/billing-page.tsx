import { PaginatedReportList } from '../../shared/paginated-report-list';
import { SessionDisclosure } from '../../shared/session-disclosure';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CalendarCheck, CircleCheck, Download, ReceiptText, Undo2, UsersRound } from 'lucide-react';
import { todayInBusinessTimeZone, type BillingFamily, type BillingLine, type BillingStudent } from '@mumtaz/contracts';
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
import { cn } from '../../../lib/cn';
import { formatPeriod, formatRupiah } from '../../../lib/format';
import { usePeriodParam } from '../../../hooks/use-period-param';
import { queryKeys } from '../../../lib/query-keys';
import { useSearchState } from '../../../hooks/use-search-state';
import { cancelFamilyPayment, downloadInvoice, fetchBilling, markFamilyPaid } from '../api';
import { currentPeriod } from '../../../lib/period';
import { PaymentBadge, paymentLabel } from '../../shared/payment-badge';
import { BILLING_LINE_HEADERS, BillingMobileCard, BillingMobileSummary, billingLineColumns } from '../../shared/billing-lines';

type StatusFilter = 'all' | 'unpaid' | 'paid';
const STATUS_OPTIONS = [
  { value: 'all', label: 'Semua' },
  { value: 'unpaid', label: 'Belum lunas' },
  { value: 'paid', label: 'Lunas' },
] as const;

/** Simpan blob sebagai file lewat tautan sementara (unduhan dipicu tombol, bukan navigasi). */
function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const columns = billingLineColumns<BillingLine>();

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
function StudentLines({ student, period, showPayment }: { student: BillingStudent; period: string; showPayment: boolean }) {
  return (
    <section aria-label={`Tagihan ${student.student_name}`} className="border-t border-border/75 first:border-t-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 bg-surface px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden className="h-8 w-1 shrink-0 rounded-full bg-primary/60" />
          <div className="min-w-0">
            <h3 className="break-words text-sm font-semibold text-text">{student.student_name}</h3>
            <p className="text-meta text-pretty text-muted">{student.grade} · {student.school_name}</p>
          </div>
        </div>
        <p className="flex flex-wrap items-center gap-2 text-meta text-muted tabular-nums">
          {showPayment && <PaymentBadge status={student.payment.status} paidOn={student.payment.paid_on} outstanding={student.payment.outstanding_amount} variant="subtle" />}
          <span>Subtotal · {student.sessions} sesi · <span className="font-semibold text-text">{formatRupiah(student.total_amount)}</span></span>
        </p>
      </div>
      <DataTable
        caption={`Rincian tagihan ${student.student_name} ${formatPeriod(period)}`}
        columns={columns}
        data={student.lines}
        getRowId={(row) => row.session_id}
        footer={['', 'Subtotal', '', '', '', `${student.sessions} sesi`, <span key="total" className="block text-right tabular-nums">{formatRupiah(student.total_amount)}</span>]}
        mobileContainerClassName="bg-surface-muted/50 p-3"
        renderMobileCard={(line, index) => <BillingMobileCard line={line} number={index + 1} />}
        renderMobileFooter={() => <BillingMobileSummary sessions={student.sessions} totalAmount={student.total_amount} label="Subtotal" />}
      />
    </section>
  );
}

/** Dialog tandai lunas: ringkasan keluarga + tanggal bayar (default & maks hari ini, WIB). */
function MarkPaidDialog({ family, period, open, onClose }: { family: BillingFamily; period: string; open: boolean; onClose: () => void }) {
  const today = todayInBusinessTimeZone();
  const [paidOn, setPaidOn] = useState(today);
  const queryClient = useQueryClient();
  const notify = useNotification();
  const name = billedName(family);
  const mutation = useMutation({
    mutationFn: () => markFamilyPaid(family.family_id, { period, paid_on: paidOn, expected_total_amount: family.total_amount }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'billing'] });
      notify({ status: 'success', title: 'Tagihan ditandai lunas', description: `${name} · ${formatPeriod(period)}` });
      onClose();
    },
    onError: async (error) => {
      // Tagihan berubah sejak dimuat: segarkan agar Admin melihat total terbaru sebelum mencoba lagi.
      if (toApiError(error).status === 409) await queryClient.invalidateQueries({ queryKey: ['admin', 'billing'] });
    },
  });
  const renewing = family.payment_status === 'mismatch';

  return (
    <Modal
      open={open}
      onClose={mutation.isPending ? () => undefined : onClose}
      title={renewing ? 'Perbarui pelunasan' : 'Tandai lunas'}
      description={`${name} · ${formatPeriod(period)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>Batal</Button>
          <Button variant="primary" onClick={() => mutation.mutate()} loading={mutation.isPending} disabled={!paidOn || paidOn > today}>
            {renewing ? 'Perbarui pelunasan' : 'Tandai lunas'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <dl className="rounded-lg border border-border bg-surface-muted/50 px-3.5 py-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">Total tagihan · {family.sessions} sesi</dt>
            <dd className="font-semibold text-text tabular-nums">{formatRupiah(family.total_amount)}</dd>
          </div>
          <div className="mt-1.5 flex items-start justify-between gap-3">
            <dt className="text-muted">Anak</dt>
            <dd className="text-end text-text">{family.students.map((student) => student.student_name).join(', ')}</dd>
          </div>
          {renewing && (
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <dt className="text-muted">Status sekarang</dt>
              <dd className="text-end font-medium text-danger">{paymentLabel(family.payment_status, family.paid_on, family.outstanding_amount)}</dd>
            </div>
          )}
        </dl>
        {period === currentPeriod() && (
          <InlineAlert tone="warning" title="Bulan ini belum selesai">
            Sesi baru yang disetujui setelah ini akan membuat status menjadi Kurang bayar.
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

/** Aksi status lunas di kartu keluarga: Tandai lunas / Perbarui pelunasan, atau Batalkan lunas bila sudah lunas. */
function PaymentActions({ family, period }: { family: BillingFamily; period: string }) {
  const [dialog, setDialog] = useState<'mark' | 'cancel' | null>(null);
  const queryClient = useQueryClient();
  const notify = useNotification();
  const name = billedName(family);
  const cancel = useMutation({
    mutationFn: () => cancelFamilyPayment(family.family_id, period),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'billing'] });
      notify({ status: 'success', title: 'Status lunas dibatalkan', description: `${name} · ${formatPeriod(period)}` });
      setDialog(null);
    },
  });

  return (
    <>
      {family.payment_status === 'paid' ? (
        <Button variant="ghost" size="sm" className="shrink-0 text-muted hover:text-text" icon={<Undo2 aria-hidden className="size-4" />} aria-label={`Batalkan lunas ${name}`} onClick={() => setDialog('cancel')}>
          Batalkan lunas
        </Button>
      ) : (
        <Button variant="primary" size="sm" className="shrink-0" icon={<CircleCheck aria-hidden className="size-4" />} aria-label={`${family.payment_status === 'mismatch' ? 'Perbarui pelunasan' : 'Tandai lunas'} ${name}`} onClick={() => setDialog('mark')}>
          {family.payment_status === 'mismatch' ? 'Perbarui pelunasan' : 'Tandai lunas'}
        </Button>
      )}
      {dialog === 'mark' && <MarkPaidDialog family={family} period={period} open onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={dialog === 'cancel'}
        onClose={() => setDialog(null)}
        onConfirm={() => cancel.mutate()}
        title="Batalkan status lunas?"
        description={`Tagihan ${name} ${formatPeriod(period)} akan kembali berstatus Belum lunas. Riwayat pembayaran tetap tersimpan.`}
        confirmLabel="Batalkan lunas"
        cancelLabel="Kembali"
        tone="danger"
        loading={cancel.isPending}
      >
        {cancel.isError && <InlineAlert tone="danger" title="Gagal membatalkan">{toApiError(cancel.error).message}</InlineAlert>}
      </ConfirmDialog>
    </>
  );
}

/** Satu kartu = satu keluarga (pihak yang ditagih): total gabungan, invoice PDF gabungan, rincian per anak. */
function FamilyInvoice({ family, period }: { family: BillingFamily; period: string }) {
  const download = useMutation({
    mutationFn: () => downloadInvoice(family.family_id, period),
    onSuccess: ({ blob, fileName }) => saveBlob(blob, fileName),
  });
  const headingId = `invoice-${family.family_id}`;
  const name = billedName(family);
  const linked = family.parent_names.length > 0;

  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
      <div className="flex flex-col gap-3 border-b border-border/75 bg-surface-muted/55 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar seed={family.family_id} name={name} size={40} decorative />
          <div className="min-w-0">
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
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-border/60 pt-3 sm:flex-nowrap sm:justify-end sm:border-t-0 sm:pt-0">
          <div className="min-w-0 text-start sm:text-end">
            <p className="text-meta text-muted">Total tagihan · {family.sessions} sesi</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 sm:justify-end">
              <span className="text-base font-semibold tabular-nums text-text">{formatRupiah(family.total_amount)}</span>
              <PaymentBadge status={family.payment_status} paidOn={family.paid_on} outstanding={family.outstanding_amount} variant="subtle" />
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:border-s sm:border-border/75 sm:ps-4">
            <PaymentActions family={family} period={period} />
            <Button
              variant="secondary"
              size="sm"
              className="shrink-0"
              icon={<Download aria-hidden className="size-4" />}
              loading={download.isPending}
              aria-label={`Unduh invoice PDF ${name}`}
              onClick={() => download.mutate()}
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
            showPayment={family.students.length > 1 && student.payment.status !== family.payment_status}
          />
        ))}
      </SessionDisclosure>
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
        <div className="flex min-w-0 flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-2">
          <div className="w-full sm:w-60">
            <label htmlFor="billing-family-filter" className="sr-only">Orang tua atau anak</label>
            <SearchSelect
              id="billing-family-filter"
              placeholder="Cari nama orang tua atau anak…"
              value={values.family}
              onChange={(next) => update({ family: next })}
              items={[{ value: '', label: 'Semua orang tua' }, ...familyOptions]}
            />
          </div>
          <SegmentedControl
            label="Status pembayaran"
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(next) => update({ status: next === 'all' ? '' : next })}
            className="self-start sm:self-auto"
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
                      Terbayar {formatRupiah(data.paid_amount)} · Belum {formatRupiah(data.outstanding_amount.replace(/^-/, ''))}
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
