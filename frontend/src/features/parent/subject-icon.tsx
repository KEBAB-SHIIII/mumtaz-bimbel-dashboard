import {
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

const SUBJECT_ICON_MAP: Record<SubjectIconKey, LucideIcon> = {
  math: Calculator,
  religion: BookHeart,
  language: Languages,
  science: FlaskConical,
  social: Globe,
  art: Palette,
  tech: Laptop,
  writing: PenLine,
  general: BookOpen,
};

const BADGE_SIZE = {
  sm: { box: 'size-6 rounded-lg', icon: 'size-3.5' },
  md: { box: 'size-9 rounded-xl', icon: 'size-4' },
} as const;

/** Ikon mata pelajaran dinamis (dekoratif, `aria-hidden`) tanpa wadah latar. */
export function SubjectIcon({ name, className }: { name: string; className?: string }) {
  const { iconKey } = subjectStyle(name);
  const Icon = SUBJECT_ICON_MAP[iconKey];
  return <Icon aria-hidden="true" strokeWidth={1.85} className={className} />;
}

/** Wadah ikon mata pelajaran lembut memakai warna pastel & kontras AA sesuai mapelnya. */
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
