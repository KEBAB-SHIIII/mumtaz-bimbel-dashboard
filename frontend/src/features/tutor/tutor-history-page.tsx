import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ChevronRight, Eye, PencilLine, RotateCcw } from 'lucide-react';
import { Link } from 'react-router';
import { sessionStatusSchema, type TutorSession } from '@mumtaz/contracts';
import { Button } from '../../components/ui/actions/button';
import { DataTable } from '../../components/ui/data-display/data-table';
import { SESSION_STATUS_LABELS, ValidityBadge } from '../../components/ui/data-display/status-badge';
import { LoadingSwitch, SkeletonDataTable } from '../../components/ui/feedback/skeleton';
import { EmptyState, ErrorState, NoResultsState } from '../../components/ui/feedback/states';
import { FilterSelect } from '../../components/ui/forms/filter-select';
import { PeriodSelector } from '../../components/ui/forms/period-selector';
import { HelpPopover } from '../../components/ui/overlay/help-popover';
import { Card, PageHeader } from '../../components/ui/surfaces/layout-primitives';
import { usePeriodParam } from '../../hooks/use-period-param';
import { useRealtimeDate } from '../../hooks/use-realtime-date';
import { useSearchState } from '../../hooks/use-search-state';
import { formatDuration, formatLessonDate, formatPeriod, formatRelativeLessonDate, formatShortDate } from '../../lib/format';
import { queryKeys } from '../../lib/query-keys';
import { SubjectBadge } from '../shared/subject-icon';
import { fetchAttendanceOptions, fetchTutorAttendance } from './api';
import { TutorSessionDialog, useTutorSessionPanel } from './tutor-session-dialog';

const PAGE_SIZE = 20;

/**
 * Proporsi lebar tetap untuk kolom tabel Riwayat Mengajar (dipakai bersama `table-fixed`).
 * Kolom `Materi` sengaja tidak dikunci persentasenya agar menampung sisa lebar secara merata,
 * sehingga tata letak kolom identik di setiap bulan terlepas dari panjang teks isi sel.
 */
const HISTORY_COLUMN_WIDTHS = {
  date: 'w-[12%]',
  student: 'w-[12%]',
  grade: 'w-[8%]',
  subject: 'w-[18%]',
  duration: 'w-[10%]',
  validity: 'w-[12%]',
  actions: 'w-30',
} as const;

/** Sel tabel/kartu mobile untuk mata pelajaran lengkap dengan badge ikon dinamis. */
function SubjectCell({ name }: { name: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <SubjectBadge name={name} size="sm" />
      <span className="min-w-0 line-clamp-2 break-words" title={name}>
        {name}
      </span>
    </div>
  );
}

/**
 * Kartu mobile ringkas: mapel + status di atas, siswa · tanggal · durasi, lalu materi satu baris.
 * Seluruh kartu bisa diketuk untuk membuka detail (atau form revisi bila status perlu revisi).
 */
function HistoryMobileCard({
  session,
  active,
  panelId,
  onOpen,
}: {
  session: TutorSession;
  active: boolean;
  panelId: string | undefined;
  onOpen: (target: HTMLElement) => void;
}) {
  const needsRevision = session.status === 'revision_requested';
  return (
    <button
      type="button"
      onClick={(event) => onOpen(event.currentTarget)}
      aria-label={`${needsRevision ? 'Revisi' : 'Detail'} sesi ${session.student_name} ${formatLessonDate(session.lesson_date)}`}
      aria-expanded={active}
      aria-controls={active ? panelId : undefined}
      className="flex w-full items-start gap-3 rounded-xl border border-border/80 bg-surface px-3.5 py-3 text-start shadow-xs transition-colors duration-150 hover:bg-surface-muted/50 motion-reduce:transition-none"
    >
      <SubjectBadge name={session.subject_name} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 text-sm font-semibold leading-snug break-words text-text">{session.subject_name}</h3>
          <span className="shrink-0">
            <ValidityBadge validity={session.validity} variant="caption" />
          </span>
        </div>
        {/* Tiap potongan tidak terputus di tengah; tahun tidak ditulis karena sudah ada di pemilih periode. */}
        <p className="mt-0.5 text-meta leading-relaxed text-muted">
          <span className="whitespace-nowrap">
            {session.student_name} · {session.grade}
          </span>
          {' · '}
          <time dateTime={session.lesson_date} className="whitespace-nowrap">
            {formatShortDate(session.lesson_date).replace(/ \d{4}$/, '')}
          </time>
          {' · '}
          <span className="whitespace-nowrap tabular-nums">{formatDuration(session.duration_minutes)}</span>
        </p>
        <p className="mt-1.5 line-clamp-1 text-sm text-text/80" title={session.learning_material}>
          {session.learning_material}
        </p>
        {needsRevision && (
          <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-primary-subtle px-3 py-1 text-meta font-semibold text-primary">
            <PencilLine aria-hidden="true" strokeWidth={1.85} className="size-3.5" />
            Revisi sesi
          </span>
        )}
      </div>
      {!needsRevision && <ChevronRight aria-hidden="true" className="size-4 shrink-0 self-center text-muted/70" />}
    </button>
  );
}

