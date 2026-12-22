import { useNotification } from '../../../components/ui/feedback/notification-provider';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Eye, Plus, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import {
  sessionValiditySchema,
  type AdminAttendanceDetail,
  type AdminAttendanceListItem,
} from '@mumtaz/contracts';
import { ValidityBadge, VALIDITY_LABELS } from '../../../components/ui/data-display/status-badge';
import { Button } from '../../../components/ui/actions/button';
import { DataTable, rowNumber } from '../../../components/ui/data-display/data-table';
import { ConfirmDialog } from '../../../components/ui/overlay/dialog';
import { useCanDockWidePanel } from '../../../components/ui/overlay/side-panel';
import { EmptyState, ErrorState, InlineAlert, NoResultsState } from '../../../components/ui/feedback/states';
import { Card, PageHeader } from '../../../components/ui/surfaces/layout-primitives';
import { FilterSelect } from '../../../components/ui/forms/filter-select';
import { PeriodSelector } from '../../../components/ui/forms/period-selector';
import { SearchInput } from '../../../components/ui/forms/search-input';
import { LoadingSwitch, SkeletonDataTable } from '../../../components/ui/feedback/skeleton';
import { toApiError } from '../../../lib/api-error';
import { cn } from '../../../lib/cn';
import { MOBILE_QUERY, useMediaQuery } from '../../../hooks/use-media-query';
import { formatDuration, formatLessonDate, formatLessonTime, formatPeriod, formatShortDate } from '../../../lib/format';
import { usePeriodParam } from '../../../hooks/use-period-param';
import { queryKeys } from '../../../lib/query-keys';
import { useSearchState } from '../../../hooks/use-search-state';
import { deleteAttendance, fetchAdminAttendance, fetchAdminAttendanceOptions, type AttendanceFilters } from '../api';
import { ANALYSIS_POLL_MS } from './analysis-polling';
import { AttendanceDetailDialog } from './attendance-detail-dialog';
import { AttendanceMobileCard } from './attendance-mobile-card';
import { FINDING_LABEL } from './finding-list';
import { SessionFormDialog } from './session-form-dialog';
import { SheetsExportButton, SheetsExportDialog, SheetsExportHistory, useSheetsExport } from './sheets-export';

const PAGE_SIZE = 15;
const FILTER_KEYS = ['validity', 'tutor_id', 'student_id', 'subject_id', 'search'] as const;
const VALIDITY_FILTERS = [...sessionValiditySchema.options, 'unvalidated'] as const;
const TABLE_HEADERS = ['No', 'Tanggal & jam', 'Nama tutor', 'Nama murid', 'Mata pelajaran', 'Durasi', 'Validitas data', 'Temuan', ''];

