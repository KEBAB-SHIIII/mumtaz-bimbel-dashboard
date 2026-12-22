import { useQuery } from '@tanstack/react-query';
import { BookHeart, BookOpen, CalendarDays, Clock, Languages, Layers, Palette, Sparkles, type LucideIcon } from 'lucide-react';
import {
  LEARNING_NOTES_MIN,
  MAX_SUBJECTS_PER_SESSION,
  SUBJECT_CATEGORY_LABELS,
  SUBJECT_CATEGORY_OPTIONS,
  attendanceOptionsSchema,
  durationBetween,
  isoDateSchema,
  todayInBusinessTimeZone,
  type AttendanceOptions,
  type SubjectCategory,
} from '@mumtaz/contracts';
import { apiClient } from '../../lib/api-client';
import { useSession } from '../auth/session';
import type { ReactNode } from 'react';
import { Controller, useWatch, type UseFormReturn } from 'react-hook-form';
import {
  CheckboxGroupField,
  FormField,
  Input,
  SearchSelect,
  Textarea,
  describedBy,
  type CheckboxOptionGroup,
} from '../../components/ui/forms/field';
import { HelpPopover } from '../../components/ui/overlay/help-popover';
import { cn } from '../../lib/cn';
import { formatDuration } from '../../lib/format';
import { SubjectBadge } from './subject-icon';

/** Nilai mentah form HTML; dikonversi & divalidasi schema kontrak saat submit. */
export interface AttendanceFormValues {
  /** Hanya dipakai form Admin (Tutor diambil dari session). */
  tutor_id: string;
  student_id: string;
  subject_ids: string[];
  lesson_date: string;
  start_time: string;
  end_time: string;
  learning_material: string;
  learning_notes: string;
}

export const EMPTY_ATTENDANCE_VALUES: AttendanceFormValues = {
  tutor_id: '',
  student_id: '',
  subject_ids: [],
  lesson_date: '',
  start_time: '',
  end_time: '',
  learning_material: '',
  learning_notes: '',
};

/** Field yang error-nya dari server ditampilkan di dekat input. */
export const ATTENDANCE_SERVER_FIELDS = [
  'tutor_id',
  'student_id',
  'subject_ids',
  'lesson_date',
  'start_time',
  'end_time',
  'learning_material',
  'learning_notes',
] as const;

/** Form → payload field editable (tanpa tutor & `client_submission_id`); validasi tetap oleh schema kontrak. */
export function toEditablePayload(values: AttendanceFormValues) {
  return {
    student_id: values.student_id,
    subject_ids: values.subject_ids,
    lesson_date: values.lesson_date,
    start_time: values.start_time,
    end_time: values.end_time,
    learning_material: values.learning_material,
    learning_notes: values.learning_notes,
  };
}

/** Sesi tersimpan → nilai form (revisi Tutor / ubah oleh Admin). */
export function attendanceValuesOf(session: {
  tutor_id: string;
  student_id: string;
  subject_ids: string[];
  lesson_date: string;
  start_time: string | null;
  end_time: string | null;
  learning_material: string;
  learning_notes: string | null;
}): AttendanceFormValues {
  return {
    tutor_id: session.tutor_id,
    student_id: session.student_id,
    subject_ids: session.subject_ids,
    lesson_date: session.lesson_date,
    start_time: session.start_time ?? '',
    end_time: session.end_time ?? '',
    learning_material: session.learning_material,
    learning_notes: session.learning_notes ?? '',
  };
}

/** Ikon header section untuk masing-masing kategori mata pelajaran. */
const SUBJECT_CATEGORY_ICONS: Record<SubjectCategory, LucideIcon> = {
  general: BookOpen,
  language: Languages,
  religion: BookHeart,
  early_childhood: Sparkles,
  arts_skills: Palette,
  other: Layers,
};

/**
 * Mengelompokkan daftar mata pelajaran aktif ke section kategori sesuai urutan tetap
 * (`SUBJECT_CATEGORY_OPTIONS`), melampirkan ikon kategori dan badge ikon dinamis tiap mapel,
 * mengurutkan abjad di tiap section, dan menyembunyikan section kosong.
 */
