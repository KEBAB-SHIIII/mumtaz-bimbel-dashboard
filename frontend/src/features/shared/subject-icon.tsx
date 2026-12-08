import {
  Activity,
  BookHeart,
  BookOpen,
  Calculator,
  FlaskConical,
  Globe,
  Languages,
  Laptop,
  Palette,
  PenLine,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '../../lib/cn';
import { subjectStyle, type SubjectIconKey } from './subject-style';

/** Peta kategori ikon mata pelajaran ke komponen ikon Lucide yang bersih dan mudah dikenali. */
const SUBJECT_ICON_MAP: Record<SubjectIconKey, LucideIcon> = {
  math: Calculator,
  religion: BookHeart,
  language: Languages,
  science: FlaskConical,
  social: Globe,
  art: Palette,
  sport: Activity,
  tech: Laptop,
  writing: PenLine,
  general: BookOpen,
};

/** Skala ukuran wadah ikon mata pelajaran (`sm` untuk tabel/baris ringkas, `md` untuk daftar sesi). */
const BADGE_SIZE = {
  sm: { box: 'size-6 rounded-lg', icon: 'size-3.5' },
  md: { box: 'size-9 rounded-xl', icon: 'size-4' },
} as const;

/** Nada warna lembut untuk wadah ikon header section dan kartu metrik. */
const SECTION_ICON_TONES = {
  primary: 'bg-primary-subtle text-primary',
  info: 'bg-info-subtle text-info',
  success: 'bg-success-subtle text-success',
  warning: 'bg-warning-subtle text-warning',
  neutral: 'bg-surface-muted text-muted',
} as const;

/** Skala ukuran wadah ikon section (`sm` = 28px untuk kartu/header, `md` = 32px untuk blok fokus). */
const SECTION_ICON_SIZE = {
  sm: { box: 'size-7 rounded-lg', icon: 'size-4' },
  md: { box: 'size-8 rounded-lg', icon: 'size-4' },
} as const;

/**
 * Merender ikon mata pelajaran dinamis (dekoratif, `aria-hidden="true"`) tanpa wadah latar.
 * Cocok dipakai di dalam wadah netral yang menyesuaikan warna kartu induk.
 */
export function SubjectIcon({ name, className }: { name: string; className?: string }) {
  const { iconKey } = subjectStyle(name);
  const Icon = SUBJECT_ICON_MAP[iconKey];
  return <Icon aria-hidden="true" strokeWidth={1.85} className={className} />;
}

/**
 * Merender wadah ikon mata pelajaran lembut (`<span>`) dengan warna pastel & kontras AA.
 * Menggunakan elemen `<span>` agar tetap valid sebagai HTML5 phrasing content di dalam `<button>`.
 */
export function SubjectBadge({
  name,
  size = 'md',
  className,
}: {
  name: string;
  size?: keyof typeof BADGE_SIZE;
  className?: string;
}) {
  const style = subjectStyle(name);
  const Icon = SUBJECT_ICON_MAP[style.iconKey];
  const dims = BADGE_SIZE[size];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center',
        dims.box,
        style.badgeClass,
        className,
      )}
    >
      <Icon aria-hidden="true" strokeWidth={1.85} className={dims.icon} />
    </span>
  );
}

/**
 * Merender wadah ikon section/metrik yang seragam di seluruh portal (`aria-hidden="true"`).
 * Memakai `<span>` agar aman diletakkan di dalam `<dt>`, `<button>`, maupun slot `leading` pada `Card`.
 */
export function SectionIconBadge({
  icon: Icon,
  tone = 'primary',
  size = 'sm',
  className,
}: {
  icon: LucideIcon;
  tone?: keyof typeof SECTION_ICON_TONES;
  size?: keyof typeof SECTION_ICON_SIZE;
  className?: string;
}) {
  const dims = SECTION_ICON_SIZE[size];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center',
        dims.box,
        SECTION_ICON_TONES[tone],
        className,
      )}
    >
      <Icon aria-hidden="true" strokeWidth={1.85} className={dims.icon} />
    </span>
  );
}