export function AttendancePage() {
  const queryClient = useQueryClient();
  const notify = useNotification();
  const canDock = useCanDockWidePanel();
  const detailPanelId = useId();
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [period, setPeriod] = usePeriodParam();
  const { values, page, update } = useSearchState(FILTER_KEYS);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [form, setForm] = useState<{ session: AdminAttendanceDetail | null } | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; label: string } | null>(null);
  const exporter = useSheetsExport();
  const options = useQuery({
    queryKey: queryKeys.admin.attendanceOptions,
    queryFn: fetchAdminAttendanceOptions,
    staleTime: 5 * 60_000,
  });

  const scopeKey = `${period}|${values.validity}|${values.tutor_id}|${values.student_id}|${values.subject_id}|${values.search}|${page}`;
  const [prevScopeKey, setPrevScopeKey] = useState(scopeKey);
  if (scopeKey !== prevScopeKey) {
    setPrevScopeKey(scopeKey);
    if (detailId !== null) setDetailId(null);
  }

  const validity = VALIDITY_FILTERS.find((option) => option === values.validity);
  const filters: AttendanceFilters = {
    period,
    page,
    page_size: PAGE_SIZE,
    ...(validity ? { validity } : {}),
    ...(values.tutor_id ? { tutor_id: values.tutor_id } : {}),
    ...(values.student_id ? { student_id: values.student_id } : {}),
    ...(values.subject_id ? { subject_id: values.subject_id } : {}),
    ...(values.search ? { search: values.search } : {}),
  };
  const list = useQuery({
    queryKey: queryKeys.admin.attendance(filters),
    queryFn: () => fetchAdminAttendance(filters),
    placeholderData: keepPreviousData,
    // Hasil validasi AI muncul otomatis setelah analisis selesai.
    refetchInterval: (query) =>
      query.state.data?.items.some((item) => item.anomaly_analysis_status === 'pending') ? ANALYSIS_POLL_MS : false,
  });

  const removal = useMutation({
    mutationFn: (id: string) => deleteAttendance(id),
    onSuccess: (_result, id) => {
      notify({ status: 'success', title: 'Absensi berhasil dihapus' });
      queryClient.removeQueries({ queryKey: queryKeys.admin.attendanceDetail(id) });
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      if (detailId === id) setDetailId(null);
      setDeleting(null);
    },
  });

  const items = list.data?.items ?? [];
  const activeIndex = detailId ? items.findIndex((item) => item.id === detailId) : -1;
  const activeItem = activeIndex >= 0 ? items[activeIndex] : null;
  const prevItem = activeIndex > 0 ? items[activeIndex - 1] : undefined;
  const nextItem = activeIndex >= 0 && activeIndex < items.length - 1 ? items[activeIndex + 1] : undefined;

  /** Di desktop 1280–1535px saat panel detail terbuka berdampingan, kolom sekunder yang sudah tampil di panel detail diringkas agar tabel utama pas tanpa terpotong. */
  const isDockedOpen = canDock && detailId !== null;
  const compactSecondaryCol = isDockedOpen ? 'hidden 2xl:table-cell' : undefined;
  /** Di mobile, saat ada data sesi, tiap sesi tampil sebagai kartu tersendiri dengan jarak jelas di atas kanvas. */
  const hasMobileCards = items.length > 0;

  const openDetail = (id: string, trigger?: HTMLElement | null) => {
    if (trigger) returnFocusRef.current = trigger;
    setDetailId(id);
  };

  const closeDetail = () => {
    setDetailId(null);
    const target = returnFocusRef.current;
    if (canDock && target) {
      requestAnimationFrame(() => {
        if (target.isConnected) target.focus();
      });
    }
  };

  const hasFilters = FILTER_KEYS.some((key) => values[key]);
  const activeFilterCount = (['validity', 'tutor_id', 'student_id', 'subject_id'] as const).filter((key) => values[key]).length;
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterPanelId = useId();
  const resetFilters = () => update({ validity: '', tutor_id: '', student_id: '', subject_id: '', search: '' });
  const sessionLabel = (row: { student_name: string; lesson_date: string }) => `${row.student_name} ${formatLessonDate(row.lesson_date)}`;

  const columns: ColumnDef<AdminAttendanceListItem, unknown>[] = [
    { id: 'no', header: 'No', cell: ({ row }) => <span className="tabular-nums">{rowNumber(row.index, page, PAGE_SIZE)}</span> },
    {
      id: 'lesson_date',
      header: 'Tanggal & jam',
      cell: ({ row }) => (
        <div className="flex flex-wrap items-baseline gap-x-1.5 sm:block">
          <p className="whitespace-nowrap">{formatShortDate(row.original.lesson_date)}</p>
          <p className="whitespace-nowrap text-meta text-muted tabular-nums">{formatLessonTime(row.original.start_time, row.original.end_time)}</p>
        </div>
      ),
    },
    { accessorKey: 'tutor_name', header: 'Nama tutor', cell: ({ row }) => <span className="whitespace-nowrap">{row.original.tutor_name}</span> },
    {
      id: 'student',
      header: 'Nama murid',
      meta: { cardTitle: true },
      cell: ({ row }) => (
        <div className="min-w-0 sm:max-w-44">
          <p className="truncate font-medium text-text sm:font-normal" title={row.original.student_name}>{row.original.student_name}</p>
          <p className="truncate text-meta text-muted" title={`${row.original.grade} · ${row.original.school_name}`}>
            {row.original.grade} · {row.original.school_name}
          </p>
        </div>
      ),
    },
    {
      accessorKey: 'subject_name',
      header: 'Mata pelajaran',
      meta: { headerClassName: compactSecondaryCol, cellClassName: compactSecondaryCol },
      cell: ({ row }) => (
        <p className="line-clamp-2 max-w-44" title={row.original.subject_name}>
          {row.original.subject_name}
        </p>
      ),
    },
    {
      id: 'duration',
      header: 'Durasi',
      meta: { headerClassName: compactSecondaryCol, cellClassName: compactSecondaryCol },
      cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{formatDuration(row.original.duration_minutes)}</span>,
    },
    { id: 'validity', header: 'Validitas data', cell: ({ row }) => <ValidityBadge validity={row.original.validity} /> },
    {
      id: 'findings',
      header: 'Temuan',
      meta: { headerClassName: compactSecondaryCol, cellClassName: compactSecondaryCol },
      cell: ({ row }) => {
        const labels = [...new Set(row.original.findings.filter((f) => f.review_status !== 'superseded').map((f) => FINDING_LABEL[f.finding_type]))];
        return labels.length === 0 ? <span className="text-meta text-muted">—</span> : <p className="line-clamp-2 text-meta text-text sm:max-w-44">{labels.join(', ')}</p>;
      },
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">Aksi</span>,
      meta: { stickyRight: true },
      cell: ({ row }) => {
        const isActive = detailId === row.original.id;
        return (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              variant={isActive ? 'primary' : 'secondary'}
              size="sm"
              icon={<Eye aria-hidden className="size-4" />}
              title="Detail sesi"
              aria-label={`Detail sesi ${sessionLabel(row.original)}`}
              aria-expanded={isActive}
              aria-controls={isActive && canDock ? detailPanelId : undefined}
              onClick={(event) => openDetail(row.original.id, event.currentTarget)}
            >
              Detail
            </Button>
            {row.original.validity === 'rejected' && (
              <Button
                variant="danger-ghost"
                size="icon-sm"
                title="Hapus sesi"
                aria-label={`Hapus sesi ${sessionLabel(row.original)}`}
                onClick={() => setDeleting({ id: row.original.id, label: sessionLabel(row.original) })}
              >
                <Trash2 aria-hidden className="size-4" />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const filterControls = (
    <>
      <FilterSelect
        label="Validitas"
        allLabel="Semua validitas"
        value={values.validity}
        onChange={(next) => update({ validity: next })}
        options={VALIDITY_FILTERS.map((option) => ({ value: option, label: VALIDITY_LABELS[option] }))}
        className="w-full justify-between @lg:w-auto @lg:justify-start"
      />
      <FilterSelect
        label="Tutor"
        allLabel="Semua tutor"
        value={values.tutor_id}
        onChange={(next) => update({ tutor_id: next })}
        options={(options.data?.tutors ?? []).map((o) => ({ value: o.id, label: o.full_name }))}
        className="w-full justify-between @lg:w-auto @lg:justify-start"
      />
      <FilterSelect
        label="Siswa"
        allLabel="Semua siswa"
        value={values.student_id}
        onChange={(next) => update({ student_id: next })}
        options={(options.data?.students ?? []).map((o) => ({ value: o.id, label: o.full_name }))}
        className="w-full justify-between @lg:w-auto @lg:justify-start"
      />
      <FilterSelect
        label="Mapel"
        allLabel="Semua mapel"
        value={values.subject_id}
        onChange={(next) => update({ subject_id: next })}
        options={(options.data?.subjects ?? []).map((o) => ({ value: o.id, label: o.name }))}
        className="w-full justify-between @lg:w-auto @lg:justify-start"
      />
      {hasFilters && (
        <button
          type="button"
          onClick={resetFilters}
          className="col-span-2 inline-flex min-h-8 items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-primary transition-colors duration-150 animate-pop-in hover:bg-primary-subtle @lg:col-span-1 @lg:justify-start pointer-coarse:min-h-11 motion-reduce:animate-none motion-reduce:transition-none"
        >
          <RotateCcw aria-hidden className="size-3.5" />
          Reset filter
        </button>
      )}
    </>
  );

  return (
    <>
      <PageHeader
        title="Data Absensi"
        description={`Sesi ${formatPeriod(period)} berdasarkan tanggal les, divalidasi otomatis oleh AI. Hanya sesi Valid masuk rekap gaji.`}
      />
      <SheetsExportDialog
        exporter={exporter}
        totalSessions={!hasFilters && list.data && exporter.dialog?.period === period ? list.data.total : undefined}
      />

      {/* Toolbar adaptif berbasis @container: tidak pernah bertabrakan baik di mobile, tablet, maupun desktop saat panel detail terbuka. */}
      {isMobile ? (
        // HP: dua baris ringkas (cari + tombol filter; bulan + ekspor + tambah) dan panel filter yang bisa dilipat.
        <div role="search" aria-label="Filter data absensi" className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-2.5 shadow-xs">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <label htmlFor="filter-search" className="sr-only">Cari sesi</label>
              <SearchInput
                id="filter-search"
                value={values.search}
                onChange={(search) => update({ search })}
                placeholder="Cari tutor, siswa, mapel…"
                className="w-full sm:w-full"
              />
            </div>
            <Button
              variant="secondary"
              size="icon"
              aria-label={activeFilterCount > 0 ? `Filter (${activeFilterCount} aktif)` : 'Filter'}
              aria-expanded={filtersOpen}
              aria-controls={filterPanelId}
              onClick={() => setFiltersOpen((open) => !open)}
              className={cn('relative shrink-0', filtersOpen && 'border-primary/50 bg-primary-subtle/40')}
            >
              <SlidersHorizontal aria-hidden className="size-4" />
              {activeFilterCount > 0 && (
                <span aria-hidden className="absolute -end-1.5 -top-1.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-primary-foreground tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <PeriodSelector value={period} onChange={setPeriod} hideLabel fullWidthOnMobile />
            </div>
            <SheetsExportButton exporter={exporter} period={period} iconOnly />
            <Button size="icon" aria-label="Tambah sesi" title="Tambah sesi" onClick={() => setForm({ session: null })} className="shrink-0">
              <Plus aria-hidden className="size-4" />
            </Button>
          </div>
          <div
            id={filterPanelId}
            inert={!filtersOpen}
            className={cn(
              'grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none',
              filtersOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
            )}
          >
            <div className="overflow-hidden">
              <div role="group" aria-label="Filter sesi" className="grid grid-cols-2 gap-2 border-t border-border/70 pt-2">
                {filterControls}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="search"
          aria-label="Filter data absensi"
          className="@container flex flex-col gap-2.5 rounded-xl border border-border bg-surface p-3 shadow-xs sm:gap-3 sm:p-4"
        >
          <div className="flex flex-col gap-2.5 @3xl:flex-row @3xl:items-center">
            <div className="min-w-0 flex-1">
              <label htmlFor="filter-search" className="sr-only">Cari sesi</label>
              <SearchInput
                id="filter-search"
                value={values.search}
                onChange={(search) => update({ search })}
                placeholder="Cari tutor, siswa, mapel, materi"
                className="w-full sm:w-full"
              />
            </div>
            <div className="flex flex-col gap-2 @lg:flex-row @lg:items-center @lg:justify-between @3xl:shrink-0 @3xl:gap-2.5">
              <div className="w-full shrink-0 @lg:w-auto">
                <PeriodSelector value={period} onChange={setPeriod} hideLabel fullWidthOnMobile />
              </div>
              <div className="grid grid-cols-2 gap-2 @lg:flex @lg:shrink-0 @lg:items-center">
                <SheetsExportButton exporter={exporter} period={period} className="w-full @lg:w-auto" />
                <Button icon={<Plus aria-hidden className="size-4" />} onClick={() => setForm({ session: null })} className="w-full @lg:w-auto">
                  Tambah sesi
                </Button>
              </div>
            </div>
          </div>
          <div role="group" aria-label="Filter sesi" className="grid grid-cols-2 gap-2 border-t border-border/70 pt-2.5 @lg:flex @lg:flex-wrap @lg:items-center sm:pt-3">
            <SlidersHorizontal aria-hidden className="me-0.5 hidden size-4 shrink-0 text-muted @lg:block" />
            {filterControls}
          </div>
        </div>
      )}

      <Card
        className={cn(
          'rounded-xl shadow-xs',
          hasMobileCards && 'max-sm:overflow-visible max-sm:border-0 max-sm:bg-transparent max-sm:shadow-none',
        )}
      >
        {list.isError && !list.data ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : (
          <LoadingSwitch loading={!list.data} skeleton={<SkeletonDataTable headers={TABLE_HEADERS} />}>
            {() =>
              list.data && (
                <DataTable
                  caption={`Data absensi ${formatPeriod(period)}`}
                  columns={columns}
                  data={list.data.items}
                  getRowId={(row) => row.id}
                  isFetching={list.isFetching}
                  pagination={{ page, pageSize: PAGE_SIZE, total: list.data.total, onPageChange: (next) => update({ page: String(next) }, { resetPage: false }) }}
                  renderMobileCard={(row) => (
                    <AttendanceMobileCard
                      item={row}
                      isActive={detailId === row.id}
                      panelId={detailId === row.id && canDock ? detailPanelId : undefined}
                      onOpenDetail={(trigger) => openDetail(row.id, trigger)}
                      onDelete={() => setDeleting({ id: row.id, label: sessionLabel(row) })}
                    />
                  )}
                  empty={
                    hasFilters ? (
                      <NoResultsState query={values.search || undefined} onReset={resetFilters} />
                    ) : (
                      <EmptyState
                        title="Belum ada sesi"
                        description={`Belum ada sesi untuk ${formatPeriod(period)}. Sesi muncul di sini setelah tutor mengisi absensi, atau tambahkan manual.`}
                        action={<Button size="sm" icon={<Plus aria-hidden className="size-4" />} onClick={() => setForm({ session: null })}>Tambah sesi</Button>}
                      />
                    )
                  }
                />
              )
            }
          </LoadingSwitch>
        )}
      </Card>

      <SheetsExportHistory exporter={exporter} />

      <AttendanceDetailDialog
        sessionId={detailId}
        summary={activeItem}
        panelId={canDock ? detailPanelId : undefined}
        currentIndex={activeIndex >= 0 ? activeIndex : undefined}
        totalCount={items.length}
        onPrev={prevItem ? () => openDetail(prevItem.id) : undefined}
        onNext={nextItem ? () => openDetail(nextItem.id) : undefined}
        onClose={closeDetail}
        onEdit={(detail) => setForm({ session: detail })}
        onDelete={(detail) => setDeleting({ id: detail.id, label: sessionLabel(detail) })}
      />
      {form && <SessionFormDialog key={form.session?.id ?? 'new'} session={form.session} onClose={() => setForm(null)} />}
      {deleting && (
        <ConfirmDialog
          open
          onClose={() => {
            setDeleting(null);
            removal.reset();
          }}
          onConfirm={() => removal.mutate(deleting.id)}
          title="Hapus sesi?"
          description={`Sesi ${deleting.label} dan temuannya dihapus permanen dari database. Tindakan ini tidak dapat dibatalkan.`}
          confirmLabel="Hapus"
          tone="danger"
          loading={removal.isPending}
        >
          {removal.isError && <InlineAlert tone="danger" title={toApiError(removal.error).message} />}
        </ConfirmDialog>
      )}
    </>
  );
}
