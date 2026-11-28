import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarCheck, ChevronRight, NotebookPen, Wallet } from 'lucide-react';
import { Link } from 'react-router';
import type { TutorDashboardSummary } from '@mumtaz/contracts';
import { StatusBadge } from '../../components/ui/data-display/status-badge';
import { QueryView } from '../../components/ui/feedback/query-view';
import { RecentSessionsSkeleton, Skeleton, SkeletonRegion } from '../../components/ui/feedback/skeleton';
import { EmptyState, InlineAlert } from '../../components/ui/feedback/states';
import { PeriodSelector } from '../../components/ui/forms/period-selector';
import { AnimatedList } from '../../components/ui/motion/animated-list';
import { CountUp } from '../../components/ui/motion/count-up';
import { Card, PageHeader } from '../../components/ui/surfaces/layout-primitives';
import { usePeriodParam } from '../../hooks/use-period-param';
import { useRealtimeDate } from '../../hooks/use-realtime-date';
import { cn } from '../../lib/cn';
import { formatDuration, formatLessonDate, formatPeriod, formatRelativeLessonDate, formatRupiah } from '../../lib/format';
import { queryKeys } from '../../lib/query-keys';
import { useCurrentUser } from '../auth/session';
import { fetchTutorAttendance, fetchTutorDashboard } from './api';
import { TutorSessionDialog, useTutorSessionPanel } from './tutor-session-dialog';

const LINK_CLASS = 'inline-flex items-center gap-1 rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline pointer-coarse:min-h-11';

/** Aksi utama tutor, sejajar horizontal dengan pemilih periode. */
function FillAttendanceCta() {
  return (
    <Link
      to="/tutor/absensi"
      className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-3.5 text-sm font-medium whitespace-nowrap text-primary-foreground shadow-xs transition-colors duration-150 hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring pointer-coarse:h-11 motion-reduce:transition-none"
    >
      <NotebookPen aria-hidden className="size-4" />
      Isi absensi
    </Link>
  );
}