/** Riwayat Mengajar — hanya sesi milik tutor login (difilter backend dari session). */
export function TutorHistoryPage() {
  const [period, setPeriod] = usePeriodParam();
  const { values, page, update } = useSearchState(['status', 'student_id'] as const);
  const now = useRealtimeDate();
  const status = sessionStatusSchema.safeParse(values.status).data;
  const filters = { period, status, student_id: values.student_id || undefined, page, page_size: PAGE_SIZE };

  const list = useQuery({
    queryKey: queryKeys.tutor.attendance(filters),
    queryFn: () => fetchTutorAttendance(filters),
    placeholderData: keepPreviousData,
  });
  const options = useQuery({
    queryKey: queryKeys.tutor.attendanceOptions,
    queryFn: fetchAttendanceOptions,
    staleTime: 5 * 60_000,
  });
  const studentOptions = (options.data?.students ?? []).map((student) => [student.id, student.full_name] as const);
  const items = list.data?.items ?? [];
  const scopeKey = `${period}|${status ?? ''}|${values.student_id}|${page}`;
  const panel = useTutorSessionPanel(items, scopeKey);

  const columns: ColumnDef<TutorSession, unknown>[] = [
    {
      id: 'date',
      header: 'Tanggal les',
      meta: { headerClassName: HISTORY_COLUMN_WIDTHS.date },
      cell: ({ row }) => (
        <div className="flex flex-wrap items-baseline gap-x-1.5 whitespace-nowrap sm:block">
          <time dateTime={row.original.lesson_date} className="font-medium text-text tabular-nums sm:block">
            {formatShortDate(row.original.lesson_date)}
          </time>
          <span aria-hidden="true" className="text-meta text-muted sm:hidden">·</span>
          <span className="text-meta text-muted sm:block">{formatRelativeLessonDate(row.original.lesson_date, now)}</span>
        </div>
      ),
    },
    {
      accessorKey: 'student_name',
      header: 'Siswa',
      meta: { cardTitle: true, headerClassName: HISTORY_COLUMN_WIDTHS.student },
      cell: ({ row }) => (
        <span className="line-clamp-2 break-words" title={row.original.student_name}>
          {row.original.student_name}
        </span>
      ),
    },
    {
      accessorKey: 'grade',
      header: 'Kelas',
      meta: { headerClassName: HISTORY_COLUMN_WIDTHS.grade },
      cell: ({ row }) => <span className="whitespace-nowrap">{row.original.grade}</span>,
    },
    {
      accessorKey: 'subject_name',
      header: 'Mata pelajaran',
      meta: { headerClassName: HISTORY_COLUMN_WIDTHS.subject },
      cell: ({ row }) => <SubjectCell name={row.original.subject_name} />,
    },
    {
      id: 'duration',
      header: 'Durasi',
      meta: { headerClassName: HISTORY_COLUMN_WIDTHS.duration },
      cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{formatDuration(row.original.duration_minutes)}</span>,
    },
    {
      id: 'validity',
      header: 'Validitas data',
      meta: { headerClassName: HISTORY_COLUMN_WIDTHS.validity },
      cell: ({ row }) => <ValidityBadge validity={row.original.validity} />,
    },
    {
      id: 'material',
      header: 'Materi',
      cell: ({ row }) => (
        <p className="line-clamp-2 break-words" title={row.original.learning_material}>
          {row.original.learning_material}
        </p>
      ),
    },
    {
      id: 'actions',
      meta: { stickyRight: true, headerClassName: HISTORY_COLUMN_WIDTHS.actions, cellClassName: 'text-end' },
      header: () => <span className="sr-only">Aksi</span>,
      cell: ({ row }) => {
        const needsRevision = row.original.status === 'revision_requested';
        const isActive = panel.selected?.id === row.original.id;
        return (
          <div className="flex justify-end">
            <Button
              variant={isActive || needsRevision ? 'primary' : 'secondary'}
              size="sm"
              title={needsRevision ? 'Revisi sesi' : 'Detail sesi'}
              icon={
                needsRevision
                  ? <PencilLine aria-hidden="true" strokeWidth={1.85} className="size-4" />
                  : <Eye aria-hidden="true" strokeWidth={1.85} className="size-4" />
              }
              aria-label={`${needsRevision ? 'Revisi' : 'Detail'} sesi ${row.original.student_name} ${formatLessonDate(row.original.lesson_date)}`}
              aria-expanded={isActive}
              aria-controls={isActive ? panel.panelId : undefined}
              onClick={(event) => panel.openSession(row.original, event.currentTarget)}
            >
              {needsRevision ? 'Revisi' : 'Detail'}
            </Button>
          </div>
        );
      },
    },
  ];

  const hasFilters = Boolean(values.status || values.student_id);

  return (
    <>
      <PageHeader title="Riwayat Mengajar" description={`Sesi Anda pada ${formatPeriod(period)} (berdasarkan tanggal les).`} />

      <Card>
        <search
          role="search"
          aria-label="Filter riwayat mengajar"
          className="flex flex-col gap-2.5 border-b border-border bg-surface-muted/40 p-3.5 sm:px-5 sm:py-3 lg:flex-row lg:flex-wrap lg:items-center lg:gap-3"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1 sm:flex-none">
                <PeriodSelector value={period} onChange={setPeriod} hideLabel fullWidthOnMobile />
              </div>
              <HelpPopover label="Status dan filter riwayat" title="Periode & arti status" align="end">
                <p>Periode mengikuti tanggal les berlangsung, bukan tanggal Anda mengisi form.</p>
                <ul className="space-y-1">
                  <li>
                    <strong className="font-semibold text-text">Valid</strong>: disetujui dan masuk hitungan honor.
                  </li>
                  <li>
                    <strong className="font-semibold text-text">Menunggu validasi</strong>: sedang diperiksa.
                  </li>
                  <li>
                    <strong className="font-semibold text-text">Perlu revisi</strong>: perbaiki lewat tombol Revisi pada baris sesi.
                  </li>
                  <li>
                    <strong className="font-semibold text-text">Ditolak</strong>: tidak memenuhi validasi dan tidak masuk honor.
                  </li>
                </ul>
              </HelpPopover>
            </div>
            <div role="group" aria-label="Filter sesi" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <FilterSelect
                label="Status"
                allLabel="Semua status"
                value={values.status}
                onChange={(next) => update({ status: next })}
                options={sessionStatusSchema.options.map((option) => ({ value: option, label: SESSION_STATUS_LABELS[option] }))}
                className="w-full justify-between sm:w-auto sm:justify-start"
              />
              <FilterSelect
                label="Siswa"
                allLabel="Semua siswa"
                value={values.student_id}
                onChange={(next) => update({ student_id: next })}
                options={studentOptions.map(([id, name]) => ({ value: id, label: name }))}
                className="w-full justify-between sm:w-auto sm:justify-start"
              />
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => update({ status: '', student_id: '' })}
                  className="col-span-2 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border border-primary/25 bg-primary-subtle/50 px-3 py-1.5 text-sm font-medium text-primary transition-colors duration-150 animate-pop-in hover:bg-primary-subtle sm:col-span-1 sm:min-h-8 sm:rounded-full sm:border-0 sm:bg-transparent sm:px-2.5 pointer-coarse:min-h-11 motion-reduce:animate-none motion-reduce:transition-none"
                >
                  <RotateCcw aria-hidden="true" strokeWidth={1.85} className="size-3.5" />
                  Reset filter
                </button>
              )}
            </div>
          </div>

        </search>

        {list.isError && !list.data ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : (
          <LoadingSwitch
            loading={!list.data}
            skeleton={<SkeletonDataTable headers={['Tanggal les', 'Siswa', 'Kelas', 'Mata pelajaran', 'Durasi', 'Validitas data', 'Materi', '']} />}
          >
            {() =>
              list.data && (
                <DataTable
                  caption={`Riwayat mengajar ${formatPeriod(period)}`}
                  columns={columns}
                  data={list.data.items}
                  getRowId={(row) => row.id}
                  isFetching={list.isFetching}
                  tableClassName="table-fixed min-w-[60rem]"
                  mobileContainerClassName="bg-surface-muted/50 p-3"
                  renderMobileCard={(session) => (
                    <HistoryMobileCard
                      session={session}
                      active={panel.selected?.id === session.id}
                      panelId={panel.panelId}
                      onOpen={(target) => panel.openSession(session, target)}
                    />
                  )}
                  pagination={{
                    page,
                    pageSize: PAGE_SIZE,
                    total: list.data.total,
                    onPageChange: (next) => update({ page: String(next) }, { resetPage: false }),
                  }}
                  empty={
                    hasFilters ? (
                      <NoResultsState onReset={() => update({ status: '', student_id: '' })} />
                    ) : (
                      <EmptyState
                        title="Belum ada sesi"
                        description={`Belum ada sesi pada ${formatPeriod(period)}.`}
                        action={
                          <Link
                            to="/tutor/absensi"
                            className="inline-flex min-h-9 items-center gap-2 rounded-md bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground shadow-xs transition-colors duration-150 hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring pointer-coarse:min-h-11 motion-reduce:transition-none"
                          >
                            Isi Form Absensi
                          </Link>
                        }
                      />
                    )
                  }
                />
              )
            }
          </LoadingSwitch>
        )}
      </Card>

      <TutorSessionDialog {...panel.dialogProps} />
    </>
  );
}
