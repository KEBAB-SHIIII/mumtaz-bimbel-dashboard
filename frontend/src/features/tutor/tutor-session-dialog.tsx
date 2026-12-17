import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Calendar, ChevronLeft, ChevronRight, Clock, NotebookPen, PencilLine, Send } from 'lucide-react';
import { useEffect, useId, useRef, useState, type MutableRefObject } from 'react';
import { useForm } from 'react-hook-form';
import {
  reviseAttendanceRequestSchema,
  type ReviseAttendanceRequest,
  type SessionValidity,
  type TutorSession,
} from '@mumtaz/contracts';
import { Button } from '../../components/ui/actions/button';
import { ValidityBadge } from '../../components/ui/data-display/status-badge';
import { useNotification } from '../../components/ui/feedback/notification-provider';
import { SessionDetailSkeleton } from '../../components/ui/feedback/skeleton';
import { ErrorState, InlineAlert } from '../../components/ui/feedback/states';
import { ConfirmDialog } from '../../components/ui/overlay/dialog';
import { DockedSidePanel, SideDrawer, useIsDesktop } from '../../components/ui/overlay/side-panel';
import { toApiError } from '../../lib/api-error';
import { cn } from '../../lib/cn';
import { formatDuration, formatLessonDate, formatLessonTime, formatTimestamp } from '../../lib/format';
import { applyServerErrors, hasFieldErrors, validateWith } from '../../lib/form';
import { queryKeys } from '../../lib/query-keys';
import { useCurrentUser } from '../auth/session';
import { AiText } from '../shared/ai-reason';
import {
  ATTENDANCE_SERVER_FIELDS,
  AttendanceFields,
  TutorNameField,
  attendanceValuesOf,
  toEditablePayload,
  type AttendanceFormValues,
} from '../shared/attendance-fields';
import { SubjectIcon } from '../shared/subject-icon';
import { fetchAttendanceOptions, reviseAttendance } from './api';

export interface TutorSessionEditState {
  editing: boolean;
  dirty: boolean;
  submitting: boolean;
}

export interface TutorSessionDialogProps {
  session: TutorSession | null;
  onClose: () => void;
  /** ID HTML opsional untuk dihubungkan lewat `aria-controls` dari pemicu desktop. */
  panelId?: string | undefined;
  /** Indeks 0-based sesi aktif pada daftar saat ini (opsional untuk navigasi Prev/Next). */
  currentIndex?: number | undefined;
  /** Jumlah total sesi pada daftar saat ini. */
  totalCount?: number | undefined;
  onPrev?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
  /** Target sesi yang menunggu konfirmasi buang perubahan saat form revisi dirty. */
  pendingSession?: TutorSession | null | undefined;
  /** Menyelesaikan perpindahan sesi tertunda (`true` = buang perubahan & pindah, `false` = lanjutkan edit). */
  onResolvePendingSession?: ((discard: boolean) => void) | undefined;
  /** Ref sinkron status edit/dirty/submitting ke hook pemilih sesi. */
  editStateRef?: MutableRefObject<TutorSessionEditState> | undefined;
}

/**
 * Mengelola state pemilihan sesi, navigasi Sebelumnya/Berikutnya, auto-close & reset state saat
 * periode/filter/halaman berubah (`scopeKey`), penjagaan perpindahan baris saat form revisi dirty,
 * dan pemulihan fokus di desktop.
 */
