import { useNotification } from '../../../components/ui/feedback/notification-provider';
import { Tab, TabGroup, TabList, TabPanel, TabPanels } from '@headlessui/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, ChevronLeft, ChevronRight, Clock, PencilLine, Trash2, UserRound } from 'lucide-react';
import { useState } from 'react';
import {
  setValidityRequestSchema,
  type AdminAttendanceDetail,
  type AdminAttendanceListItem,
  type SessionValidity,
} from '@mumtaz/contracts';
import { ValidityBadge } from '../../../components/ui/data-display/status-badge';
import { Chip } from '../../../components/ui/data-display/chip';
import { Button } from '../../../components/ui/actions/button';
import { DockedSidePanel, SideDrawer, useCanDockWidePanel } from '../../../components/ui/overlay/side-panel';
import { ErrorState, InlineAlert } from '../../../components/ui/feedback/states';
import { FormField, Textarea } from '../../../components/ui/forms/field';
import { SessionDetailSkeleton } from '../../../components/ui/feedback/skeleton';
import { toApiError } from '../../../lib/api-error';
import { cn } from '../../../lib/cn';
import { formatDuration, formatLessonDate, formatLessonTime, formatTimestamp } from '../../../lib/format';
import { queryKeys } from '../../../lib/query-keys';
import { fetchAdminAttendanceDetail, setAttendanceValidity } from '../api';
import { ANALYSIS_POLL_MS } from './analysis-polling';
import { FINDING_LABEL } from './finding-list';
import { AiText, aiProviderLabel } from '../../shared/ai-reason';

/** Nada latar & batas sangat lembut untuk kartu ringkasan status di atas panel detail. */
function detailHeroTone(validity: SessionValidity | null | undefined): string {
  if (!validity) return 'border-info/20 bg-info-subtle/45';
  if (validity === 'valid') return 'border-success/20 bg-success-subtle/45';
  if (validity === 'needs_revision') return 'border-warning/25 bg-warning-subtle/50';
  return 'border-danger/20 bg-danger-subtle/45';
}

/**
 * Detail sesi Admin dalam 4 section editorial yang bersih & full-width untuk materi/catatan:
 * 1. Ringkasan sesi (status + durasi, mata pelajaran, murid · kelas · sekolah, dan tutor).
 * 2. Strip jadwal (tanggal & jam les) berlatar netral tipis.
 * 3. Pembelajaran full-width (blok materi beraksen sage tipis + catatan belajar lega).
 * 4. Waktu pencatatan simetris di bawah garis pemisah halus.
 */