/** Skeleton loading yang mengikuti hierarki 2-tingkat (2 kartu utama + 3 kartu status kompak). */
function DashboardMetricsSkeleton() {
  return (
    <SkeletonRegion label="Memuat ringkasan dashboard…" className="flex flex-col gap-3 sm:gap-4">
      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-xl border border-border bg-surface p-5 shadow-xs">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="mt-3 h-8 w-40" />
            <Skeleton className="mt-3 h-3 w-48" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center justify-between rounded-lg border border-border bg-surface px-4 py-3 shadow-xs">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-5 w-8" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** Bar proporsi tipis untuk memvisualisasikan distribusi status sesi pada kartu Total sesi. */
function SessionStatusBar({ counts, total }: { counts: TutorDashboardSummary['status_counts']; total: number }) {
  if (total <= 0) return null;
  const segments = [
    { key: 'approved', value: counts.approved, color: 'bg-success' },
    { key: 'pending', value: counts.pending, color: 'bg-info' },
    { key: 'revision', value: counts.revision_requested, color: 'bg-warning' },
    { key: 'rejected', value: counts.rejected, color: 'bg-danger' },
  ].filter((segment) => segment.value > 0);

  return (
    <div aria-hidden className="mt-3.5 flex h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
      {segments.map((segment) => (
        <div
          key={segment.key}
          className={cn('h-full transition-[width] duration-300 motion-reduce:transition-none', segment.color)}
          style={{ width: `${(segment.value / total) * 100}%` }}
        />
      ))}
    </div>
  );
}

/** Item status cepat kompak pada baris kedua hierarki metrik Dashboard Tutor. */
function StatusMetricTile({
  label,
  value,
  to,
  dotClass,
  highlighted = false,
}: {
  label: string;
  value: number;
  to: string;
  dotClass: string;
  highlighted?: boolean;
}) {
  return (
    <div
      className={cn(
        'group relative flex items-center justify-between gap-3 rounded-lg border px-4 py-3 shadow-xs transition-[border-color,background-color] duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring motion-reduce:transition-none',
        highlighted
          ? 'border-warning/40 bg-warning-subtle/50 hover:border-warning/60'
          : 'border-border bg-surface hover:border-border-strong hover:bg-surface-muted/40',
      )}
    >
      <dt className="flex min-w-0 items-center gap-2 text-sm font-medium text-muted">
        <span aria-hidden className={cn('size-2 shrink-0 rounded-full', dotClass)} />
        <Link
          to={to}
          className="truncate text-text/85 transition-colors group-hover:text-text after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none"
        >
          {label}
        </Link>
      </dt>
      <dd className="flex shrink-0 items-center gap-1.5 text-lg font-semibold text-text tabular-nums">
        <CountUp value={value} />
        <ChevronRight aria-hidden className="size-4 text-muted/70 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
      </dd>
    </div>
  );
}

export function TutorDashboardPage() {
  const user = useCurrentUser();
  const [period, setPeriod] = usePeriodParam();
  const now = useRealtimeDate();
  const summary = useQuery({ queryKey: queryKeys.tutor.dashboard(period), queryFn: () => fetchTutorDashboard(period) });
  const recentFilters = { period, page: 1, page_size: 5 };
  const recent = useQuery({ queryKey: queryKeys.tutor.attendance(recentFilters), queryFn: () => fetchTutorAttendance(recentFilters) });
  const recentItems = recent.data?.items ?? [];
  const panel = useTutorSessionPanel(recentItems, period);

  return (
    <>
      <PageHeader title="Dashboard" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-page-title-mobile text-balance text-text lg:text-page-title">Halo, {user.full_name}!</h2>
          <p className="mt-1 text-sm text-pretty text-muted">Ringkasan mengajar {formatPeriod(period)}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <PeriodSelector value={period} onChange={setPeriod} hideLabel />
          <FillAttendanceCta />
        </div>
      </div>

      <QueryView query={summary} skeleton={<DashboardMetricsSkeleton />}>
        {(data) => {
          const totalSessions = Object.values(data.status_counts).reduce((a, b) => a + b, 0);
          const hasRevisions = data.status_counts.revision_requested > 0;

          return (
            <>
              {hasRevisions && (
                <InlineAlert tone="warning" title={`${data.status_counts.revision_requested} sesi perlu direvisi`}>
                  <Link to={`/tutor/riwayat?period=${period}&status=revision_requested`} className={LINK_CLASS}>
                    Lihat sesi <ArrowRight aria-hidden className="size-4" />
                  </Link>
                </InlineAlert>
              )}

              <div className="@container flex flex-col gap-3 sm:gap-4">
                {/* Blok Utama: 2 kartu fokus setara (Pendapatan bersih & Total sesi) */}
                <dl className="grid grid-cols-1 gap-3 @xl:grid-cols-2 sm:gap-4">
                  <div className="group relative flex flex-col justify-between rounded-xl border border-primary/20 bg-primary-subtle/25 p-5 shadow-xs transition-[border-color,box-shadow] duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring hover:border-primary/35 hover:shadow-sm motion-reduce:transition-none">
                    <dt className="flex items-center justify-between gap-3 text-sm font-medium text-muted">
                      <span className="flex items-center gap-2">
                        <Wallet aria-hidden className="size-4 shrink-0 text-primary" />
                        <Link
                          to={`/tutor/honor?period=${period}`}
                          className="text-text/90 after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none"
                        >
                          Pendapatan bersih
                        </Link>
                      </span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-primary/70 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
                    </dt>
                    <dd className="mt-3">
                      <span className="block text-2xl font-semibold tracking-tight text-text tabular-nums sm:text-[1.75rem]">
                        <CountUp
                          value={Number(data.honor.estimated_amount)}
                          format={(value) => formatRupiah(String(value))}
                        />
                      </span>
                      <span className="mt-2 block text-meta text-muted">Estimasi honor sesi valid bulan ini</span>
                    </dd>
                  </div>

                  <div className="group relative flex flex-col justify-between rounded-xl border border-border bg-surface p-5 shadow-xs transition-[border-color,box-shadow] duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring hover:border-border-strong hover:shadow-sm motion-reduce:transition-none">
                    <dt className="flex items-center justify-between gap-3 text-sm font-medium text-muted">
                      <span className="flex items-center gap-2">
                        <CalendarCheck aria-hidden className="size-4 shrink-0 text-primary" />
                        <Link
                          to={`/tutor/riwayat?period=${period}`}
                          className="text-text/90 after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none"
                        >
                          Total sesi
                        </Link>
                      </span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted/70 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
                    </dt>
                    <dd className="mt-3">
                      <span className="block text-2xl font-semibold tracking-tight text-text tabular-nums sm:text-[1.75rem]">
                        <CountUp value={totalSessions} />
                      </span>
                      {totalSessions > 0 ? (
                        <>
                          <span className="mt-2 block text-meta text-muted tabular-nums">
                            {data.status_counts.approved} disetujui · {data.status_counts.pending} menunggu validasi
                          </span>
                          <SessionStatusBar counts={data.status_counts} total={totalSessions} />
                        </>
                      ) : (
                        <span className="mt-2 block text-meta text-muted">Belum ada sesi tercatat bulan ini</span>
                      )}
                    </dd>
                  </div>
                </dl>

                {/* Baris Status Cepat: 3 item kompak sejajar */}
                <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <StatusMetricTile
                    label="Disetujui"
                    value={data.status_counts.approved}
                    to={`/tutor/riwayat?period=${period}&status=approved`}
                    dotClass="bg-success"
                  />
                  <StatusMetricTile
                    label="Menunggu validasi"
                    value={data.status_counts.pending}
                    to={`/tutor/riwayat?period=${period}&status=pending`}
                    dotClass="bg-info"
                  />
                  <StatusMetricTile
                    label="Perlu revisi"
                    value={data.status_counts.revision_requested}
                    to={`/tutor/riwayat?period=${period}&status=revision_requested`}
                    dotClass={hasRevisions ? 'bg-warning' : 'bg-muted/45'}
                    highlighted={hasRevisions}
                  />
                </dl>
              </div>
            </>
          );
        }}
      </QueryView>

      <Card
        title="Sesi terbaru"
        description={formatPeriod(period)}
        actions={
          <Link to={`/tutor/riwayat?period=${period}`} className={LINK_CLASS}>
            Lihat riwayat <ArrowRight aria-hidden className="size-4" />
          </Link>
        }
      >
        <QueryView query={recent} skeleton={<RecentSessionsSkeleton />} className="flex flex-col" framed={false}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyState
                title="Belum ada sesi bulan ini"
                description="Catat sesi les yang sudah berlangsung lewat Form Absensi; data divalidasi otomatis."
              />
            ) : (
              <AnimatedList
                aria-label="Lima sesi terbaru"
                className="divide-y divide-border"
                items={data.items}
                getKey={(item) => item.id}
                renderItem={(item) => {
                  const isActive = panel.selected?.id === item.id;
                  const relativeDate = formatRelativeLessonDate(item.lesson_date, now);
                  return (
                    <button
                      type="button"
                      aria-expanded={isActive}
                      aria-controls={isActive ? panel.panelId : undefined}
                      onClick={(event) => panel.openSession(item, event.currentTarget)}
                      className={cn(
                        'group flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start transition-colors duration-150 focus-visible:-outline-offset-2 sm:px-5 motion-reduce:transition-none',
                        isActive ? 'bg-primary-subtle/35' : 'hover:bg-surface-muted/60',
                      )}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold break-words text-text">{item.student_name}</p>
                        <p className="mt-0.5 text-sm break-words text-muted">{item.subject_name}</p>
                        <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-meta text-muted tabular-nums">
                          <span className="font-medium text-primary">{relativeDate}</span>
                          <span aria-hidden>·</span>
                          <time dateTime={item.lesson_date}>{formatLessonDate(item.lesson_date)}</time>
                          <span aria-hidden>·</span>
                          <span>{formatDuration(item.duration_minutes)}</span>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={item.status} />
                        <ChevronRight
                          aria-hidden
                          className={cn(
                            'size-4 text-muted/70 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none',
                            isActive && 'text-primary',
                          )}
                        />
                      </div>
                    </button>
                  );
                }}
              />
            )
          }
        </QueryView>
      </Card>

      <TutorSessionDialog {...panel.dialogProps} />
    </>
  );
}