export function useTutorSessionPanel(items: TutorSession[], scopeKey?: string) {
  const isDesktop = useIsDesktop();
  const panelId = useId();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingSwitchId, setPendingSwitchId] = useState<string | null>(null);
  const [prevScopeKey, setPrevScopeKey] = useState(scopeKey);
  const editStateRef = useRef<TutorSessionEditState>({ editing: false, dirty: false, submitting: false });
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const pendingTriggerRef = useRef<HTMLElement | null>(null);

  // Reset seleksi saat konteks daftar (periode, filter, halaman) berubah agar panel tidak ghost-reopen saat kembali.
  if (scopeKey !== prevScopeKey) {
    setPrevScopeKey(scopeKey);
    if (selectedId !== null) setSelectedId(null);
    if (pendingSwitchId !== null) setPendingSwitchId(null);
  }

  // Turunkan sesi aktif langsung dari daftar terbaru agar otomatis tertutup bila item sudah tidak ada.
  const selectedIndex = selectedId ? items.findIndex((item) => item.id === selectedId) : -1;
  const selected = selectedIndex >= 0 ? (items[selectedIndex] ?? null) : null;
  const pendingSession = pendingSwitchId ? (items.find((item) => item.id === pendingSwitchId) ?? null) : null;

  const prevItem = selectedIndex > 0 ? items[selectedIndex - 1] : undefined;
  const nextItem = selectedIndex >= 0 && selectedIndex < items.length - 1 ? items[selectedIndex + 1] : undefined;

  function openSession(session: TutorSession, trigger?: HTMLElement | null) {
    if (editStateRef.current.submitting) return;
    if (session.id === selected?.id) return;

    if (editStateRef.current.editing && editStateRef.current.dirty) {
      pendingTriggerRef.current = trigger ?? null;
      setPendingSwitchId(session.id);
      return;
    }

    if (trigger) returnFocusRef.current = trigger;
    setPendingSwitchId(null);
    setSelectedId(session.id);
  }

  function resolvePendingSession(discard: boolean) {
    if (discard && pendingSwitchId) {
      if (pendingTriggerRef.current) {
        returnFocusRef.current = pendingTriggerRef.current;
      }
      setSelectedId(pendingSwitchId);
    }
    pendingTriggerRef.current = null;
    setPendingSwitchId(null);
  }

  function closePanel() {
    setPendingSwitchId(null);
    pendingTriggerRef.current = null;
    setSelectedId(null);
    // Tunda ke frame berikutnya agar pemulihan fokus tidak kalah dengan cleanup ConfirmDialog Headless UI.
    const target = returnFocusRef.current;
    if (isDesktop && target) {
      requestAnimationFrame(() => {
        if (target.isConnected) target.focus();
      });
    }
  }

  const dialogProps: TutorSessionDialogProps = {
    session: selected,
    onClose: closePanel,
    panelId,
    currentIndex: selectedIndex >= 0 ? selectedIndex : undefined,
    totalCount: items.length,
    onPrev: prevItem ? () => openSession(prevItem) : undefined,
    onNext: nextItem ? () => openSession(nextItem) : undefined,
    pendingSession,
    onResolvePendingSession: resolvePendingSession,
    editStateRef,
  };

  return {
    selected,
    selectedIndex,
    /** Hanya terekspos di desktop (saat `DockedSidePanel` me-render `id={panelId}`) agar tidak ada `aria-controls` menggantung di mobile. */
    panelId: isDesktop ? panelId : undefined,
    openSession,
    closePanel,
    dialogProps,
  };
}

/** Nada latar & batas sangat lembut untuk kartu ringkasan status di bagian atas panel detail. */
function sessionHeroTone(validity: SessionValidity | null | undefined, revised: boolean): string {
  if (revised || !validity) return 'border-info/20 bg-info-subtle/45';
  if (validity === 'valid') return 'border-success/20 bg-success-subtle/45';
  if (validity === 'needs_revision') return 'border-warning/25 bg-warning-subtle/50';
  return 'border-danger/20 bg-danger-subtle/45';
}

/** Peringatan alasan validitas / pesan Admin saat sesi perlu revisi atau ditolak. */
function SessionFeedbackAlert({ session }: { session: TutorSession }) {
  return (
    <InlineAlert
      tone={session.status === 'rejected' ? 'danger' : 'warning'}
      title={session.status === 'rejected' ? 'Alasan penolakan' : 'Yang perlu diperbaiki'}
    >
      {session.validity_reason && (
        <p>
          <AiText text={session.validity_reason} />
        </p>
      )}
      {session.admin_note && (
        <p className={cn('whitespace-pre-line', session.validity_reason && 'mt-2 border-t border-current/10 pt-2')}>
          <span className="font-medium text-text">Pesan Admin: </span>
          {session.admin_note}
        </p>
      )}
    </InlineAlert>
  );
}

/**
 * Tampilan baca detail sesi Tutor dalam 4 lapisan editorial:
 * 1. Fokus sesi (status validitas + durasi, ikon mapel dinamis, identitas murid) berlatar warna status lembut.
 * 2. Strip jadwal (tanggal & jam les) berlatar netral tipis, 2 kolom responsif (1 kolom di < 360px).
 * 3. Isi pembelajaran full-width (blok materi & catatan pembelajaran dengan header berikon rapi).
 * 4. Jejak validasi tenang di bawah garis pemisah halus.
 */
