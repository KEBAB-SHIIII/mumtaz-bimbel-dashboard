import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  History,
  NotebookPen,
  Wallet,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import type { TutorDashboardSummary } from '@mumtaz/contracts';
import { Button } from '../../components/ui/actions/button';
import { StatusBadge } from '../../components/ui/data-display/status-badge';
import { QueryView } from '../../components/ui/feedback/query-view';
import { RecentSessionsSkeleton, Skeleton, SkeletonRegion } from '../../components/ui/feedback/skeleton';
import { EmptyState, InlineAlert } from '../../components/ui/feedback/states';
import { PeriodSelector } from '../../components/ui/forms/period-selector';
import { AnimatedList } from '../../components/ui/motion/animated-list';
import { CountUp } from '../../components/ui/motion/count-up';
import { HelpPopover } from '../../components/ui/overlay/help-popover';
import { Card, PageHeader } from '../../components/ui/surfaces/layout-primitives';
import { usePeriodParam } from '../../hooks/use-period-param';
import { useRealtimeDate } from '../../hooks/use-realtime-date';
import { toApiError } from '../../lib/api-error';
import { cn } from '../../lib/cn';
import { saveBlob } from '../../lib/download';
import { formatDuration, formatLessonDate, formatPeriod, formatRelativeLessonDate, formatRupiah } from '../../lib/format';
import { queryKeys } from '../../lib/query-keys';
import { useCurrentUser } from '../auth/session';
import { PayrollPaymentBadge } from '../shared/payment-badge';
import { SectionIconBadge, SubjectBadge } from '../shared/subject-icon';
import { downloadMyPayrollSlip, fetchTutorAttendance, fetchTutorDashboard } from './api';
import { TutorSessionDialog, useTutorSessionPanel } from './tutor-session-dialog';

const LINK_CLASS = 'inline-flex items-center gap-1 rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline pointer-coarse:min-h-11';

type StatusMetricTone = 'success' | 'info' | 'warning' | 'danger';

/**
 * Pasangan warna semantik design system (`tokens.css`) untuk kartu status cepat saat nilainya > 0.
 * Saat nilai 0, kartu kembali netral agar aksen warna hanya muncul pada status yang memiliki sesi.
 */
const STATUS_TILE_TONES: Record<StatusMetricTone, { activeCard: string; activeIcon: string; activeValue: string }> = {
  success: {
    activeCard: 'border-success/40 bg-success-subtle/60 hover:border-success/60',
    activeIcon: 'text-success',
    activeValue: 'text-success-strong',
  },
  info: {
    activeCard: 'border-info/40 bg-info-subtle/60 hover:border-info/60',
    activeIcon: 'text-info',
    activeValue: 'text-info-strong',
  },
  warning: {
    activeCard: 'border-warning/40 bg-warning-subtle/60 hover:border-warning/60',
    activeIcon: 'text-warning',
    activeValue: 'text-warning-strong',
  },
  danger: {
    activeCard: 'border-danger/40 bg-danger-subtle/60 hover:border-danger/60',
    activeIcon: 'text-danger',
    activeValue: 'text-danger-strong',
  },
};

/** Aksi utama tutor: sebaris dengan pemilih periode di semua ukuran layar. */
function FillAttendanceCta() {
  return (
    <Link
      to="/tutor/absensi"
      className="inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-3.5 py-2 text-sm font-medium whitespace-nowrap text-primary-foreground shadow-xs transition-colors duration-150 hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring pointer-coarse:min-h-[2.875rem] motion-reduce:transition-none"
    >
      <NotebookPen aria-hidden="true" strokeWidth={1.85} className="size-4" />
      Isi absensi
    </Link>
  );
}

