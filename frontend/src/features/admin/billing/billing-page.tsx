import { PaginatedReportList } from '../../shared/paginated-report-list';
import { SessionDisclosure } from '../../shared/session-disclosure';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { CalendarCheck, Download, GraduationCap, ReceiptText } from 'lucide-react';
import type { BillingLine, BillingStudent } from '@mumtaz/contracts';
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
import { formatDuration, formatLessonDate, formatLessonTime, formatPeriod, formatRupiah } from '../../../lib/format';
import { usePeriodParam } from '../../../hooks/use-period-param';
import { queryKeys } from '../../../lib/query-keys';
import { useSearchState } from '../../../hooks/use-search-state';
import { downloadInvoice, fetchAdminAttendanceOptions, fetchBilling } from '../api';
import { BillingMobileCard, BillingMobileSummary } from './billing-mobile-card';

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

const columns: ColumnDef<BillingLine, unknown>[] = [
  { id: 'no', header: 'No', cell: ({ row }) => row.index + 1 },
  { id: 'date', header: 'Tanggal les', meta: { cardTitle: true }, cell: ({ row }) => <span className="whitespace-nowrap">{formatLessonDate(row.original.lesson_date)}</span> },
  { id: 'time', header: 'Jam', cell: ({ row }) => <span className="whitespace-nowrap">{formatLessonTime(row.original.start_time, row.original.end_time)}</span> },
  { accessorKey: 'subject_name', header: 'Mata pelajaran', cell: ({ row }) => <div>{row.original.subject_name}<p className="text-meta text-muted">{row.original.grade}</p></div> },
  { accessorKey: 'tutor_name', header: 'Tutor' },
  { id: 'duration', header: 'Durasi', cell: ({ row }) => <span className="whitespace-nowrap">{formatDuration(row.original.duration_minutes)}</span> },
  { id: 'amount', header: () => <span className="block text-right">Tarif per sesi</span>, cell: ({ row }) => <span className="block text-right tabular-nums">{formatRupiah(row.original.amount)}{row.original.hourly_rate && <span className="block text-meta text-muted">{formatRupiah(row.original.hourly_rate)}/jam</span>}</span> },
];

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

function StudentInvoice({ student, period }: { student: BillingStudent; period: string }) {
  const download = useMutation({
    mutationFn: () => downloadInvoice(student.student_id, period),
    onSuccess: ({ blob, fileName }) => saveBlob(blob, fileName),
  });
  const headingId = `invoice-${student.student_id}`;

  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
      <div className="flex flex-col gap-3 border-b border-border/75 bg-surface-muted/55 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar seed={student.student_id} name={student.student_name} size={40} decorative />
          <div className="min-w-0">
            <h2 id={headingId} className="break-words text-card-title text-text">{student.student_name}</h2>
            <p className="text-meta text-pretty text-muted">
              {student.grade} · {student.school_name}
              {student.parent_names.length > 0 && ` · Orang tua/wali: ${student.parent_names.join(', ')}`}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3 sm:justify-end sm:border-t-0 sm:pt-0">
          <div className="min-w-0 text-start sm:text-end">
            <p className="text-meta text-muted">Total tagihan · {student.sessions} sesi</p>
            <p className="text-base font-semibold tabular-nums text-text">{formatRupiah(student.total_amount)}</p>
          </div>
          <Button
            variant="primary"
            size="sm"
            className="shrink-0"
            icon={<Download aria-hidden className="size-4" />}
            loading={download.isPending}
            aria-label={`Unduh invoice PDF ${student.student_name}`}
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
      <SessionDisclosure count={student.sessions} defaultOpen={false}>
        <DataTable
          caption={`Rincian tagihan ${student.student_name} ${formatPeriod(period)}`}
          columns={columns}
          data={student.lines}
          getRowId={(row) => row.session_id}
          footer={['', 'Total', '', '', '', `${student.sessions} sesi`, <span key="total" className="block text-right tabular-nums">{formatRupiah(student.total_amount)}</span>]}
          mobileContainerClassName="bg-surface-muted/50 p-3"
          renderMobileCard={(line, index) => <BillingMobileCard line={line} number={index + 1} />}
          renderMobileFooter={() => <BillingMobileSummary sessions={student.sessions} totalAmount={student.total_amount} />}
        />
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
  const { values, update } = useSearchState(['student_id'] as const);
  const options = useQuery({ queryKey: queryKeys.admin.attendanceOptions, queryFn: fetchAdminAttendanceOptions });
  const billing = useQuery({
    queryKey: queryKeys.admin.billing(period, values.student_id),
    queryFn: () => fetchBilling(period, values.student_id || undefined),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Penagihan Orang Tua"
        description={`Tagihan les ${formatPeriod(period)} per murid (berdasarkan tanggal les). Hanya sesi Valid yang ditagihkan.`}
      />

      <div
        role="search"
        aria-label="Filter penagihan"
        className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface p-3 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4"
      >
        <div className="w-full sm:max-w-xs">
          <label htmlFor="billing-student-filter" className="sr-only">Murid</label>
          <SearchSelect
            id="billing-student-filter"
            placeholder="Cari nama murid…"
            value={values.student_id}
            onChange={(next) => update({ student_id: next })}
            items={[
              { value: '', label: 'Semua murid' },
              ...(options.data?.students ?? []).map((student) => ({ value: student.id, label: student.full_name })),
            ]}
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
              <SkeletonDataTable headers={['No', 'Tanggal les', 'Jam', 'Mata pelajaran', 'Tutor', 'Durasi', 'Tarif per sesi']} rows={4} />
            </div>
          </>
        }
      >
        {(data) => (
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
                      <GraduationCap className="size-4" />
                    </span>
                    <span>Murid ditagih</span>
                  </dt>
                  <dd className="mt-2 sm:mt-3">
                    <span className="block text-2xl font-semibold tracking-tight text-text tabular-nums sm:text-[1.75rem]">
                      <CountUp value={data.students.length} />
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
            {data.students.length === 0 ? (
              <Card className="rounded-xl shadow-xs">
                {values.student_id ? (
                  <NoResultsState onReset={() => update({ student_id: '' })} />
                ) : (
                  <EmptyState title="Belum ada tagihan" description={`Belum ada sesi yang ditagihkan pada ${formatPeriod(period)}.`} />
                )}
              </Card>
            ) : (
              <div className={cn('flex flex-col gap-3 transition-opacity duration-200 sm:gap-4 motion-reduce:transition-none', billing.isFetching && 'opacity-60')} aria-busy={billing.isFetching || undefined}>
                <PaginatedReportList items={data.students} renderItem={(student) => (
                  <StudentInvoice key={student.student_id} student={student} period={data.period} />
                )} />
              </div>
            )}
          </>
        )}
      </QueryView>
    </>
  );
}