function SessionDetails({ detail }: { detail: AdminAttendanceDetail }) {
  const validationLabel = !detail.last_review.reviewed_at
    ? 'Validasi'
    : detail.last_review.reviewed_by_user_id
      ? 'Divalidasi oleh admin'
      : 'Divalidasi otomatis';

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label="Ringkasan sesi"
        className={cn('rounded-xl border px-3.5 py-3 sm:px-4 sm:py-3.5', detailHeroTone(detail.validity))}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ValidityBadge validity={detail.validity} />
          <span className="inline-flex items-center gap-1 rounded-full bg-surface/85 px-2.5 py-0.5 text-meta font-medium text-text tabular-nums ring-1 ring-inset ring-border/70">
            <Clock aria-hidden className="size-3 shrink-0 text-muted" />
            {formatDuration(detail.duration_minutes)}
          </span>
        </div>

        <h3 className="mt-2.5 text-[15px] font-semibold leading-snug text-balance [overflow-wrap:anywhere] text-text">
          {detail.subject_name}
        </h3>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-meta leading-relaxed text-pretty text-muted">
          <span className="font-medium text-text/90">{detail.student_name}</span>
          <span aria-hidden>·</span>
          <span>
            {detail.grade} · {detail.school_name}
          </span>
        </p>
        <p className="mt-2 inline-flex items-center gap-1.5 border-t border-black/6 pt-2 text-meta text-muted">
          <UserRound aria-hidden className="size-3.5 shrink-0 text-primary/80" />
          <span>
            Tutor: <span className="font-medium text-text/90">{detail.tutor_name}</span>
          </span>
        </p>
      </section>

      <section aria-label="Jadwal sesi" className="rounded-xl border border-border/75 bg-surface-muted/55 px-3.5 py-3 sm:px-4">
        <dl className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 min-[360px]:gap-x-4">
          <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-meta font-medium text-muted">
              <Calendar aria-hidden className="size-3.5 shrink-0 text-primary/80" />
              Tanggal les
            </dt>
            <dd className="mt-1 text-sm font-medium text-text">
              <time dateTime={detail.lesson_date}>{formatLessonDate(detail.lesson_date)}</time>
            </dd>
          </div>
          <div className="min-w-0 min-[360px]:border-s min-[360px]:border-border/70 min-[360px]:ps-4">
            <dt className="flex items-center gap-1.5 text-meta font-medium text-muted">
              <Clock aria-hidden className="size-3.5 shrink-0 text-primary/80" />
              Jam les
            </dt>
            <dd className="mt-1 text-sm font-medium text-text tabular-nums">
              {formatLessonTime(detail.start_time, detail.end_time)}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-label="Pembelajaran" className="flex flex-col gap-3">
        <div className="rounded-xl border border-primary/15 bg-primary-subtle/35 px-3.5 py-3 sm:px-4">
          <div className="flex items-stretch gap-2.5">
            <span aria-hidden className="my-0.5 w-0.5 shrink-0 rounded-full bg-primary/55" />
            <div className="min-w-0 flex-1">
              <p className="text-meta font-semibold text-primary">Materi pembelajaran</p>
              <p className="mt-1 text-sm font-medium leading-relaxed text-pretty [overflow-wrap:anywhere] text-text">
                {detail.learning_material}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border/80 bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-meta font-semibold text-text">Catatan pembelajaran</p>
          {detail.learning_notes ? (
            <p className="mt-1.5 max-w-[60ch] whitespace-pre-line text-sm leading-relaxed text-pretty [overflow-wrap:anywhere] text-text/90">
              {detail.learning_notes}
            </p>
          ) : (
            <p className="mt-1.5 text-sm text-muted">Belum ada catatan tambahan.</p>
          )}
        </div>
      </section>

      <section aria-label="Waktu pencatatan" className="border-t border-border/75 pt-3.5">
        <dl className="grid grid-cols-1 gap-2.5 text-center text-meta tabular-nums min-[360px]:grid-cols-2 min-[360px]:gap-0">
          <div className="min-w-0 min-[360px]:px-2">
            <dt className="text-muted">Disubmit oleh tutor</dt>
            <dd className="mt-0.5 text-text/80">{formatTimestamp(detail.submitted_at)}</dd>
          </div>
          <div className="min-w-0 min-[360px]:border-s min-[360px]:border-border/60 min-[360px]:px-2">
            <dt className="text-muted">{validationLabel}</dt>
            <dd className="mt-0.5 text-text/80">
              {detail.last_review.reviewed_at ? formatTimestamp(detail.last_review.reviewed_at) : 'Belum divalidasi'}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

function FindingsPanel({ detail, onBusy }: { detail: AdminAttendanceDetail; onBusy: (busy: boolean) => void }) {
  const queryClient = useQueryClient();
  const notify = useNotification();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(detail.last_review.admin_note ?? '');
  const [error, setError] = useState('');
  const findings = detail.findings.filter((item) => item.review_status !== 'superseded');
  const requested = detail.validity === 'needs_revision';
  const mutation = useMutation({
    mutationFn: (message: string) => setAttendanceValidity(detail.id, { validity: 'needs_revision', admin_note: message }),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.admin.attendanceDetail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      void queryClient.invalidateQueries({ queryKey: ['tutor'] });
      setEditing(false);
      notify({ status: 'success', title: 'Permintaan revisi tersimpan', description: 'Pesan tersedia di riwayat tutor.' });
    },
    onSettled: () => onBusy(false),
  });
  return (
    <div className="flex flex-col gap-4">
      {findings.length === 0 ? (
        <div className="rounded-xl border border-border/75 bg-surface-muted/45 px-4 py-8 text-center">
          <p className="text-sm text-muted">Tidak ada temuan anomali.</p>
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {findings.map((finding) => {
              const isDuplicate = finding.finding_type === 'suspected_duplicate';
              return (
                <li
                  key={finding.id}
                  className={cn(
                    'flex flex-col gap-2 rounded-xl border px-3.5 py-3 text-sm sm:px-4 sm:py-3.5',
                    isDuplicate ? 'border-danger/20 bg-danger-subtle/45' : 'border-warning/25 bg-warning-subtle/50',
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={cn('font-semibold', isDuplicate ? 'text-danger-strong' : 'text-warning-strong')}>
                      {FINDING_LABEL[finding.finding_type]}
                    </span>
                  </div>
                  <p className="leading-relaxed text-pretty text-text">
                    <AiText text={finding.reason} />
                  </p>
                  {finding.evidence_summary && (
                    <p className="rounded-lg bg-surface/75 px-3 py-2 text-meta leading-relaxed text-muted">
                      <span className="font-medium text-text">Bukti: </span>
                      <AiText text={finding.evidence_summary} />
                    </p>
                  )}
                  <p className="text-meta text-muted">{aiProviderLabel(finding.provider, finding.model)}</p>
                </li>
              );
            })}
          </ul>
          {requested && detail.last_review.admin_note && (
            <div className="rounded-xl border border-border/80 bg-surface-muted/55 px-3.5 py-3 text-sm">
              <p className="text-meta font-semibold text-text">Pesan untuk tutor</p>
              <p className="mt-1 whitespace-pre-line leading-relaxed text-pretty text-muted">{detail.last_review.admin_note}</p>
            </div>
          )}
          {editing ? (
            <form
              className="flex flex-col gap-3 rounded-xl border border-border/80 bg-surface-muted/55 p-3.5 sm:p-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (mutation.isPending) return;
                const message = note.trim();
                const parsed = setValidityRequestSchema.safeParse({ validity: 'needs_revision', admin_note: message });
                if (!message || !parsed.success) {
                  setError(!message ? 'Tuliskan apa yang perlu diperbaiki tutor.' : 'Pesan terlalu panjang. Maksimal 5.000 karakter.');
                  return;
                }
                setError('');
                onBusy(true);
                mutation.mutate(message);
              }}
            >
              <FormField
                id="revision-message"
                label="Pesan untuk tutor"
                required
                hint="Jelaskan data yang perlu diperbaiki. Pesan tampil di Riwayat Mengajar tutor."
              >
                <Textarea
                  id="revision-message"
                  autoFocus
                  rows={3}
                  maxLength={5000}
                  value={note}
                  disabled={mutation.isPending}
                  aria-invalid={!!error}
                  aria-describedby="revision-message-hint revision-message-error"
                  onChange={(event) => {
                    setNote(event.target.value);
                    setError('');
                  }}
                />
              </FormField>
              <p id="revision-message-error" role={error ? 'alert' : undefined} className="text-sm text-danger">
                {error}
              </p>
              {mutation.isError && <InlineAlert tone="danger" title={toApiError(mutation.error).message} />}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="secondary" disabled={mutation.isPending} onClick={() => setEditing(false)} className="w-full sm:w-auto">
                  Batal
                </Button>
                <Button type="submit" loading={mutation.isPending} className="w-full sm:w-auto">
                  Kirim permintaan revisi
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col gap-3 rounded-xl border border-border/75 bg-surface px-3.5 py-3">
              <p className="text-sm text-pretty text-muted">Minta tutor memperbaiki atau mengonfirmasi data sesi.</p>
              <Button
                onClick={() => {
                  mutation.reset();
                  setEditing(true);
                }}
                className="w-full"
              >
                {requested ? 'Ubah pesan revisi' : 'Minta revisi'}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export interface AttendanceDetailDialogProps {
  sessionId: string | null;
  /** Ringkasan baris aktif untuk subjudul instan sebelum query detail selesai. */
  summary?: Pick<AdminAttendanceListItem, 'lesson_date' | 'student_name'> | null | undefined;
  /** ID HTML untuk `aria-controls` dari tombol pemicu di desktop. */
  panelId?: string | undefined;
  /** Indeks 0-based sesi aktif pada halaman daftar saat ini. */
  currentIndex?: number | undefined;
  /** Total sesi pada halaman daftar saat ini. */
  totalCount?: number | undefined;
  onPrev?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
  onClose: () => void;
  onEdit: (detail: AdminAttendanceDetail) => void;
  onDelete: (detail: AdminAttendanceDetail) => void;
}

/**
 * Panel samping Detail sesi Admin — pola persis seperti panel Detail sesi Tutor:
 * - Desktop lega (`≥ 1280px`): `DockedSidePanel` non-blocking di slot kanan `AppShell` sehingga Admin
 *   bebas berpindah antar baris absensi tanpa buka-tutup modal maupun menjepit tabel.
 * - Mobile/Tablet/Laptop ringkas (`< 1280px`): `SideDrawer` geser dari tepi kanan (`role="dialog"`).
 * - Tab `Detail sesi` / `Temuan anomali` tersemat statis di sub-header sehingga tidak pernah menimpa isi saat di-scroll.
 */
export function AttendanceDetailDialog({
  sessionId,
  summary,
  panelId,
  currentIndex,
  totalCount,
  onPrev,
  onNext,
  onClose,
  onEdit,
  onDelete,
}: AttendanceDetailDialogProps) {
  const canDock = useCanDockWidePanel();
  const [tab, setTab] = useState(0);
  const [busy, setBusy] = useState(false);
  const [previousId, setPreviousId] = useState(sessionId);
  const [generation, setGeneration] = useState(0);
  if (previousId !== sessionId) {
    setPreviousId(sessionId);
    if (sessionId !== null) {
      setTab(0);
      setGeneration(generation + 1);
    }
  }
  const detail = useQuery({
    queryKey: queryKeys.admin.attendanceDetail(sessionId ?? ''),
    queryFn: () => fetchAdminAttendanceDetail(sessionId ?? ''),
    enabled: sessionId !== null,
    placeholderData: (previous) => (sessionId === null ? previous : undefined),
    refetchInterval: (query) => (sessionId !== null && query.state.data?.anomaly_analysis_status === 'pending' ? ANALYSIS_POLL_MS : false),
  });
  const open = sessionId !== null;
  const data = detail.data;
  const count = data?.findings.filter((item) => item.review_status !== 'superseded').length ?? 0;

  const headerDate = data?.lesson_date ?? summary?.lesson_date;
  const headerStudent = data?.student_name ?? summary?.student_name;
  const description = headerDate && headerStudent ? `${formatLessonDate(headerDate)} · ${headerStudent}` : undefined;

  const showActions = Boolean(data && tab === 0);
  const showNavigation = typeof currentIndex === 'number' && typeof totalCount === 'number' && totalCount > 1;

  const handleClose = () => {
    if (!busy) onClose();
  };

  const body = !data ? (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
      {detail.isError ? (
        <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
      ) : (
        <SessionDetailSkeleton />
      )}
    </div>
  ) : (
    <TabGroup selectedIndex={tab} onChange={setTab} key={`${data.id}-${generation}`} className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-border/75 bg-surface px-5 py-2.5">
        <TabList aria-label="Informasi sesi" className="flex gap-1 rounded-lg bg-surface-muted p-1">
          {['Detail sesi', 'Temuan anomali'].map((label, index) => (
            <Tab
              key={label}
              className="flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-medium text-muted transition-[background-color,color,box-shadow] duration-150 ease-out motion-reduce:transition-none data-selected:bg-surface data-selected:text-text data-selected:shadow-xs"
            >
              {label}
              {index === 1 && count > 0 && (
                <Chip variant="caption" color="yellow">
                  {count}
                </Chip>
              )}
            </Tab>
          ))}
        </TabList>
      </div>
      <TabPanels className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
        <TabPanel unmount={false} className="data-selected:animate-fade-up motion-reduce:animate-none">
          <SessionDetails detail={data} />
        </TabPanel>
        <TabPanel unmount={false} className="data-selected:animate-fade-up motion-reduce:animate-none">
          <FindingsPanel detail={data} onBusy={setBusy} />
        </TabPanel>
      </TabPanels>
    </TabGroup>
  );

  const footer =
    showActions || showNavigation ? (
      <div className="flex flex-col gap-2.5">
        {showActions && data && (
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="danger-ghost"
              size="sm"
              disabled={busy}
              icon={<Trash2 aria-hidden className="size-4" />}
              onClick={() => onDelete(data)}
            >
              Hapus
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              icon={<PencilLine aria-hidden className="size-4" />}
              onClick={() => onEdit(data)}
            >
              Ubah data
            </Button>
          </div>
        )}
        {showNavigation && (
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!onPrev || busy}
              icon={<ChevronLeft aria-hidden className="size-4" />}
              onClick={onPrev}
            >
              Sebelumnya
            </Button>
            <span className="shrink-0 text-meta text-muted tabular-nums">
              {currentIndex + 1} / {totalCount}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={!onNext || busy}
              onClick={onNext}
            >
              Berikutnya
              <ChevronRight aria-hidden className="size-4" />
            </Button>
          </div>
        )}
      </div>
    ) : undefined;

  if (canDock) {
    return open ? (
      <DockedSidePanel
        id={panelId}
        title="Detail sesi"
        description={description}
        closeLabel="Tutup"
        closeDisabled={busy}
        bodyScrollable={false}
        onClose={handleClose}
        footer={footer}
      >
        {body}
      </DockedSidePanel>
    ) : null;
  }

  return (
    <SideDrawer
      open={open}
      title="Detail sesi"
      description={description}
      closeLabel="Tutup"
      closeDisabled={busy}
      bodyScrollable={false}
      onClose={handleClose}
      footer={footer}
    >
      {body}
    </SideDrawer>
  );
}