/** Skeleton loading yang mengikuti hierarki 2-tingkat (2 kartu utama + 4 kartu status kompak). */
function DashboardMetricsSkeleton() {
  return (
    <SkeletonRegion label="Memuat ringkasan dashboard…" className="@container flex flex-col gap-2.5 sm:gap-4">
      <div className="grid grid-cols-1 gap-2.5 @xl:grid-cols-2 sm:gap-4">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-xl border border-border bg-surface p-4 shadow-xs sm:p-5">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="mt-2.5 h-7 w-36 sm:mt-3 sm:h-8 sm:w-40" />
            <Skeleton className="mt-2.5 h-3 w-44 sm:mt-3 sm:w-48" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-4 sm:gap-2.5">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex flex-col gap-1.5 rounded-lg border border-border bg-surface px-3 py-2.5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:py-3"
          >
            <Skeleton className="h-3.5 w-16 sm:w-24" />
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
    <div aria-hidden="true" className="mt-2.5 flex h-1.5 w-full overflow-hidden rounded-full bg-surface-muted sm:mt-3.5">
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

/**
 * Item status cepat kompak pada baris kedua hierarki metrik Dashboard Tutor.
 * - Saat `value > 0`: memakai latar, border, ikon, dan angka berwarna sesuai `tone` design system.
 * - Saat `value === 0`: tampil netral (putih + border netral) agar tidak memunculkan warna kosong.
 * - Kontainer sempit (`< @2xl`): grid 2 kolom agar label tetap terbaca tanpa menumpuk.
 * - Kontainer lebar (`≥ @2xl`): 4 kolom sejajar ikon semantik + label + angka + panah.
 */
function StatusMetricTile({
  label,
  value,
  to,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  to: string;
  icon: LucideIcon;
  tone: StatusMetricTone;
}) {
  const isActive = value > 0;
  const toneStyle = STATUS_TILE_TONES[tone];

  return (
    <div
      className={cn(
        'group relative flex min-h-11 flex-col justify-between gap-1.5 rounded-lg border px-3 py-2.5 shadow-xs transition-[border-color,background-color] duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring sm:flex-row sm:items-center sm:gap-3 sm:px-4 sm:py-3 motion-reduce:transition-none',
        isActive
          ? toneStyle.activeCard
          : 'border-border bg-surface hover:border-border-strong hover:bg-surface-muted/40',
      )}
    >
      <dt className="flex min-w-0 items-start gap-1.5 text-xs font-medium leading-snug text-muted sm:items-center sm:gap-2 sm:text-sm">
        <Icon
          aria-hidden="true"
          strokeWidth={1.85}
          className={cn('mt-0.5 size-3.5 shrink-0 sm:mt-0 sm:size-4', isActive ? toneStyle.activeIcon : 'text-muted/70')}
        />
        <Link
          to={to}
          className="break-words text-text/80 transition-colors group-hover:text-text after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none sm:truncate sm:text-text/85"
        >
          {label}
        </Link>
      </dt>
      <dd className={cn('flex shrink-0 items-center gap-1.5 text-lg font-semibold tabular-nums', isActive ? toneStyle.activeValue : 'text-text')}>
        <CountUp value={value} />
        <ChevronRight aria-hidden="true" className="hidden size-4 text-muted/70 transition-transform duration-150 group-hover:translate-x-0.5 sm:block motion-reduce:transition-none" />
      </dd>
    </div>
  );
}

/**
 * Halaman utama Dashboard Tutor:
 * menampilkan ringkasan estimasi honor bersih, total sesi & distribusi status,
 * 4 pintasan status cepat, serta 5 sesi terbaru dengan ikon mapel dinamis.
 */
export function TutorDashboardPage() {
  const user = useCurrentUser();
  const [period, setPeriod] = usePeriodParam();
  const now = useRealtimeDate();
  const summary = useQuery({ queryKey: queryKeys.tutor.dashboard(period), queryFn: () => fetchTutorDashboard(period) });
  const recentFilters = { period, page: 1, page_size: 5 };
  const recent = useQuery({ queryKey: queryKeys.tutor.attendance(recentFilters), queryFn: () => fetchTutorAttendance(recentFilters) });
  const recentItems = recent.data?.items ?? [];
  const panel = useTutorSessionPanel(recentItems, period);
  const downloadSlip = useMutation({
    mutationFn: () => downloadMyPayrollSlip(period),
    onSuccess: ({ blob, fileName }) => saveBlob(blob, fileName),
  });

  return (
    <>
      <PageHeader title="Dashboard" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-page-title-mobile text-balance text-text lg:text-page-title">Halo, {user.full_name}!</h2>
          <p className="mt-0.5 text-sm text-pretty text-muted sm:mt-1">Ringkasan mengajar {formatPeriod(period)}.</p>
        </div>
        <div className="flex items-center gap-2 sm:gap-2.5">
          <div className="min-w-0 flex-1 sm:flex-none">
            <PeriodSelector
              value={period}
              onChange={(next) => {
                downloadSlip.reset();
                setPeriod(next);
              }}
              hideLabel
              fullWidthOnMobile
              compactOnMobile
            />
          </div>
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
                    Lihat sesi <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </InlineAlert>
              )}

              <div className="@container flex flex-col gap-2.5 sm:gap-4">
                {/* Blok Utama: 2 kartu fokus setara (Pendapatan bersih & Total sesi) */}
                <dl className="grid grid-cols-1 gap-2.5 @xl:grid-cols-2 sm:gap-4">
                  <div className="group relative flex flex-col justify-between rounded-xl border border-primary/20 bg-primary-subtle/25 p-4 shadow-xs transition-[border-color,box-shadow] duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring hover:border-primary/35 hover:shadow-sm sm:p-5 motion-reduce:transition-none">
                    <dt className="flex items-center justify-between gap-2 text-sm font-medium text-muted">
                      <span className="flex items-center gap-2">
                        <SectionIconBadge icon={Wallet} tone="primary" />
                        <Link
                          to={`/tutor/honor?period=${period}`}
                          className="text-text/90 after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none"
                        >
                          Pendapatan bersih
                        </Link>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <HelpPopover label="Pendapatan bersih" align="end" className="relative z-10">
                          <p>
                            Estimasi honor bersih setelah potongan admin hanya dari sesi berstatus Disetujui (Valid) pada bulan terpilih.
                          </p>
                          <p>
                            Sesi menunggu validasi, perlu revisi, atau ditolak belum masuk hitungan. Klik kartu untuk membuka Honor Saya.
                          </p>
                        </HelpPopover>
                        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-primary/70 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
                      </span>
                    </dt>
                    <dd className="mt-2 sm:mt-3">
                      <span className="block text-2xl font-semibold tracking-tight text-text tabular-nums sm:text-[1.75rem]">
                        <CountUp
                          value={Number(data.honor.estimated_amount)}
                          format={(value) => formatRupiah(String(value))}
                        />
                      </span>
                      <span className="mt-1.5 block text-meta text-muted sm:mt-2">Estimasi honor sesi valid bulan ini</span>
                      <div className="relative z-10 mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-primary/15 pt-3">
                        <PayrollPaymentBadge
                          status={data.honor.payment_status}
                          paidOn={data.honor.paid_on}
                          variant="caption"
                        />
                        {data.honor.payment_status === 'paid' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<Download aria-hidden="true" className="size-4" />}
                            loading={downloadSlip.isPending}
                            onClick={() => downloadSlip.mutate()}
                          >
                            Unduh slip gaji
                          </Button>
                        )}
                      </div>
                      {downloadSlip.isError && (
                        <div className="relative z-10 mt-3">
                          <InlineAlert tone="danger" title="Gagal mengunduh slip gaji">
                            {toApiError(downloadSlip.error).message}
                          </InlineAlert>
                        </div>
                      )}
                    </dd>
                  </div>

                  <div className="group relative flex flex-col justify-between rounded-xl border border-border bg-surface p-4 shadow-xs transition-[border-color,box-shadow] duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring hover:border-border-strong hover:shadow-sm sm:p-5 motion-reduce:transition-none">
                    <dt className="flex items-center justify-between gap-2 text-sm font-medium text-muted">
                      <span className="flex items-center gap-2">
                        <SectionIconBadge icon={CalendarCheck} tone="info" />
                        <Link
                          to={`/tutor/riwayat?period=${period}`}
                          className="text-text/90 after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none"
                        >
                          Total sesi
                        </Link>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <HelpPopover label="Total sesi" align="end" className="relative z-10">
                          <p>Total seluruh sesi yang sudah Anda input pada bulan terpilih beserta proporsi warna bar status:</p>
                          <ul className="space-y-1">
                            <li className="flex items-center gap-2">
                              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-success" />
                              <span>Hijau: Disetujui (Valid)</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-info" />
                              <span>Biru: Menunggu validasi</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-warning" />
                              <span>Kuning: Perlu revisi</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-danger" />
                              <span>Merah: Ditolak</span>
                            </li>
                          </ul>
                        </HelpPopover>
                        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted/70 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
                      </span>
                    </dt>
                    <dd className="mt-2 sm:mt-3">
                      <span className="block text-2xl font-semibold tracking-tight text-text tabular-nums sm:text-[1.75rem]">
                        <CountUp value={totalSessions} />
                      </span>
                      {totalSessions > 0 ? (
                        <>
                          <span className="mt-1.5 block text-meta text-muted tabular-nums sm:mt-2">
                            {data.status_counts.approved} disetujui · {data.status_counts.pending} menunggu validasi
                          </span>
                          <SessionStatusBar counts={data.status_counts} total={totalSessions} />
                        </>
                      ) : (
                        <span className="mt-1.5 block text-meta text-muted sm:mt-2">Belum ada sesi tercatat bulan ini</span>
                      )}
                    </dd>
                  </div>
                </dl>

                {/* Baris Status Cepat: 2x2 pada kontainer sempit, 4 kolom sejajar mulai @2xl */}
                <dl className="grid grid-cols-2 gap-2 @2xl:grid-cols-4 sm:gap-2.5">
                  <StatusMetricTile
                    label="Disetujui"
                    value={data.status_counts.approved}
                    to={`/tutor/riwayat?period=${period}&status=approved`}
                    icon={CheckCircle2}
                    tone="success"
                  />
                  <StatusMetricTile
                    label="Menunggu validasi"
                    value={data.status_counts.pending}
                    to={`/tutor/riwayat?period=${period}&status=pending`}
                    icon={Clock}
                    tone="info"
                  />
                  <StatusMetricTile
                    label="Perlu revisi"
                    value={data.status_counts.revision_requested}
                    to={`/tutor/riwayat?period=${period}&status=revision_requested`}
                    icon={AlertCircle}
                    tone="warning"
                  />
                  <StatusMetricTile
                    label="Ditolak"
                    value={data.status_counts.rejected}
                    to={`/tutor/riwayat?period=${period}&status=rejected`}
                    icon={XCircle}
                    tone="danger"
                  />
                </dl>
              </div>
            </>
          );
        }}
      </QueryView>

      <Card
        leading={<SectionIconBadge icon={History} tone="neutral" />}
        title="Sesi terbaru"
        help={
          <HelpPopover label="Sesi terbaru">
            <p>Menampilkan hingga 5 sesi terbaru yang Anda catat pada bulan terpilih.</p>
            <p>Klik baris mana saja untuk melihat detail sesi, alasan revisi dari Admin, atau mengirim perbaikan data.</p>
          </HelpPopover>
        }
        description={formatPeriod(period)}
        actions={
          <Link to={`/tutor/riwayat?period=${period}`} className={LINK_CLASS}>
            Lihat riwayat <ArrowRight aria-hidden="true" className="size-4" />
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
                        'group grid min-h-11 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 px-4 py-3.5 text-start transition-colors duration-150 focus-visible:-outline-offset-2 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:gap-x-3 sm:gap-y-0.5 sm:px-5 motion-reduce:transition-none',
                        isActive ? 'bg-primary-subtle/35' : 'hover:bg-surface-muted/60',
                      )}
                    >
                      <SubjectBadge
                        name={item.subject_name}
                        size="md"
                        className="col-start-1 row-start-1 row-end-3 self-start sm:row-end-4 sm:self-center"
                      />
                      <span className="col-start-2 row-start-1 min-w-0 text-sm font-semibold break-words text-text">
                        {item.student_name}
                      </span>
                      <span className="col-start-2 col-end-4 row-start-2 line-clamp-1 text-sm text-muted sm:col-end-3 sm:line-clamp-none sm:break-words">
                        {item.subject_name}
                      </span>
                      <span className="col-start-2 col-end-4 row-start-3 mt-0.5 flex flex-col gap-0.5 pe-6 text-meta text-muted tabular-nums sm:col-end-3 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-1.5 sm:pe-0">
                        <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
                          <span className="font-medium text-primary">{relativeDate}</span>
                          <span aria-hidden="true">·</span>
                          <time dateTime={item.lesson_date}>{formatLessonDate(item.lesson_date)}</time>
                        </span>
                        <span aria-hidden="true" className="hidden sm:inline">
                          ·
                        </span>
                        <span>{formatDuration(item.duration_minutes)}</span>
                      </span>
                      <span className="col-start-3 row-start-1 justify-self-end self-start sm:row-end-4 sm:self-center">
                        <StatusBadge status={item.status} />
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        className={cn(
                          'col-start-3 row-start-3 size-4 shrink-0 justify-self-end self-center text-muted/65 transition-transform duration-150 group-hover:translate-x-0.5 sm:col-start-4 sm:row-start-1 sm:row-end-4 motion-reduce:transition-none',
                          isActive && 'text-primary',
                        )}
                      />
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
