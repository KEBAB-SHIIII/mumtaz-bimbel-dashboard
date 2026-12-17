import { RotateCcw } from 'lucide-react';
import { Button } from '../../../components/ui/actions/button';
import { SearchSelect } from '../../../components/ui/forms/field';
import { useSearchState } from '../../../hooks/use-search-state';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { PageHeader } from '../../../components/ui/surfaces/layout-primitives';
import { PeriodSelector } from '../../../components/ui/forms/period-selector';
import { QueryView } from '../../../components/ui/feedback/query-view';
import { Skeleton, SkeletonDataTable, SkeletonRegion } from '../../../components/ui/feedback/skeleton';
import { formatPeriod } from '../../../lib/format';
import { usePeriodParam } from '../../../hooks/use-period-param';
import { queryKeys } from '../../../lib/query-keys';
import { AdminPayrollView } from '../../shared/payroll-view';
import { fetchPayrollPreview } from '../api';

function PayrollMetricsSkeleton() {
  return (
    <SkeletonRegion label="Memuat ringkasan honor tutor…" className="@container">
      <div className="grid grid-cols-1 gap-2.5 @xl:grid-cols-3 sm:gap-3.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-xl border border-border bg-surface p-4 shadow-xs sm:p-5">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="mt-2.5 h-7 w-40 sm:h-8" />
            <Skeleton className="mt-2 h-3 w-44" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

export function AdminPayrollPage() {
  const [period, setPeriod] = usePeriodParam();
  const { values, update } = useSearchState(['tutor_id', 'status'] as const);
  const payroll = useQuery({
    queryKey: queryKeys.admin.payroll(period),
    queryFn: () => fetchPayrollPreview(period),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Honor Tutor"
        description={`Honor ${formatPeriod(period)} untuk crosscheck absensi dan pembayaran gaji tutor. Pendapatan bersih tutor = tarif les dikurangi potongan admin per sesi.`}
      />

      <div
        role="search"
        aria-label="Filter honor tutor"
        className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface p-3 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4"
      >
        <div role="group" aria-label="Filter tutor" className="flex w-full flex-col gap-2 sm:w-auto sm:flex-1 sm:flex-row sm:items-center">
          <div className="w-full sm:max-w-xs">
            <label htmlFor="payroll-tutor-filter" className="sr-only">Tutor</label>
            <SearchSelect
              id="payroll-tutor-filter"
              placeholder="Cari nama tutor…"
              value={values.tutor_id}
              onChange={(next) => update({ tutor_id: next })}
              items={[
                { value: '', label: 'Semua tutor' },
                ...(payroll.data?.tutors ?? []).map((tutor) => ({ value: tutor.tutor_id, label: tutor.tutor_name })).sort((a, b) => a.label.localeCompare(b.label, 'id')),
                ...(values.tutor_id && !(payroll.data?.tutors ?? []).some((tutor) => tutor.tutor_id === values.tutor_id)
                  ? [{ value: values.tutor_id, label: 'Tutor tidak tersedia pada periode ini' }]
                  : []),
              ]}
            />
          </div>
          {values.tutor_id && (
            <Button
              variant="ghost"
              size="sm"
              className="max-sm:w-full"
              icon={<RotateCcw aria-hidden className="size-4" />}
              onClick={() => update({ tutor_id: '' })}
            >
              Reset filter
            </Button>
          )}
        </div>
        <div className="w-full sm:w-auto">
          <PeriodSelector value={period} onChange={setPeriod} hideLabel fullWidthOnMobile />
        </div>
      </div>

      <QueryView
        query={payroll}
        skeleton={
          <>
            <PayrollMetricsSkeleton />
            <div className="rounded-xl border border-border bg-surface shadow-xs">
              <SkeletonDataTable headers={['Tanggal les', 'Siswa', 'Mata pelajaran', 'Durasi', 'Validitas', 'Nominal']} rows={4} />
            </div>
          </>
        }
      >
        {(data) => (
          <AdminPayrollView
            payroll={data}
            tutorId={values.tutor_id}
            status={values.status}
            onStatusChange={(next) => update({ status: next === 'all' ? '' : next })}
            onResetFilters={() => update({ tutor_id: '', status: '' })}
            isFetching={payroll.isFetching}
          />
        )}
      </QueryView>
    </>
  );
}