export function groupSubjectsByCategory(subjects: AttendanceOptions['subjects']): CheckboxOptionGroup[] {
  const groups: CheckboxOptionGroup[] = [];
  for (const category of SUBJECT_CATEGORY_OPTIONS) {
    const CategoryIcon = SUBJECT_CATEGORY_ICONS[category];
    const options = subjects
      .filter((subject) => subject.category === category)
      .sort((a, b) => a.name.localeCompare(b.name, 'id'))
      .map((subject) => ({
        value: subject.id,
        label: subject.name,
        icon: (
          <SubjectBadge
            name={subject.name}
            size="sm"
            className="ring-1 ring-inset ring-border/60 transition-transform duration-150 group-hover:scale-105 motion-reduce:transition-none"
          />
        ),
      }));
    if (options.length > 0) {
      groups.push({
        key: category,
        label: SUBJECT_CATEGORY_LABELS[category],
        icon: <CategoryIcon aria-hidden="true" strokeWidth={1.85} className="size-3.5 shrink-0 text-primary/80" />,
        options,
      });
    }
  }
  return groups;
}

const HINTS = {
  lesson_date: 'Tanggal sesi berlangsung; tidak boleh di masa depan.',
  subject_ids: `Boleh lebih dari satu (maksimal ${MAX_SUBJECTS_PER_SESSION}); tarif tetap per sesi.`,
  time: 'Format 24 jam, mis. 18:45.',
} as const;

interface AttendanceFieldsProps {
  form: UseFormReturn<AttendanceFormValues>;
  /** Murid & mata pelajaran aktif yang dapat dipilih. */
  options: AttendanceOptions;
  /** Field tutor: nama tutor dari akun (Tutor) atau pilihan tutor (Admin). */
  tutorField: ReactNode;
  /** Prefix id elemen agar dua form di halaman yang sama tidak bentrok. */
  idPrefix: string;
  /**
   * Tata letak kolom field:
   * - `'grid'` (default): mengikuti grid 2 kolom induk (`md:col-span-2` untuk field lebar), menjaga tampilan Admin.
   * - `'stacked'`: satu kolom penuh untuk ruang sempit seperti panel samping revisi (`400–432px`).
   */
  layout?: 'grid' | 'stacked';
  /**
   * Bila `true`, mengelompokkan field ke 2 `<fieldset>` semantik berlabel (`1. Siswa & jadwal` dan
   * `2. Materi & catatan belajar`) untuk kenyamanan pengisian Form Absensi Tutor. Default `false`.
   */
  grouped?: boolean;
}

/**
 * Field Form Absensi (docs/15 §3.2; revisi PM), dipakai submit baru, revisi Tutor, dan CRUD Admin.
 * Murid & mapel dipilih sendiri; kelas/sekolah auto-fill dari murid; durasi dihitung dari jam.
 */
