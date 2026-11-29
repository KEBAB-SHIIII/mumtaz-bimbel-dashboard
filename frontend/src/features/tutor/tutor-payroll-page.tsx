import { useQuery } from '@tanstack/react-query';
import { QueryView } from '../../components/ui/feedback/query-view';
import { Skeleton, SkeletonDataTable, SkeletonRegion } from '../../components/ui/feedback/skeleton';
import { PeriodSelector } from '../../components/ui/forms/period-selector';
import { PageHeader } from '../../components/ui/surfaces/layout-primitives';
import { usePeriodParam } from '../../hooks/use-period-param';
import { formatPeriod } from '../../lib/format';
import { queryKeys } from '../../lib/query-keys';
import { fetchTutorPayroll } from './api';
import { TutorPayrollView } from './tutor-payroll-view';

function TutorPayrollSkeleton() {
  return (
    <SkeletonRegion label="Memuat data honor…" className="@container flex flex-col gap-3 sm:gap-4">
      <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-[1.45fr_1fr] sm:gap-4">
        <div className="rounded-xl border border-border bg-surface p-4 shadow-xs sm:p-5">
          <Skeleton className="h-3.5 w-40" />
          <Skeleton className="mt-2.5 h-8 w-44 sm:mt-3 sm:h-9" />
          <Skeleton className="mt-2.5 h-3 w-36 sm:mt-3" />
        </div>
        <div className="rounded-xl border border-border bg-surface p-4 shadow-xs sm:p-5">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <div>
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="mt-2 h-7 w-12" />
            </div>
            <div>
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="mt-2 h-7 w-12" />
            </div>
          </div>
          <Skeleton className="mt-4 h-1.5 w-full sm:mt-5" />
        </div>
      </div>
      <div className="rounded-lg border border-border bg-surface shadow-sm">
        <SkeletonDataTable headers={['Tanggal les', 'Siswa', 'Mata pelajaran', 'Durasi', 'Validitas', 'Nominal']} rows={4} />
      </div>
    </SkeletonRegion>
  );
}

export function TutorPayrollPage() {
  const [period, setPeriod] = usePeriodParam();
  const payroll = useQuery({ queryKey: queryKeys.tutor.payroll(period), queryFn: () => fetchTutorPayroll(period) });

  return (
    <>
      <PageHeader
        title="Honor Saya"
        description={`Pendapatan bersih ${formatPeriod(period)} dari sesi yang valid, setelah potongan admin.`}
        actions={
          <div className="w-full sm:w-auto">
            <PeriodSelector value={period} onChange={setPeriod} hideLabel fullWidthOnMobile />
          </div>
        }
      />
      <QueryView query={payroll} skeleton={<TutorPayrollSkeleton />}>
        {(data) => <TutorPayrollView payroll={data} />}
      </QueryView>
    </>
  );
}