function TutorSessionDetailBody({
  session,
  revised,
  showFeedbackAlert,
}: {
  session: TutorSession;
  revised: boolean;
  showFeedbackAlert: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      {/* 1. Fokus Sesi: status, durasi, ikon & nama mata pelajaran, dan identitas murid */}
      <section
        aria-label="Ringkasan sesi"
        className={cn('rounded-xl border px-3.5 py-3 sm:px-4 sm:py-3.5', sessionHeroTone(session.validity, revised))}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ValidityBadge validity={revised ? null : session.validity} />
          <span className="inline-flex items-center gap-1 rounded-full bg-surface/85 px-2.5 py-0.5 text-meta font-medium text-text tabular-nums ring-1 ring-inset ring-border/70">
            <Clock aria-hidden="true" strokeWidth={1.85} className="size-3 shrink-0 text-muted" />
            {formatDuration(session.duration_minutes)}
          </span>
        </div>

        <div className="mt-2.5 flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface/85 text-primary ring-1 ring-inset ring-border/70"
          >
            <SubjectIcon name={session.subject_name} className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-semibold leading-snug text-balance [overflow-wrap:anywhere] text-text">
              {session.subject_name}
            </h3>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-meta leading-relaxed text-pretty text-muted">
              <span className="font-medium text-text/90">{session.student_name}</span>
              <span aria-hidden="true">·</span>
              <span>
                {session.grade} · {session.school_name}
              </span>
            </p>
          </div>
        </div>
      </section>

      {showFeedbackAlert && <SessionFeedbackAlert session={session} />}

      {/* 2. Strip Jadwal Ringkas: khusus data pendek terstruktur */}
      <section aria-label="Jadwal sesi" className="rounded-xl border border-border/75 bg-surface-muted/55 px-3.5 py-3 sm:px-4">
        <dl className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 min-[360px]:gap-x-4">
          <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-meta font-medium text-muted">
              <Calendar aria-hidden="true" strokeWidth={1.85} className="size-3.5 shrink-0 text-primary/80" />
              Tanggal les
            </dt>
            <dd className="mt-1 text-sm font-medium text-text">
              <time dateTime={session.lesson_date}>{formatLessonDate(session.lesson_date)}</time>
            </dd>
          </div>
          <div className="min-w-0 min-[360px]:border-s min-[360px]:border-border/70 min-[360px]:ps-4">
            <dt className="flex items-center gap-1.5 text-meta font-medium text-muted">
              <Clock aria-hidden="true" strokeWidth={1.85} className="size-3.5 shrink-0 text-primary/80" />
              Jam les
            </dt>
            <dd className="mt-1 text-sm font-medium text-text tabular-nums">
              {formatLessonTime(session.start_time, session.end_time)}
            </dd>
          </div>
        </dl>
      </section>

      {/* 3. Isi Pembelajaran: blok full-width dengan header berikon rapi tanpa garis dekoratif kiri */}
      <section aria-label="Isi pembelajaran" className="flex flex-col gap-3">
        <div className="rounded-xl border border-primary/15 bg-primary-subtle/35 px-3.5 py-3 sm:px-4">
          <p className="flex items-center gap-1.5 border-b border-primary/15 pb-2 text-meta font-semibold text-primary">
            <BookOpen aria-hidden="true" strokeWidth={1.85} className="size-3.5 shrink-0" />
            <span>Materi pembelajaran</span>
          </p>
          <p className="mt-2.5 text-sm font-medium leading-relaxed text-pretty [overflow-wrap:anywhere] text-text">
            {session.learning_material}
          </p>
        </div>

        <div className="rounded-xl border border-border/80 bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="flex items-center gap-1.5 border-b border-border/60 pb-2 text-meta font-semibold text-text">
            <NotebookPen aria-hidden="true" strokeWidth={1.85} className="size-3.5 shrink-0 text-muted" />
            <span>Catatan pembelajaran</span>
          </p>
          {session.learning_notes ? (
            <p className="mt-2.5 max-w-[60ch] whitespace-pre-line text-sm leading-relaxed text-pretty [overflow-wrap:anywhere] text-text/90">
              {session.learning_notes}
            </p>
          ) : (
            <p className="mt-2.5 text-sm text-muted">Belum ada catatan tambahan.</p>
          )}
        </div>
      </section>

      {/* 4. Jejak Validasi: simetris & tenang di bawah garis pemisah halus */}
      <section aria-label="Jejak validasi" className="border-t border-border/75 pt-3.5">
        <dl className="grid grid-cols-1 gap-2.5 text-center text-meta tabular-nums min-[360px]:grid-cols-2 min-[360px]:gap-0">
          <div className="min-w-0 min-[360px]:px-2">
            <dt className="text-muted">Disubmit</dt>
            <dd className="mt-0.5 text-text/80">{formatTimestamp(session.submitted_at)}</dd>
          </div>
          <div className="min-w-0 min-[360px]:border-s min-[360px]:border-border/60 min-[360px]:px-2">
            <dt className="text-muted">Divalidasi</dt>
            <dd className="mt-0.5 text-text/80">{session.reviewed_at ? formatTimestamp(session.reviewed_at) : '—'}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

/** Form revisi: hanya sesi milik sendiri yang Perlu revisi dengan approval menunggu (revisi PM). */
function RevisionForm({
  session,
  onDone,
  onCancel,
  onDirtyChange,
  onSubmittingChange,
}: {
  session: TutorSession;
  onDone: () => void;
  onCancel: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onSubmittingChange: (submitting: boolean) => void;
}) {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const notify = useNotification();
  const options = useQuery({
    queryKey: queryKeys.tutor.attendanceOptions,
    queryFn: fetchAttendanceOptions,
    staleTime: 5 * 60_000,
  });
  const form = useForm<AttendanceFormValues>({ defaultValues: attendanceValuesOf(session) });
  const { isDirty } = form.formState;

  const mutation = useMutation({
    mutationFn: (payload: ReviseAttendanceRequest) => reviseAttendance(session.id, payload),
    onSuccess: () => {
      notify({ status: 'success', title: 'Revisi terkirim', description: 'Data sesi divalidasi ulang otomatis; hasilnya muncul di Riwayat Mengajar.' });
      // Riwayat, dashboard, dan honor Tutor ikut diperbarui.
      void queryClient.invalidateQueries({ queryKey: ['tutor'] });
      onDone();
    },
    onError: (error) => applyServerErrors(form, error, ATTENDANCE_SERVER_FIELDS),
  });

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    onSubmittingChange(mutation.isPending);
  }, [mutation.isPending, onSubmittingChange]);

  const serverError = mutation.isError && !hasFieldErrors(mutation.error, ATTENDANCE_SERVER_FIELDS);
  const onSubmit = form.handleSubmit((values) => {
    const payload = validateWith(form, reviseAttendanceRequestSchema, toEditablePayload(values));
    if (payload) mutation.mutate(payload);
  });

  if (options.isPending) return <SessionDetailSkeleton />;
  if (options.isError) return <ErrorState error={options.error} onRetry={() => void options.refetch()} />;

  return (
    <form id="revision-form" noValidate className="flex flex-col gap-4" onSubmit={(event) => void onSubmit(event)}>
      {serverError && (
        <InlineAlert tone="danger" title="Revisi belum terkirim">
          {toApiError(mutation.error).message}
        </InlineAlert>
      )}
      <AttendanceFields
        form={form}
        options={options.data}
        tutorField={<TutorNameField idPrefix="revision" tutorName={user.full_name} />}
        idPrefix="revision"
        layout="stacked"
      />
      <div className="flex flex-col-reverse gap-2 border-t border-border pt-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={mutation.isPending} className="w-full sm:w-auto">
          Batal
        </Button>
        <Button type="submit" loading={mutation.isPending} icon={<Send aria-hidden="true" strokeWidth={1.85} className="size-4" />} className="w-full sm:w-auto">
          Kirim revisi
        </Button>
      </div>
    </form>
  );
}

