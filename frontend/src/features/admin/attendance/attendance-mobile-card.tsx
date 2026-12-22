import { AlertTriangle, ChevronRight, Trash2 } from 'lucide-react';
import type { AdminAttendanceListItem } from '@mumtaz/contracts';
import { Button } from '../../../components/ui/actions/button';
import { ValidityBadge } from '../../../components/ui/data-display/status-badge';
import { cn } from '../../../lib/cn';
import { formatDuration, formatLessonDate, formatLessonTime, formatShortDate } from '../../../lib/format';
import { SubjectBadge } from '../../shared/subject-icon';
import { FINDING_LABEL } from './finding-list';

interface AttendanceMobileCardProps {
  item: AdminAttendanceListItem;
  isActive: boolean;
  panelId?: string | undefined;
  onOpenDetail: (trigger: HTMLElement) => void;
  onDelete: () => void;
}

/**
 * Kartu sesi ringkas khusus mobile (`< 640px`) pada Data Absensi Admin, senada dengan kartu Riwayat Mengajar:
 * mapel + status di atas, murid · kelas · sekolah, lalu tanggal · jam · tutor · durasi, dan temuan bila ada.
 * Seluruh kartu membuka detail sesi; tombol Hapus (status Ditolak) berada di atas lapisan klik kartu.
 */
export function AttendanceMobileCard({ item, isActive, panelId, onOpenDetail, onDelete }: AttendanceMobileCardProps) {
  const sessionLabel = `${item.student_name} ${formatLessonDate(item.lesson_date)}`;
  const findingLabels = [
    ...new Set(item.findings.filter((f) => f.review_status !== 'superseded').map((f) => FINDING_LABEL[f.finding_type])),
  ];

  return (
    <article
      className={cn(
        'relative flex items-start gap-3 rounded-xl border bg-surface px-3.5 py-3 shadow-xs transition-colors duration-150 hover:bg-surface-muted/50 motion-reduce:transition-none',
        isActive ? 'border-primary/45 ring-1 ring-primary/20' : 'border-border/80',
      )}
    >
      <button
        type="button"
        title="Detail sesi"
        aria-label={`Detail sesi ${sessionLabel}`}
        aria-expanded={isActive}
        aria-controls={panelId}
        onClick={(event) => onOpenDetail(event.currentTarget)}
        className="absolute inset-0 rounded-[inherit] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      />
      <SubjectBadge name={item.subject_name} size="sm" />
      <div className="pointer-events-none min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 text-sm font-semibold leading-snug break-words text-text">{item.subject_name}</h3>
          <span className="shrink-0">
            <ValidityBadge validity={item.validity} variant="caption" />
          </span>
        </div>
        <p className="mt-0.5 text-meta leading-relaxed text-muted">
          <span className="font-medium text-text">{item.student_name}</span>
          {' · '}
          <span className="whitespace-nowrap">{item.grade}</span>
          {' · '}
          {item.school_name}
        </p>
        <p className="text-meta leading-relaxed text-muted">
          <time dateTime={item.lesson_date} className="whitespace-nowrap">
            {formatShortDate(item.lesson_date)}
          </time>
          {' · '}
          <span className="whitespace-nowrap tabular-nums">{formatLessonTime(item.start_time, item.end_time)}</span>
          {' · '}
          <span className="whitespace-nowrap">Tutor {item.tutor_name}</span>
          {' · '}
          <span className="whitespace-nowrap tabular-nums">{formatDuration(item.duration_minutes)}</span>
        </p>
        {findingLabels.length > 0 && (
          <p className="mt-1.5 flex items-start gap-1.5 text-meta leading-snug text-warning-strong">
            <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            <span className="min-w-0">
              <span className="font-semibold">Temuan:</span> {findingLabels.join(', ')}
            </span>
          </p>
        )}
        {item.validity === 'rejected' && (
          <div className="pointer-events-auto relative z-10 mt-2">
            <Button
              variant="danger-ghost"
              size="sm"
              icon={<Trash2 aria-hidden className="size-4" />}
              title="Hapus sesi"
              aria-label={`Hapus sesi ${sessionLabel}`}
              onClick={onDelete}
              className="-ms-2"
            >
              Hapus
            </Button>
          </div>
        )}
      </div>
      <ChevronRight aria-hidden className="pointer-events-none size-4 shrink-0 self-center text-muted/70" />
    </article>
  );
}