export function AttendanceFields({
  form,
  options,
  tutorField,
  idPrefix,
  layout = 'grid',
  grouped = false,
}: AttendanceFieldsProps) {
  const { errors } = form.formState;
  const [studentId, startTime, endTime, lessonDate, learningNotes] = useWatch({
    control: form.control,
    name: ['student_id', 'start_time', 'end_time', 'lesson_date', 'learning_notes'],
  });
  const learningNotesLength = (learningNotes ?? '').trim().length;
  const learningNotesHint =
    learningNotesLength >= LEARNING_NOTES_MIN
      ? `${learningNotesLength} karakter (minimal ${LEARNING_NOTES_MIN} karakter terpenuhi).`
      : `Minimal ${LEARNING_NOTES_MIN} karakter (${learningNotesLength}/${LEARNING_NOTES_MIN}).`;
  const role = useSession().data?.role;
  const dated = useQuery({
    queryKey: ['attendance-grade', role, lessonDate],
    enabled: !!studentId && !!role && isoDateSchema.safeParse(lessonDate).success,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data } = await apiClient.get(`/${role}/attendance-options`, { params: { lesson_date: lessonDate } });
      return attendanceOptionsSchema.parse(data);
    },
  });
  const datedStudent = dated.data?.students.find((s) => s.id === studentId);
  const selected = options.students.find((student) => student.id === studentId);
  const duration = startTime && endTime ? durationBetween(startTime, endTime) : null;
  const subjectGroups = groupSubjectsByCategory(options.subjects);
  const id = (name: string) => `${idPrefix}-${name}`;
  const control = (name: keyof AttendanceFormValues, hint?: string) => ({
    id: id(name),
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': describedBy(id(name), errors[name]?.message, hint),
  });
  const spanFull = layout === 'grid' ? 'md:col-span-2' : '';

  const sessionDetailsFields = (
    <>
      {tutorField}

      <FormField id={id('student_id')} label="Nama murid" required hint="Ketik untuk mencari nama murid." error={errors.student_id?.message}>
        <Controller
          control={form.control}
          name="student_id"
          render={({ field }) => (
            <SearchSelect
              id={id('student_id')}
              items={options.students.map((student) => ({ value: student.id, label: student.full_name, hint: student.grade }))}
              value={field.value}
              onChange={field.onChange}
              placeholder="Pilih murid…"
              invalid={Boolean(errors.student_id)}
              describedBy={describedBy(id('student_id'), errors.student_id?.message, 'Ketik untuk mencari nama murid.')}
            />
          )}
        />
      </FormField>

      <FormField id={id('grade')} label="Kelas · Asal sekolah" hint="Mengikuti tanggal les yang dipilih.">
        <Input
          id={id('grade')}
          value={
            selected
              ? `${lessonDate ? datedStudent?.grade ?? (dated.isError ? 'Kelas belum dapat dimuat' : 'Memuat kelas…') : selected.grade} · ${selected.school_name}`
              : ''
          }
          placeholder="—"
          readOnly
          disabled
          aria-describedby={`${id('grade')}-hint`}
        />
      </FormField>

      <Controller
        control={form.control}
        name="subject_ids"
        render={({ field }) => (
          <CheckboxGroupField
            id={id('subject_ids')}
            legend="Mata pelajaran"
            required
            hint={HINTS.subject_ids}
            error={errors.subject_ids?.message}
            groups={subjectGroups}
            columns={layout === 'stacked' ? 'compact' : 'default'}
            value={field.value}
            onChange={field.onChange}
            max={MAX_SUBJECTS_PER_SESSION}
            className={spanFull}
          />
        )}
      />

      <FormField id={id('lesson_date')} label="Tanggal les" required hint={HINTS.lesson_date} error={errors.lesson_date?.message}>
        <Input type="date" max={todayInBusinessTimeZone()} {...control('lesson_date', HINTS.lesson_date)} {...form.register('lesson_date')} />
      </FormField>

      <div className="grid grid-cols-2 items-start gap-3">
        <FormField id={id('start_time')} label="Jam mulai" required hint={HINTS.time} error={errors.start_time?.message}>
          <Input type="time" {...control('start_time', HINTS.time)} {...form.register('start_time')} />
        </FormField>
        <FormField id={id('end_time')} label="Jam selesai" required error={errors.end_time?.message}>
          <Input type="time" {...control('end_time')} {...form.register('end_time')} />
        </FormField>
      </div>

      <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md bg-surface-muted px-3 py-2 text-sm', spanFull)} aria-live="polite">
        <Clock aria-hidden="true" strokeWidth={1.85} className="size-4 shrink-0 text-muted" />
        <span className="text-muted">Durasi les (otomatis):</span>
        <span className="font-medium text-text tabular-nums">
          {duration !== null ? formatDuration(duration) : startTime && endTime ? 'Jam selesai harus setelah jam mulai' : '—'}
        </span>
      </div>
    </>
  );

  const learningFieldSpan = grouped ? '' : spanFull;
  const learningRecordFields = (
    <>
      <FormField id={id('learning_material')} label="Materi pembelajaran" required className={learningFieldSpan} error={errors.learning_material?.message}>
        <Input
          placeholder="Contoh: Persamaan linear satu variabel & latihan soal cerita"
          {...control('learning_material')}
          {...form.register('learning_material')}
        />
      </FormField>
      <FormField
        id={id('learning_notes')}
        label="Catatan pembelajaran"
        required
        hint={learningNotesHint}
        className={learningFieldSpan}
        error={errors.learning_notes?.message}
      >
        <Textarea
          minLength={LEARNING_NOTES_MIN}
          placeholder="Contoh: Siswa sudah memahami konsep dasar persamaan linear satu variabel dan mampu menyelesaikan soal pindah ruas dengan baik, namun masih perlu latihan ketelitian saat menghitung operasi bilangan negatif pada soal cerita."
          {...control('learning_notes', learningNotesHint)}
          {...form.register('learning_notes')}
        />
      </FormField>
    </>
  );

  if (grouped) {
    return (
      <>
        {/* `aria-labelledby` menjaga nama grup tetap judulnya saja walau tombol bantuan ada di dalam legend. */}
        <fieldset aria-labelledby={id('group-schedule')} className={cn('min-w-0 space-y-4', spanFull)}>
          <legend className="w-full border-b border-border pb-2 text-sm font-semibold text-text">
            <span className="inline-flex items-center gap-2">
              <CalendarDays aria-hidden="true" strokeWidth={1.85} className="size-4 shrink-0 text-primary" />
              <span id={id('group-schedule')}>1. Siswa &amp; jadwal</span>
            <HelpPopover label="Data siswa dan jadwal" title="1. Siswa & jadwal" align="start">
              <p>
                Tanggal les menentukan masuk ke periode bulan honor dan tagihan mana, serta menyesuaikan kelas anak saat sesi berlangsung.
              </p>
              <p>
                Durasi dihitung otomatis dari jam mulai dan selesai (format 24 jam). Memilih 1 sampai {MAX_SUBJECTS_PER_SESSION} mata pelajaran dalam satu sesi tetap dihitung 1 tarif sesi.
              </p>
            </HelpPopover>
            </span>
          </legend>
          <div className={cn('grid grid-cols-1 gap-x-4 gap-y-4 pt-1', layout === 'grid' && 'md:grid-cols-2')}>
            {sessionDetailsFields}
          </div>
        </fieldset>

        <fieldset aria-labelledby={id('group-learning')} className={cn('min-w-0 space-y-4', spanFull)}>
          <legend className="w-full border-b border-border pb-2 text-sm font-semibold text-text">
            <span className="inline-flex items-center gap-2">
              <BookOpen aria-hidden="true" strokeWidth={1.85} className="size-4 shrink-0 text-primary" />
              <span id={id('group-learning')}>2. Materi &amp; catatan belajar</span>
            <HelpPopover label="Materi dan catatan belajar" title="2. Materi & catatan belajar" align="start">
              <p>
                Materi dan catatan minimal {LEARNING_NOTES_MIN} karakter akan dibaca oleh orang tua dan digunakan untuk menyusun ringkasan perkembangan belajar anak.
              </p>
            </HelpPopover>
            </span>
          </legend>
          <div className="flex flex-col gap-4 pt-1">
            {learningRecordFields}
          </div>
        </fieldset>
      </>
    );
  }

  return (
    <>
      {sessionDetailsFields}
      {learningRecordFields}
    </>
  );
}

/** Field nama tutor untuk form Tutor: wajib, terisi otomatis dari akun (revisi PM: bukan opsional). */
export function TutorNameField({ idPrefix, tutorName }: { idPrefix: string; tutorName: string }) {
  const id = `${idPrefix}-tutor`;
  return (
    <FormField id={id} label="Nama tutor" required hint="Otomatis dari akun Anda.">
      <Input id={id} value={tutorName} readOnly aria-readonly aria-describedby={`${id}-hint`} className="bg-surface-muted" />
    </FormField>
  );
}
