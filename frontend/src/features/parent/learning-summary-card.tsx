import { AlertCircle, CheckCircle2, NotebookPen, Target, type LucideIcon } from 'lucide-react';
import { useId, useState } from 'react';
import type { LearningSummaryScope, LearningSummaryStatus, LearningSummaryView } from '@mumtaz/contracts';
import { Button } from '../../components/ui/actions/button';
import { Chip, type ChipColor } from '../../components/ui/data-display/chip';
import { InlineAlert } from '../../components/ui/feedback/states';
import { HelpPopover } from '../../components/ui/overlay/help-popover';
import { DockedSidePanel, SideDrawer, useIsDesktop } from '../../components/ui/overlay/side-panel';
import { toApiError } from '../../lib/api-error';
import { formatPeriod, formatTimestamp } from '../../lib/format';
import { ExpandableText } from './expandable-text';
import { SubjectBadge } from './subject-icon';

const MAX_COLLAPSED_SUBJECTS = 3;

const STATUS_META: Record<LearningSummaryStatus, { label: string; color: ChipColor }> = {
  very_good: { label: 'Sangat baik', color: 'lime' },
  good: { label: 'Berkembang baik', color: 'blue' },
  needs_attention: { label: 'Perlu pendampingan', color: 'orange' },
};

const POINT_CARD_TONE: Record<
  'positive' | 'attention',
  {
    headingClass: string;
    iconClass: string;
    itemDotClass: string;
    icon: LucideIcon;
  }
> = {
  positive: {
    headingClass: 'text-ink-teal',
    iconClass: 'text-ink-teal',
    itemDotClass: 'bg-ink-teal/70',
    icon: CheckCircle2,
  },
  attention: {
    headingClass: 'text-ink-amber',
    iconClass: 'text-ink-amber',
    itemDotClass: 'bg-ink-amber/70',
    icon: AlertCircle,
  },
};

/** Blok catatan asli dari tutor yang diletakkan di bagian atas panel ringkasan sesi. */
function TutorNoteBlock({ note, tutorName }: { note: string; tutorName?: string | undefined }) {
  return (
    <section
      aria-label="Catatan tutor"
      className="rounded-xl border border-primary/15 bg-primary-subtle/35 px-3.5 py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-primary/15 pb-2">
        <h3 className="flex items-center gap-1.5 text-meta font-semibold text-primary">
          <NotebookPen aria-hidden="true" strokeWidth={1.85} className="size-3.5 shrink-0" />
          <span>Catatan tutor</span>
        </h3>
        {tutorName && (
          <span className="text-meta text-muted">Tutor {tutorName}</span>
        )}
      </div>
      <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-pretty [overflow-wrap:anywhere] text-text">
        {note}
      </p>
    </section>
  );
}

