import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpenCheck, ChevronDown, Send } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { LEARNING_NOTES_MIN, MAX_SUBJECTS_PER_SESSION, submitAttendanceRequestSchema } from '@mumtaz/contracts';
import { Button } from '../../components/ui/actions/button';
import { useNotification } from '../../components/ui/feedback/notification-provider';
import { LoadingSwitch, Skeleton, SkeletonForm } from '../../components/ui/feedback/skeleton';
import { EmptyState, ErrorState, InlineAlert } from '../../components/ui/feedback/states';
import { HelpPopover } from '../../components/ui/overlay/help-popover';
import { Card, PageHeader } from '../../components/ui/surfaces/layout-primitives';
import { toApiError } from '../../lib/api-error';
import { cn } from '../../lib/cn';
import { formatLessonDate } from '../../lib/format';
import { applyServerErrors, hasFieldErrors, validateWith } from '../../lib/form';
import { queryKeys } from '../../lib/query-keys';
import { useMediaQuery } from '../../hooks/use-media-query';
import {
  ATTENDANCE_SERVER_FIELDS,
  AttendanceFields,
  EMPTY_ATTENDANCE_VALUES,
  toEditablePayload,
  type AttendanceFormValues,
} from '../shared/attendance-fields';
import { SectionIconBadge } from '../shared/subject-icon';
import { fetchAttendanceOptions, submitAttendance } from './api';

const CHECKLIST_ITEMS = [
  {
    title: 'Jam sesi format 24 jam',
    detail: 'Pastikan jam selesai lebih akhir dari jam mulai agar durasi les terhitung otomatis.',
  },
  {
    title: `Catatan minimal ${LEARNING_NOTES_MIN} karakter`,
    detail: 'Tuliskan perkembangan dan latihan murid dengan jelas karena catatan ini dibaca orang tua.',
  },
  {
    title: `Maksimal ${MAX_SUBJECTS_PER_SESSION} mata pelajaran`,
    detail: 'Pilih mapel yang benar-benar dibahas pada sesi tersebut; tarif tetap dihitung per sesi.',
  },
] as const;

