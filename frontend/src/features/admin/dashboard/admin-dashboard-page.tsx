import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, ChevronRight, GraduationCap, UsersRound, Wallet, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { QueryView } from '../../../components/ui/feedback/query-view';
import { DashboardChartsSkeleton, Skeleton, SkeletonRegion } from '../../../components/ui/feedback/skeleton';
import { PeriodSelector } from '../../../components/ui/forms/period-selector';
import { CountUp } from '../../../components/ui/motion/count-up';
import { PageHeader } from '../../../components/ui/surfaces/layout-primitives';
import { usePeriodParam } from '../../../hooks/use-period-param';
import { cn } from '../../../lib/cn';
import { formatPeriod, formatRupiah } from '../../../lib/format';
import { queryKeys } from '../../../lib/query-keys';
import { fetchAdminDashboard } from '../api';
import { DashboardCharts } from './dashboard-charts';

/** Skeleton loading yang mengikuti hierarki 2-tingkat (2 kartu fokus utama + 2 kartu operasional ringkas). */
function AdminMetricsSkeleton() {
  return (
    <SkeletonRegion label="Memuat ringkasan dashboard…" className="@container flex flex-col gap-2.5 sm:gap-4">
      <div className="grid grid-cols-1 gap-2.5 @xl:grid-cols-2 sm:gap-4">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-xl border border-border bg-surface p-4 shadow-xs sm:p-5">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="mt-2.5 h-7 w-40 sm:mt-3 sm:h-8 sm:w-44" />
            <Skeleton className="mt-2.5 h-3 w-44 sm:mt-3 sm:w-48" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="flex flex-col gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-3 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-4"
          >
            <Skeleton className="h-3.5 w-24 sm:w-32" />
            <Skeleton className="h-5 w-10" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/**
 * Tile metrik operasional ringkas pada baris kedua Dashboard Admin.
 * Urutan DOM alami: label + ikon halus → angka + hint → panah navigasi.
 */
function OperationalMetricTile({
  icon: Icon,
  iconTone,
  label,
  value,
  hint,
  to,
}: {
  icon: LucideIcon;
  iconTone: string;
  label: string;
  value: number;
  hint?: string;
  to: string;
}) {
  return (
    <div className="group relative flex min-h-11 flex-col justify-between gap-2 rounded-xl border border-border bg-surface px-3.5 py-3 shadow-xs transition-[border-color,background-color] duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring hover:border-border-strong hover:bg-surface-muted/40 sm:flex-row sm:items-center sm:gap-3 sm:px-4 sm:py-3.5 motion-reduce:transition-none">
      <dt className="flex min-w-0 items-center gap-2.5">
        <span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-lg', iconTone)}>
          <Icon className="size-4" />
        </span>
        <span className="min-w-0">
          <Link
            to={to}
            className="block text-xs font-medium leading-snug text-text/85 transition-colors group-hover:text-text after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none sm:text-sm"
          >
            {label}
          </Link>
          {hint && <span className="mt-0.5 block text-meta leading-snug text-muted">{hint}</span>}
        </span>
      </dt>
      <dd className="flex shrink-0 items-center justify-between gap-1.5 sm:justify-end">
        <span className="text-xl font-semibold tracking-tight text-text tabular-nums sm:text-2xl">
          <CountUp value={value} />
        </span>
        <ChevronRight
          aria-hidden
          className="size-4 text-muted/70 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </dd>
    </div>
  );
}

export function AdminDashboardPage() {
  const [period, setPeriod] = usePeriodParam();
  const summary = useQuery({
    queryKey: queryKeys.admin.dashboard(period),
    queryFn: () => fetchAdminDashboard(period),
    // Angka & grafik pendapatan mengikuti data terbaru tanpa muat ulang halaman.
    refetchInterval: 60_000,
  });

  return (
    <>
      <PageHeader title="Dashboard" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-page-title-mobile text-balance text-text lg:text-page-title">Halo, Admin!</h2>
          <p className="mt-0.5 text-sm text-pretty text-muted sm:mt-1">
            Ringkasan {formatPeriod(period)} (berdasarkan tanggal les).
          </p>
        </div>
        <div className="w-full sm:w-auto">
          <PeriodSelector value={period} onChange={setPeriod} hideLabel fullWidthOnMobile />
        </div>
      </div>

      <QueryView
        query={summary}
        skeleton={
          <>
            <AdminMetricsSkeleton />
            <DashboardChartsSkeleton />
          </>
        }
      >
        {(data) => (
          <>
            <div className="@container flex flex-col gap-2.5 sm:gap-4">
              {/* Baris Utama: 2 metrik fokus Owner (Omzet kotor beraksen sage tipis & Total sesi bulan ini) */}
              <dl className="grid grid-cols-1 gap-2.5 @xl:grid-cols-2 sm:gap-4">
                <div className="group relative flex flex-col justify-between rounded-xl border border-primary/20 bg-primary-subtle/25 p-4 shadow-xs transition-[border-color,box-shadow] duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring hover:border-primary/35 hover:shadow-sm sm:p-5 motion-reduce:transition-none">
                  <dt className="flex items-center justify-between gap-3 text-sm font-medium text-muted">
                    <span className="flex items-center gap-2">
                      <Wallet aria-hidden className="size-4 shrink-0 text-primary" />
                      <Link
                        to={`/admin/penagihan?period=${period}`}
                        className="text-text/90 after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none"
                      >
                        Total omzet kotor
                      </Link>
                    </span>
                    <ChevronRight
                      aria-hidden
                      className="size-4 shrink-0 text-primary/70 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none"
                    />
                  </dt>
                  <dd className="mt-2 sm:mt-3">
                    <span className="block text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] text-text tabular-nums sm:text-[1.75rem]">
                      <CountUp
                        value={Number(data.gross_revenue)}
                        format={(value) => formatRupiah(String(value))}
                      />
                    </span>
                    <span className="mt-1.5 block text-meta text-muted sm:mt-2">
                      Sebelum gaji tutor &amp; potongan
                    </span>
                  </dd>
                </div>

                <div className="group relative flex flex-col justify-between rounded-xl border border-border bg-surface p-4 shadow-xs transition-[border-color,box-shadow] duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring hover:border-border-strong hover:shadow-sm sm:p-5 motion-reduce:transition-none">
                  <dt className="flex items-center justify-between gap-3 text-sm font-medium text-muted">
                    <span className="flex items-center gap-2">
                      <CalendarCheck aria-hidden className="size-4 shrink-0 text-primary" />
                      <Link
                        to={`/admin/absensi?period=${period}`}
                        className="text-text/90 after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none"
                      >
                        Total sesi bulan ini
                      </Link>
                    </span>
                    <ChevronRight
                      aria-hidden
                      className="size-4 shrink-0 text-muted/70 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none"
                    />
                  </dt>
                  <dd className="mt-2 sm:mt-3">
                    <span className="block text-2xl font-semibold tracking-tight text-text tabular-nums sm:text-[1.75rem]">
                      <CountUp value={data.total_sessions} />
                    </span>
                    <span className="mt-1.5 block text-meta text-muted sm:mt-2">
                      Sesi tercatat pada {formatPeriod(period)}
                    </span>
                  </dd>
                </div>
              </dl>

              {/* Baris Operasional: 2 metrik cepat sejajar (Tutor aktif & Siswa bersesi) */}
              <dl className="grid grid-cols-1 gap-2.5 min-[400px]:grid-cols-2 sm:gap-3">
                <OperationalMetricTile
                  icon={UsersRound}
                  iconTone="bg-info-subtle text-info"
                  label="Total tutor aktif"
                  value={data.active_tutors}
                  to="/admin/master-data/tutor"
                />
                <OperationalMetricTile
                  icon={GraduationCap}
                  iconTone="bg-primary-subtle text-primary"
                  label="Total siswa"
                  value={data.students_with_sessions}
                  hint="Yang punya sesi bulan ini"
                  to={`/admin/absensi?period=${period}`}
                />
              </dl>
            </div>

            <DashboardCharts period={period} />
          </>
        )}
      </QueryView>
    </>
  );
}
