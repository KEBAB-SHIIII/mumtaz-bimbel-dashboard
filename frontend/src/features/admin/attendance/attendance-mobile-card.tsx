import { AlertTriangle, Calendar, Clock, Eye, Trash2, UserRound } from 'lucide-react';
import type { AdminAttendanceListItem, SessionValidity } from '@mumtaz/contracts';
import { Button } from '../../../components/ui/actions/button';
import { ValidityBadge } from '../../../components/ui/data-display/status-badge';
import { cn } from '../../../lib/cn';
import { formatDuration, formatLessonDate, formatLessonTime, formatShortDate } from '../../../lib/format';
import { FINDING_LABEL } from './finding-list';

interface AttendanceMobileCardProps {
  item: AdminAttendanceListItem;
  number: number;
  isActive: boolean;
  panelId?: string | undefined;
  onOpenDetail: (trigger: HTMLElement) => void;
  onDelete: () => void;
}

/** Nada lembut pada pita header kartu mobile agar status validitas langsung terbaca tanpa ramai. */
function cardHeaderTone(validity: SessionValidity | null): string {
  if (!validity) return 'border-info/15 bg-info-subtle/35';
  if (validity === 'valid') return 'border-success/15 bg-success-subtle/35';
  if (validity === 'needs_revision') return 'border-warning/20 bg-warning-subtle/45';
  return 'border-danger/15 bg-danger-subtle/35';
}

/**
 * Kartu sesi khusus tampilan mobile (`< 640px`) pada halaman Data Absensi Admin.
 * Terdiri dari 3 section terpisah yang ringan & mudah dipindai:
 * 1. Pita header bernada lembut (status validitas, durasi, serta identitas murid).
 * 2. Bagian isi terstruktur (strip jadwal + tutor, blok mata pelajaran beraksen sage, dan callout temuan bila ada).
 * 3. Footer aksi yang bersih untuk membuka detail sesi (dan hapus bila berstatus Ditolak).
 */
export function AttendanceMobileCard({
  item,
  number,
  isActive,
  panelId,
  onOpenDetail,
  onDelete,
}: AttendanceMobileCardProps) {
  const sessionLabel = `${item.student_name} ${formatLessonDate(item.lesson_date)}`;
  const findingLabels = [
    ...new Set(item.findings.filter((f) => f.review_status !== 'superseded').map((f) => FINDING_LABEL[f.finding_type])),
  ];

  return (
    <article
      className={cn(
        'overflow-hidden rounded-xl border bg-surface shadow-xs transition-colors duration-150 motion-reduce:transition-none',
        isActive ? 'border-primary/45 ring-1 ring-primary/20' : 'border-border/90',
      )}
    >
      {/* Section 1: Header status + identitas murid */}
      <header className={cn('border-b px-3.5 py-3', cardHeaderTone(item.validity))}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ValidityBadge validity={item.validity} />
          <span className="inline-flex items-center gap-1 rounded-full bg-surface/90 px-2.5 py-0.5 text-meta font-medium text-text tabular-nums ring-1 ring-inset ring-border/75">
            <Clock aria-hidden className="size-3 shrink-0 text-muted" />
            {formatDuration(item.duration_minutes)}
          </span>
        </div>

        <h3 className="mt-2.5 text-[15px] font-semibold leading-snug text-balance break-words text-text">
          {item.student_name}
        </h3>
        <p className="mt-0.5 text-meta leading-relaxed text-pretty break-words text-muted">
          {item.grade} · {item.school_name}
        </p>
      </header>

      {/* Section 2: Jadwal, tutor, mata pelajaran, & temuan opsional */}
      <div className="flex flex-col gap-2.5 px-3.5 py-3">
        <dl className="grid grid-cols-1 gap-2.5 rounded-lg border border-border/70 bg-surface-muted/55 px-3 py-2.5 min-[340px]:grid-cols-2 min-[340px]:gap-x-3">
          <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-meta font-medium text-muted">
              <Calendar aria-hidden className="size-3.5 shrink-0 text-primary/80" />
              Jadwal
            </dt>
            <dd className="mt-1">
              <p className="text-sm font-medium leading-tight text-text">
                <time dateTime={item.lesson_date}>{formatShortDate(item.lesson_date)}</time>
              </p>
              <p className="mt-0.5 text-meta text-muted tabular-nums">
                {formatLessonTime(item.start_time, item.end_time)}
              </p>
            </dd>
          </div>
          <div className="min-w-0 min-[340px]:border-s min-[340px]:border-border/70 min-[340px]:ps-3">
            <dt className="flex items-center gap-1.5 text-meta font-medium text-muted">
              <UserRound aria-hidden className="size-3.5 shrink-0 text-primary/80" />
              Tutor
            </dt>
            <dd className="mt-1 text-sm font-medium leading-snug break-words text-text">
              {item.tutor_name}
            </dd>
          </div>
        </dl>

        <div className="rounded-lg border border-primary/15 bg-primary-subtle/30 px-3 py-2.5">
          <div className="flex items-stretch gap-2.5">
            <span aria-hidden className="my-0.5 w-0.5 shrink-0 rounded-full bg-primary/55" />
            <div className="min-w-0 flex-1">
              <p className="text-meta font-semibold text-primary">Mata pelajaran</p>
              <p className="mt-0.5 text-sm font-medium leading-snug text-pretty break-words text-text">
                {item.subject_name}
              </p>
            </div>
          </div>
        </div>

        {findingLabels.length > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-subtle/45 px-3 py-2 text-meta">
            <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0 text-warning-strong" />
            <p className="min-w-0 flex-1 leading-snug text-pretty break-words text-warning-strong">
              <span className="font-semibold">Temuan:</span> {findingLabels.join(', ')}
            </p>
          </div>
        )}
      </div>

      {/* Section 3: Footer aksi */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border/75 bg-surface-muted/35 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-meta font-medium text-muted tabular-nums">#{number}</span>
          {item.validity === 'rejected' && (
            <Button
              variant="danger-ghost"
              size="sm"
              icon={<Trash2 aria-hidden className="size-4" />}
              title="Hapus sesi"
              aria-label={`Hapus sesi ${sessionLabel}`}
              onClick={onDelete}
            >
              Hapus
            </Button>
          )}
        </div>
        <Button
          variant={isActive ? 'primary' : 'secondary'}
          size="sm"
          icon={<Eye aria-hidden className="size-4" />}
          title="Detail sesi"
          aria-label={`Detail sesi ${sessionLabel}`}
          aria-expanded={isActive}
          aria-controls={panelId}
          onClick={(event) => onOpenDetail(event.currentTarget)}
        >
          Detail
        </Button>
      </footer>
    </article>
  );
}
