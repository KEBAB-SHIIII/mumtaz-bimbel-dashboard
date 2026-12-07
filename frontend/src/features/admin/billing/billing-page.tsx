import { PaginatedReportList } from '../../shared/paginated-report-list';
import { SessionDisclosure } from '../../shared/session-disclosure';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { CalendarCheck, Download, ReceiptText, UsersRound } from 'lucide-react';
import type { BillingFamily, BillingLine, BillingStudent } from '@mumtaz/contracts';
import { Avatar } from '../../../components/ui/data-display/avatar';
import { Button } from '../../../components/ui/actions/button';
import { DataTable } from '../../../components/ui/data-display/data-table';
import { EmptyState, InlineAlert, NoResultsState } from '../../../components/ui/feedback/states';
import { SearchSelect } from '../../../components/ui/forms/field';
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
import { downloadInvoice, fetchBilling } from '../api';
import { BILLING_LINE_HEADERS, BillingMobileCard, BillingMobileSummary, billingLineColumns } from '../../shared/billing-lines';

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
function StudentLines({ student, period }: { student: BillingStudent; period: string }) {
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
        <p className="text-meta text-muted tabular-nums">
          Subtotal · {student.sessions} sesi · <span className="font-semibold text-text">{formatRupiah(student.total_amount)}</span>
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
        <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3 sm:justify-end sm:border-t-0 sm:pt-0">
          <div className="min-w-0 text-start sm:text-end">
            <p className="text-meta text-muted">Total tagihan · {family.sessions} sesi</p>
            <p className="text-base font-semibold tabular-nums text-text">{formatRupiah(family.total_amount)}</p>
          </div>
          <Button
            variant="primary"
            size="sm"
            className="shrink-0"
            icon={<Download aria-hidden className="size-4" />}
            loading={download.isPending}
            aria-label={`Unduh invoice PDF ${name}`}
            onClick={() => download.mutate()}
          >
            Unduh PDF
          </Button>
        </div>
      </div>
      {download.isError && (
        <div className="px-4 pt-3 sm:px-5">
          <InlineAlert tone="danger" title="Invoice gagal diunduh">{toApiError(download.error).message}</InlineAlert>
        </div>
      )}
      <SessionDisclosure count={family.sessions} defaultOpen={false}>
        {family.students.map((student) => (
          <StudentLines key={student.student_id} student={student} period={period} />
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
  const { values, update } = useSearchState(['family'] as const);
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
        className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface p-3 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4"
      >
        <div className="w-full sm:max-w-xs">
          <label htmlFor="billing-family-filter" className="sr-only">Orang tua atau anak</label>
          <SearchSelect
            id="billing-family-filter"
            placeholder="Cari nama orang tua atau anak…"
            value={values.family}
            onChange={(next) => update({ family: next })}
            items={[{ value: '', label: 'Semua orang tua' }, ...familyOptions]}
          />
        </div>
        <div className="w-full sm:w-auto">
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
          const shown = values.family ? data.families.filter((family) => family.family_id === values.family) : data.families;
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
                {values.family ? (
                  <NoResultsState onReset={() => update({ family: '' })} />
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