/** Kartu daftar poin (`Kelebihan` / `Perlu latihan`) dengan pembeda visual bersih dan terstruktur. */
function PointListCard({
  title,
  items,
  tone,
}: {
  title: string;
  items: readonly string[];
  tone: keyof typeof POINT_CARD_TONE;
}) {
  const styles = POINT_CARD_TONE[tone];
  const HeaderIcon = styles.icon;
  return (
    <section
      aria-label={title}
      className="rounded-xl border border-border bg-surface px-3.5 py-3"
    >
      <div className="flex items-center gap-2 border-b border-border/60 pb-2">
        <HeaderIcon aria-hidden="true" strokeWidth={1.85} className={`size-4 shrink-0 ${styles.iconClass}`} />
        <h3 className={`text-meta font-semibold ${styles.headingClass}`}>{title}</h3>
      </div>
      <ul className="mt-2.5 space-y-2">
        {items.map((item, idx) => (
          <li key={idx} className="flex items-start gap-2.5 text-sm leading-relaxed text-pretty text-text">
            <span
              aria-hidden
              className={`mt-[0.4375rem] size-1.5 shrink-0 rounded-full ${styles.itemDotClass}`}
            />
            <span className="min-w-0 flex-1">{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Blok penutup `Fokus berikutnya` khusus panel ringkasan per sesi. */
function NextFocusBlock({ text }: { text: string }) {
  return (
    <section
      aria-label="Fokus berikutnya"
      className="rounded-xl border border-primary/20 bg-surface-muted/60 px-3.5 py-3"
    >
      <div className="flex items-center gap-2 border-b border-border/70 pb-2">
        <Target aria-hidden="true" strokeWidth={1.85} className="size-4 shrink-0 text-primary" />
        <h3 className="text-meta font-semibold text-text">Fokus berikutnya</h3>
      </div>
      <p className="mt-2.5 text-sm leading-relaxed text-pretty text-text">{text}</p>
    </section>
  );
}

/**
 * Isi detail ringkasan tutor yang dipakai bersama oleh:
 * - Panel ringkasan bulanan di Beranda (`MonthlyLearningSummaryCard`, `scope="monthly"`)
 * - Panel samping ringkasan per sesi di Catatan Belajar (`SessionSummaryPanel`, `scope="session"`)
 *
 * Beri `key={sessionId}` saat berganti sesi agar state lipat-buka daftar mapel ter-reset otomatis.
 */
function SummaryBody({
  scope,
  summary,
  isLoading,
  error,
  onGenerate,
  compact = false,
  tutorNote,
  tutorName,
}: {
  scope: LearningSummaryScope;
  summary: LearningSummaryView;
  isLoading: boolean;
  error: unknown;
  onGenerate: () => void;
  compact?: boolean;
  tutorNote?: string | null | undefined;
  tutorName?: string | undefined;
}) {
  const [expanded, setExpanded] = useState(false);
  const statusMeta = STATUS_META[summary.overall_status];
  const hasManySubjects = summary.subjects_covered.length > MAX_COLLAPSED_SUBJECTS;
  const visibleSubjects =
    hasManySubjects && !expanded
      ? summary.subjects_covered.slice(0, MAX_COLLAPSED_SUBJECTS)
      : summary.subjects_covered;
  const trimmedNote = tutorNote?.trim();

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Chip variant="bold" color={statusMeta.color}>
            {statusMeta.label}
          </Chip>
          {summary.is_stale && (
            <Chip variant="caption" color="yellow">
              Ada catatan tutor terbaru
            </Chip>
          )}
        </div>
        {summary.is_stale && (
          <Button
            variant="secondary"
            size="sm"
            loading={isLoading}
            onClick={onGenerate}
          >
            Perbarui ringkasan
          </Button>
        )}
      </div>

      {error ? (
        <InlineAlert tone="danger" title="Gagal memperbarui ringkasan">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{toApiError(error).message}</span>
            <Button
              variant="secondary"
              size="sm"
              loading={isLoading}
              onClick={onGenerate}
            >
              Coba lagi
            </Button>
          </div>
        </InlineAlert>
      ) : null}

      {scope === 'session' ? (
        trimmedNote ? <TutorNoteBlock note={trimmedNote} tutorName={tutorName} /> : null
      ) : (
        <section
          aria-label="Ringkasan perkembangan"
          className="rounded-xl border border-border bg-surface px-3.5 py-3"
        >
          <h3 className="text-meta font-semibold text-text">Ringkasan perkembangan</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-pretty text-text">{summary.summary}</p>
        </section>
      )}

      {(summary.strengths.length > 0 || summary.areas_to_improve.length > 0) && (
        <div className={compact ? 'flex flex-col gap-3' : 'grid gap-3 sm:grid-cols-2'}>
          {summary.strengths.length > 0 && (
            <PointListCard title="Kelebihan" items={summary.strengths} tone="positive" />
          )}
          {summary.areas_to_improve.length > 0 && (
            <PointListCard title="Perlu latihan" items={summary.areas_to_improve} tone="attention" />
          )}
        </div>
      )}

      {summary.subjects_covered.length > 0 && (
        <section aria-label="Ringkasan per mata pelajaran" className="flex flex-col gap-2">
          <h3 className="text-meta font-semibold text-text">Ringkasan per mata pelajaran</h3>
          <ul className="divide-y divide-border/80 overflow-hidden rounded-xl border border-border bg-surface">
            {visibleSubjects.map((item) => (
              <li
                key={item.subject_name}
                className="flex items-start gap-2.5 px-3.5 py-3"
              >
                <SubjectBadge name={item.subject_name} size="sm" className="mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-text">{item.subject_name}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-pretty text-muted">{item.highlight}</p>
                </div>
              </li>
            ))}
          </ul>
          {hasManySubjects && (
            <div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setExpanded((prev) => !prev)}
              >
                {expanded
                  ? 'Tampilkan lebih ringkas'
                  : `Lihat semua (${summary.subjects_covered.length} mapel)`}
              </Button>
            </div>
          )}
        </section>
      )}

      {scope === 'session' && <NextFocusBlock text={summary.summary} />}

      <p className="border-t border-border/60 pt-3 text-meta text-muted">
        Diperbarui {formatTimestamp(summary.generated_at)} · Dari catatan tutor.
      </p>
    </div>
  );
}

export interface MonthlyLearningSummaryCardProps {
  period: string;
  approvedSessionCount: number;
  summary: LearningSummaryView | null;
  isGenerating: boolean;
  error: unknown;
  onGenerate: () => void;
}

/**
 * Kartu ringkasan bulanan di Beranda Orang Tua.
 * Detail lengkap dibuka pada sidebar kanan terluar `AppShell` di desktop (`≥ 1024px`)
 * atau `SideDrawer` dari kanan pada layar kecil, selaras dengan Catatan Belajar.
 */
export function MonthlyLearningSummaryCard({
  period,
  approvedSessionCount,
  summary,
  isGenerating,
  error,
  onGenerate,
}: MonthlyLearningSummaryCardProps) {
  const [open, setOpen] = useState(false);
  const isDesktop = useIsDesktop();
  const baseId = useId();
  const triggerId = `${baseId}-monthly-trigger`;
  const panelId = `${baseId}-monthly-panel`;
  const month = formatPeriod(period).split(' ')[0];

  function closePanel() {
    setOpen(false);
    if (isDesktop) {
      document.getElementById(triggerId)?.focus();
    }
  }

  const retry = error ? (
    <InlineAlert tone="danger" title={summary ? 'Gagal memperbarui ringkasan' : 'Ringkasan belum dapat ditampilkan'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>{toApiError(error).message}</span>
        <Button variant="secondary" size="sm" loading={isGenerating} onClick={onGenerate}>
          Coba lagi
        </Button>
      </div>
    </InlineAlert>
  ) : null;

  return (
    <section aria-labelledby="monthly-summary-title" className="rounded-2xl bg-pastel-sun p-4 sm:p-5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="grid size-7 shrink-0 place-items-center rounded-lg bg-white/75 text-ink-amber"
            >
              <NotebookPen aria-hidden="true" strokeWidth={1.85} className="size-4" />
            </span>
            <h2 id="monthly-summary-title" className="text-card-title text-balance text-text">Ringkasan tutor {month}</h2>
            <HelpPopover label="Ringkasan tutor bulanan" title={`Ringkasan tutor ${month}`}>
              <p>
                Disusun dari catatan tutor pada sesi terverifikasi bulan ini untuk merangkum perkembangan, kelebihan, dan hal yang perlu dilatih.
              </p>
              <p>
                Status perkembangan menunjukkan kondisi umum (Sangat baik, Berkembang baik, atau Perlu pendampingan). Jika ada sesi baru, gunakan tombol Perbarui ringkasan.
              </p>
            </HelpPopover>
          </div>
          {summary && approvedSessionCount > 0 && (
            <p className="rounded-md bg-pastel-teal px-2 py-0.5 text-meta font-semibold text-ink-teal">{STATUS_META[summary.overall_status].label}</p>
          )}
        </div>
        {approvedSessionCount === 0 ? (
          <p className="text-sm text-pretty text-muted">Belum ada sesi terverifikasi pada {formatPeriod(period)}.</p>
        ) : summary ? (
          <>
            <ExpandableText
              text={summary.summary}
              lines={4}
              label={`Ringkasan tutor ${month}`}
              className="text-sm leading-relaxed text-pretty text-text"
              toggleClassName="text-ink-amber"
            />
            {retry}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                id={triggerId}
                variant={open && isDesktop ? 'primary' : 'secondary'}
                size="sm"
                aria-expanded={open}
                aria-controls={open && isDesktop ? panelId : undefined}
                onClick={() => setOpen((prev) => !prev)}
              >
                Baca selengkapnya
              </Button>
              {summary.is_stale && (
                <Button variant="ghost" size="sm" loading={isGenerating} onClick={onGenerate}>
                  Perbarui ringkasan
                </Button>
              )}
            </div>
            {isDesktop ? (
              open && (
                <DockedSidePanel
                  id={panelId}
                  onClose={closePanel}
                  title={`Ringkasan tutor ${formatPeriod(period)}`}
                  description="Rangkuman perkembangan belajar dari catatan tutor."
                  closeLabel="Tutup ringkasan bulanan"
                >
                  <SummaryBody
                    scope="monthly"
                    summary={summary}
                    isLoading={isGenerating}
                    error={error}
                    onGenerate={onGenerate}
                    compact
                  />
                </DockedSidePanel>
              )
            ) : (
              <SideDrawer
                open={open}
                onClose={closePanel}
                size="lg"
                title={`Ringkasan tutor ${formatPeriod(period)}`}
                description="Rangkuman perkembangan belajar dari catatan tutor."
                closeLabel="Tutup ringkasan bulanan"
              >
                <SummaryBody
                  scope="monthly"
                  summary={summary}
                  isLoading={isGenerating}
                  error={error}
                  onGenerate={onGenerate}
                  compact
                />
              </SideDrawer>
            )}
          </>
        ) : (
          <>
            <p className="text-sm text-pretty text-muted">Rangkuman perkembangan dari {approvedSessionCount} sesi belajar bulan ini.</p>
            <div>
              <Button variant="primary" size="md" loading={isGenerating} onClick={onGenerate}>
                Lihat ringkasan bulanan
              </Button>
            </div>
            {retry}
          </>
        )}
      </div>
    </section>
  );
}

export interface SessionSummaryPanelProps {
  /** ID sesi yang sedang ditampilkan; `null` berarti panel tertutup. */
  sessionId: string | null;
  /** ID HTML untuk ditautkan lewat `aria-controls` dari kartu aktif. */
  panelId: string;
  /** `true` pada layar ≥ 1024px: tampil di slot sidebar kanan terluar `AppShell`. */
  isDesktop: boolean;
  /** Subjudul sesi aktif, mis. `"28 November 2026 · Bahasa Indonesia, Bahasa Inggris"`. */
  sessionLabel: string;
  /** Catatan asli dari tutor pada sesi aktif (ditampilkan di bagian atas panel). */
  tutorNote?: string | null | undefined;
  /** Nama tutor sesi aktif (ditampilkan sebagai label ringan pada blok Catatan tutor). */
  tutorName?: string | undefined;
  summary: LearningSummaryView | undefined;
  isGenerating: boolean;
  error: unknown;
  onGenerate: () => void;
  onClose: () => void;
  /** Indeks 0-based sesi aktif dalam daftar bulan ini (untuk indikator `1 / N`). */
  currentIndex: number;
  /** Total sesi pada bulan aktif. */
  totalCount: number;
  /** Callback pindah langsung ke sesi sebelumnya; `undefined` jika sudah di sesi pertama. */
  onPrev?: (() => void) | undefined;
  /** Callback pindah langsung ke sesi berikutnya; `undefined` jika sudah di sesi terakhir. */
  onNext?: (() => void) | undefined;
}

/**
 * Panel samping ringkasan tutor untuk satu sesi di halaman Catatan Belajar.
 *
 * Perilaku responsif:
 * - **Desktop (`isDesktop === true`)**: merender `DockedSidePanel` (`<aside>`) lewat portal ke slot
 *   sidebar kanan terluar `AppShell` (tinggi penuh `h-dvh`), sehingga terpisah total dari kotak kartu
 *   dan orang tua bebas mengklik kartu sesi lain secara langsung.
 * - **Mobile/Tablet (`isDesktop === false`)**: merender `SideDrawer` dari tepi kanan agar konten
 *   tetap lega dibaca.
 *
 * Keduanya menyertakan bar navigasi `Sebelumnya / Berikutnya` di footer saat sesi > 1,
 * sehingga perpindahan antar ringkasan tidak perlu menutup panel lebih dulu.
 */
export function SessionSummaryPanel({
  sessionId,
  panelId,
  isDesktop,
  sessionLabel,
  tutorNote,
  tutorName,
  summary,
  isGenerating,
  error,
  onGenerate,
  onClose,
  currentIndex,
  totalCount,
  onPrev,
  onNext,
}: SessionSummaryPanelProps) {
  const isOpen = sessionId !== null;
  const trimmedNote = tutorNote?.trim();

  const content = summary ? (
    <SummaryBody
      key={sessionId ?? undefined}
      scope="session"
      summary={summary}
      isLoading={isGenerating}
      error={error}
      onGenerate={onGenerate}
      tutorNote={tutorNote}
      tutorName={tutorName}
      compact
    />
  ) : (
    <div className="flex flex-col gap-3.5">
      {trimmedNote && <TutorNoteBlock note={trimmedNote} tutorName={tutorName} />}
      {error ? (
        <InlineAlert tone="danger" title="Ringkasan sesi belum dapat ditampilkan">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{toApiError(error).message}</span>
            <Button
              variant="secondary"
              size="sm"
              loading={isGenerating}
              onClick={onGenerate}
            >
              Coba lagi
            </Button>
          </div>
        </InlineAlert>
      ) : (
        <p role="status" className="py-2 text-sm text-muted">
          Menyiapkan ringkasan tutor…
        </p>
      )}
    </div>
  );

  const footer =
    totalCount > 1 ? (
      <nav aria-label="Pindah sesi ringkasan" className="flex items-center justify-between gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={!onPrev}
          onClick={onPrev}
        >
          Sebelumnya
        </Button>
        <span className="text-meta font-medium text-muted tabular-nums" aria-live="polite">
          {currentIndex + 1} / {totalCount}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={!onNext}
          onClick={onNext}
        >
          Berikutnya
        </Button>
      </nav>
    ) : undefined;

  if (isDesktop) {
    if (!isOpen) return null;
    return (
      <DockedSidePanel
        id={panelId}
        title="Ringkasan tutor sesi ini"
        description={sessionLabel}
        footer={footer}
        onClose={onClose}
        closeLabel="Tutup ringkasan sesi"
      >
        {content}
      </DockedSidePanel>
    );
  }

  return (
    <SideDrawer
      open={isOpen}
      onClose={onClose}
      title="Ringkasan tutor sesi ini"
      description={sessionLabel}
      footer={footer}
      closeLabel="Tutup ringkasan sesi"
    >
      {content}
    </SideDrawer>
  );
}