/** Daftar poin panduan (dipakai kartu desktop dan lipatan mobile). */
function GuideList({ className }: { className?: string }) {
  return (
    <ol className={className}>
      {CHECKLIST_ITEMS.map((item, index) => (
        <li key={item.title} className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary-subtle text-xs font-semibold text-primary tabular-nums"
          >
            {index + 1}
          </span>
          <div className="min-w-0">
            <p className="font-medium text-text">{item.title}</p>
            <p className="mt-0.5 text-meta leading-relaxed text-pretty text-muted">{item.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Bantuan alur validasi; tombol `?` di kartu desktop maupun lipatan mobile. */
function GuideHelp() {
  return (
    <HelpPopover label="Panduan absensi" title="Alur validasi absensi" align="end">
      <p>
        Absensi akan dicek otomatis setelah dikirim. Bila sesuai, sesi menjadi Valid dan masuk ke hitungan honor serta catatan belajar orang tua.
      </p>
      <p>
        Jika ada data yang perlu diperbaiki, statusnya menjadi Perlu revisi dan dapat Anda ubah di Riwayat Mengajar.
      </p>
    </HelpPopover>
  );
}

/**
 * Mobile/tablet: panduan dilipat jadi satu baris di atas form agar tidak menumpuk.
 * Buka/tutup beranimasi tinggi (grid-rows 0fr → 1fr) + putaran chevron; diam saat reduced motion.
 */
function AttendanceGuideDisclosure() {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  return (
    <aside aria-label="Panduan singkat" className="rounded-xl border border-border/80 bg-surface shadow-xs">
      {/* Tombol toggle menutupi seluruh baris judul; tombol bantuan `?` berada di atasnya (z-10) di samping judul. */}
      <div className="relative flex items-center gap-2 px-3.5 py-2.5 text-sm">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={contentId}
          aria-label="Panduan singkat"
          onClick={() => setOpen((value) => !value)}
          className="absolute inset-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        />
        <BookOpenCheck aria-hidden="true" strokeWidth={1.85} className="pointer-events-none size-4 shrink-0 text-primary" />
        <span aria-hidden="true" className="pointer-events-none font-semibold text-text">Panduan singkat</span>
        <span className="relative z-10">
          <GuideHelp />
        </span>
        <span aria-hidden="true" className="pointer-events-none ms-auto text-meta text-muted">{CHECKLIST_ITEMS.length} poin</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'pointer-events-none size-4 shrink-0 text-muted transition-transform duration-300 ease-out motion-reduce:transition-none',
            open && 'rotate-180',
          )}
        />
      </div>
      <div
        id={contentId}
        inert={!open}
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none',
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          <div className="border-t border-border/70 px-3.5 py-3">
            <GuideList className="space-y-2.5 text-sm" />
          </div>
        </div>
      </div>
    </aside>
  );
}

/** Panduan statis di kolom kanan desktop untuk membantu mencegah revisi. */
function AttendanceGuideCard() {
  const titleId = useId();
  return (
    <aside aria-labelledby={titleId} className="rounded-xl border border-border bg-surface p-4 shadow-xs sm:p-5 lg:sticky lg:top-20">
      <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5 sm:pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <SectionIconBadge icon={BookOpenCheck} tone="primary" />
          <h2 id={titleId} className="text-sm font-semibold text-balance text-text">
            Panduan singkat
          </h2>
        </div>
        <GuideHelp />
      </div>
      <GuideList className="mt-3 space-y-2.5 text-sm sm:mt-4 sm:space-y-3.5" />
    </aside>
  );
}

/**
 * Form Absensi Tutor (docs/15 §3.2). `client_submission_id` dibuat sekali per
 * pengisian dan dipakai ulang saat retry, sehingga tidak terjadi sesi ganda.
 */
export function AttendanceFormPage() {
  const isDesktop = useMediaQuery('(min-width: 64rem)');
  const queryClient = useQueryClient();
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID());
  const notify = useNotification();
  const navigate = useNavigate();
  const options = useQuery({
    queryKey: queryKeys.tutor.attendanceOptions,
    queryFn: fetchAttendanceOptions,
    staleTime: 5 * 60_000,
  });
  const form = useForm<AttendanceFormValues>({ defaultValues: EMPTY_ATTENDANCE_VALUES });

  const mutation = useMutation({
    mutationFn: submitAttendance,
    // Sukses hanya ditampilkan setelah server mengonfirmasi penyimpanan (201).
    onSuccess: (_session, variables) => {
      notify({
        status: 'success',
        title: 'Absensi tersimpan',
        description: `Sesi ${formatLessonDate(variables.lesson_date)} tercatat dan sedang divalidasi. Hasilnya muncul di Riwayat Mengajar.`,
        actions: [{ label: 'Lihat riwayat', onClick: () => navigate('/tutor/riwayat') }],
      });
      form.reset(EMPTY_ATTENDANCE_VALUES);
      // Pengisian berikutnya adalah submission baru.
      setSubmissionId(crypto.randomUUID());
      void queryClient.invalidateQueries({ queryKey: ['tutor'] });
    },
    onError: (error) => applyServerErrors(form, error, ATTENDANCE_SERVER_FIELDS),
  });

  const onSubmit = form.handleSubmit((values) => {
    const payload = validateWith(form, submitAttendanceRequestSchema, {
      client_submission_id: submissionId,
      ...toEditablePayload(values),
    });
    if (payload) mutation.mutate(payload);
  });

  const header = (
    <PageHeader
      title="Form Absensi"
      description="Catat sesi les yang sudah berlangsung untuk validasi dan pencatatan honor."
    />
  );

  if (options.isError && !options.data) {
    return (
      <>
        {header}
        <Card>
          <ErrorState error={options.error} onRetry={() => void options.refetch()} />
        </Card>
      </>
    );
  }
  if (!options.data) {
    return (
      <>
        {header}
        <LoadingSwitch
          loading
          skeleton={
            <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
              <Card className="p-4 sm:p-6">
                <SkeletonForm fields={6} />
              </Card>
              <div className="rounded-xl border border-border bg-surface p-4 shadow-xs sm:p-5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="mt-3 h-12 w-full sm:mt-4" />
                <Skeleton className="mt-2.5 h-12 w-full sm:mt-3" />
              </div>
            </div>
          }
        >
          {() => null}
        </LoadingSwitch>
      </>
    );
  }

  return (
    <>
      {header}

      {options.data.students.length === 0 || options.data.subjects.length === 0 ? (
        <Card>
          <EmptyState
            title="Belum ada murid atau mata pelajaran"
            description="Hubungi Admin untuk menambahkan data murid dan mata pelajaran di Master Data."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-3 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
          {!isDesktop && <AttendanceGuideDisclosure />}
          <Card className="min-w-0">
            <form noValidate className="flex flex-col gap-5 p-4 sm:gap-6 sm:p-6" onSubmit={(event) => void onSubmit(event)}>
              {mutation.isError && !hasFieldErrors(mutation.error, ATTENDANCE_SERVER_FIELDS) && (
                <InlineAlert tone="danger" title="Absensi belum tersimpan">
                  {toApiError(mutation.error).message}
                </InlineAlert>
              )}

              <AttendanceFields
                form={form}
                options={options.data}
                // Tutor diambil server dari akun login; nama sudah tampil di header, jadi tidak dirender ulang di form.
                tutorField={null}
                idPrefix="attendance"
                grouped
              />

              {/* Footer submit bersih di akhir form (penuh lebar di HP, tanpa bar sticky yang menutupi input fokus/keyboard virtual). */}
              <div className="flex justify-end border-t border-border pt-4">
                <Button
                  type="submit"
                  loading={mutation.isPending}
                  icon={<Send aria-hidden="true" strokeWidth={1.85} className="size-4" />}
                  className="w-full sm:w-auto"
                >
                  Kirim absensi
                </Button>
              </div>
            </form>
          </Card>

          {isDesktop && <AttendanceGuideCard />}
        </div>
      )}
    </>
  );
}