/**
 * Detail & revisi sesi Tutor (docs/15 §3.3; revisi PM):
 * - Desktop (`≥ 1024px`): `DockedSidePanel` non-blocking di slot kanan `AppShell` sehingga Tutor
 *   bisa berpindah antar sesi tanpa buka-tutup modal.
 * - Mobile/Tablet (`< 1024px`): `SideDrawer` dari tepi kanan dengan `role="dialog"`.
 * - Rincian temuan anomali tidak ditampilkan ke Tutor (data internal Admin).
 */
export function TutorSessionDialog({
  session,
  onClose,
  panelId,
  currentIndex,
  totalCount,
  onPrev,
  onNext,
  pendingSession,
  onResolvePendingSession,
  editStateRef,
}: TutorSessionDialogProps) {
  const isDesktop = useIsDesktop();
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [revisedId, setRevisedId] = useState<string | null>(null);
  const [pendingLocalAction, setPendingLocalAction] = useState<'close' | 'cancel-edit' | null>(null);

  const open = session !== null;
  const [retainedSession, setRetainedSession] = useState(session);
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevSessionId, setPrevSessionId] = useState(session?.id ?? null);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open || session?.id !== prevSessionId) {
      setEditing(false);
      setDirty(false);
      setSubmitting(false);
      setPendingLocalAction(null);
    }
    if (open) {
      setRevisedId(null);
    }
  }

  if (session && session.id !== prevSessionId) {
    setPrevSessionId(session.id);
    setEditing(false);
    setDirty(false);
    setSubmitting(false);
    setPendingLocalAction(null);
    setRevisedId(null);
  }

  if (session && session !== retainedSession) {
    setRetainedSession(session);
  }

  // Sinkronkan status edit ke hook pemilih sesi agar klik baris lain dapat dicegat saat dirty.
  useEffect(() => {
    if (editStateRef) {
      editStateRef.current = { editing, dirty, submitting };
    }
  }, [editStateRef, editing, dirty, submitting]);

  const activeSession = session ?? retainedSession;
  if (!activeSession) return null;

  const revised = revisedId === activeSession.id;
  const canRevise = activeSession.status === 'revision_requested' && !revised;
  const showFeedbackAlert =
    !revised &&
    Boolean(activeSession.validity_reason || activeSession.admin_note) &&
    (activeSession.status === 'revision_requested' || activeSession.status === 'rejected');
  const confirmOpen = pendingLocalAction !== null || Boolean(pendingSession);
  const showNavigation = !editing && typeof currentIndex === 'number' && typeof totalCount === 'number' && totalCount > 1;

  function handleRequestClose() {
    if (submitting) return;
    if (editing && dirty) {
      setPendingLocalAction('close');
      return;
    }
    setEditing(false);
    setDirty(false);
    onClose();
  }

  function handleRequestCancelEdit() {
    if (submitting) return;
    if (dirty) {
      setPendingLocalAction('cancel-edit');
      return;
    }
    setEditing(false);
  }

  function handleConfirmDiscard() {
    if (pendingSession) {
      setEditing(false);
      setDirty(false);
      setPendingLocalAction(null);
      onResolvePendingSession?.(true);
      return;
    }
    const action = pendingLocalAction;
    setPendingLocalAction(null);
    setEditing(false);
    setDirty(false);
    if (action === 'close') {
      onClose();
    }
  }

  function handleKeepEditing() {
    if (pendingSession) {
      onResolvePendingSession?.(false);
    }
    setPendingLocalAction(null);
  }

  const title = editing ? 'Revisi sesi' : 'Detail sesi';
  const description = `${formatLessonDate(activeSession.lesson_date)} · ${activeSession.student_name}`;

  const body = editing ? (
    <div className="flex flex-col gap-4">
      {showFeedbackAlert && <SessionFeedbackAlert session={activeSession} />}
      <RevisionForm
        key={activeSession.id}
        session={activeSession}
        onCancel={handleRequestCancelEdit}
        onDirtyChange={setDirty}
        onSubmittingChange={setSubmitting}
        onDone={() => {
          setEditing(false);
          setDirty(false);
          setSubmitting(false);
          setRevisedId(activeSession.id);
        }}
      />
    </div>
  ) : (
    <TutorSessionDetailBody session={activeSession} revised={revised} showFeedbackAlert={showFeedbackAlert} />
  );

  const footer =
    !editing && (canRevise || showNavigation) ? (
      <div className="flex flex-col gap-2.5">
        {canRevise && (
          <Button
            className="w-full"
            icon={<PencilLine aria-hidden="true" strokeWidth={1.85} className="size-4" />}
            onClick={() => setEditing(true)}
          >
            Revisi sesi
          </Button>
        )}
        {showNavigation && (
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!onPrev}
              icon={<ChevronLeft aria-hidden="true" className="size-4" />}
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
              disabled={!onNext}
              onClick={onNext}
            >
              Berikutnya
              <ChevronRight aria-hidden="true" className="size-4" />
            </Button>
          </div>
        )}
      </div>
    ) : undefined;

  return (
    <>
      {isDesktop ? (
        open ? (
          <DockedSidePanel
            id={panelId}
            title={title}
            description={description}
            closeLabel="Tutup"
            closeDisabled={submitting || confirmOpen}
            onClose={handleRequestClose}
            footer={footer}
          >
            {body}
          </DockedSidePanel>
        ) : null
      ) : (
        <SideDrawer
          open={open}
          title={title}
          description={description}
          closeLabel="Tutup"
          closeDisabled={submitting || confirmOpen}
          onClose={handleRequestClose}
          footer={footer}
        >
          {body}
        </SideDrawer>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onClose={handleKeepEditing}
        onConfirm={handleConfirmDiscard}
        title="Buang perubahan revisi?"
        description="Perubahan yang belum dikirim akan hilang jika Anda keluar dari mode revisi."
        cancelLabel="Lanjutkan edit"
        confirmLabel="Buang perubahan"
        tone="danger"
      />
    </>
  );
}
