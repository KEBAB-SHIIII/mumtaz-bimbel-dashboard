import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { periodSchema } from '@mumtaz/contracts';
import { useCurrentUser } from '../../../features/auth/session';
import { apiClient } from '../../../lib/api-client';
import { cn } from '../../../lib/cn';
import { formatPeriod } from '../../../lib/format';

/** Singkatan 12 bulan bahasa Indonesia untuk sel grid 4x3 agar panjangnya seragam dan tidak membungkus baris. */
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'] as const;

/** "2026-09" -> "Sep 2026" (label ringkas untuk trigger pada layar sempit). */
function formatPeriodShort(period: string): string {
  const [y, m] = period.split('-').map(Number) as [number, number];
  return new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
}

/**
 * Mengelompokkan daftar periode `YYYY-MM` terurut ke daftar tahun unik dan himpunan cepat
 * agar grid 4x3 dapat memeriksa ketersediaan tiap bulan dalam O(1).
 */
function buildPeriodIndex(periods: string[]) {
  const availableSet = new Set(periods);
  const yearSet = new Set(periods.map((period) => period.slice(0, 4)));
  const years = Array.from(yearSet).sort();
  return { availableSet, years };
}

/**
 * Pemilih bulan `YYYY-MM` (berbasis `lesson_date`): kontrol segmen ‹ bulan › dengan popover grid 4x3 per tahun
 * ("Jan"-"Des") agar panel tetap ringkas, konsisten di semua browser, dan tidak menjulur panjang ke bawah.
 */
export function PeriodSelector({
  value,
  onChange,
  hideLabel = false,
  fullWidthOnMobile = false,
  compactOnMobile = false,
}: {
  value: string;
  onChange: (period: string) => void;
  hideLabel?: boolean;
  /** Bila `true`, kontrol melebar penuh pada `< sm` agar sejajar simetris dengan tombol aksi mobile. */
  fullWidthOnMobile?: boolean;
  /** Bila `true`, di `< sm` bulan ditulis singkat ("Sep 2026") dan lebar tombol mengikuti isi agar muat sebaris dengan kontrol lain. */
  compactOnMobile?: boolean;
}) {
  const labelId = useId();
  const triggerId = useId();
  const [browsedYear, setBrowsedYear] = useState<string | null>(null);
  const panelBodyRef = useRef<HTMLDivElement | null>(null);
  const prevYearRef = useRef<HTMLButtonElement | null>(null);
  const nextYearRef = useRef<HTMLButtonElement | null>(null);

  const stepClass =
    'grid w-9 shrink-0 cursor-pointer place-items-center text-muted transition-[background-color,color] duration-150 hover:bg-surface-muted hover:text-text active:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40 sm:pointer-coarse:w-11 focus-visible:-outline-offset-2 motion-reduce:transition-none';

  const user = useCurrentUser();
  const { data: options = [], isError, isPending } = useQuery({
    queryKey: [user.role, 'periods'],
    queryFn: async () => {
      const response = await apiClient.get<{ periods: string[] }>(`/${user.role}/periods`);
      return response.data.periods.filter((period) => periodSchema.safeParse(period).success).sort().reverse();
    },
    // Daftar periode jarang berubah; disegarkan lewat invalidasi mutasi absensi, bukan polling.
    staleTime: 5 * 60_000,
  });

  const { availableSet, years } = useMemo(() => buildPeriodIndex(options), [options]);
  const selectedYear = value.slice(0, 4);
  const defaultYear = years.includes(selectedYear) ? selectedYear : (years.at(-1) ?? selectedYear);
  const activeYear = browsedYear && years.includes(browsedYear) ? browsedYear : defaultYear;
  const activeYearIndex = years.indexOf(activeYear);
  const previousYear = activeYearIndex > 0 ? years[activeYearIndex - 1] : undefined;
  const nextYear = activeYearIndex >= 0 && activeYearIndex < years.length - 1 ? years[activeYearIndex + 1] : undefined;

  const previous = options.find((period) => period < value);
  const next = options.filter((period) => period > value).at(-1);

  /** Memindahkan fokus ke tombol/panel yang masih aktif bila tombol tahun mencapai batas dan menjadi disabled. */
  function stepYear(direction: 'prev' | 'next', keyboardTriggered: boolean) {
    if (direction === 'prev' && previousYear) {
      setBrowsedYear(previousYear);
      if (activeYearIndex - 1 === 0) {
        if (keyboardTriggered) nextYearRef.current?.focus();
        else panelBodyRef.current?.focus({ preventScroll: true });
      }
    } else if (direction === 'next' && nextYear) {
      setBrowsedYear(nextYear);
      if (activeYearIndex + 1 === years.length - 1) {
        if (keyboardTriggered) prevYearRef.current?.focus();
        else panelBodyRef.current?.focus({ preventScroll: true });
      }
    }
  }

  return (
    <div className={cn('flex flex-col gap-1.5', fullWidthOnMobile && 'w-full sm:w-auto')}>
      <span id={labelId} className={cn('text-sm font-medium text-text', hideLabel && 'sr-only')}>
        Periode
      </span>
      <div
        className={cn(
          'flex h-9 items-stretch overflow-hidden rounded-md border border-border-strong bg-surface shadow-xs sm:pointer-coarse:h-[2.875rem]',
          fullWidthOnMobile ? 'w-full sm:w-fit' : 'w-fit',
        )}
      >
        <button type="button" aria-label="Bulan sebelumnya" className={stepClass} disabled={!previous} onClick={() => previous && onChange(previous)}>
          <ChevronLeft aria-hidden className="size-4" />
        </button>
        <Popover className="flex flex-1 sm:flex-none">
          <PopoverButton
            id={triggerId}
            aria-labelledby={`${labelId} ${triggerId}`}
            onClick={() => setBrowsedYear(null)}
            className={cn(
              'group flex cursor-pointer items-center justify-center gap-2 border-x border-border px-2.5 text-sm font-medium whitespace-nowrap text-text tabular-nums transition-colors duration-150 hover:bg-surface-muted focus-visible:-outline-offset-2 data-open:bg-surface-muted sm:w-40 sm:flex-none sm:justify-between sm:px-3 motion-reduce:transition-none',
              fullWidthOnMobile ? 'min-w-0 flex-1' : compactOnMobile ? 'max-sm:px-2' : 'w-32',
            )}
          >
            {compactOnMobile ? (
              <span key={value} className="animate-pop-in motion-reduce:animate-none">
                <span aria-hidden className="sm:hidden">{formatPeriodShort(value)}</span>
                <span className="max-sm:sr-only">{formatPeriod(value)}</span>
              </span>
            ) : (
              <span key={value} className="animate-pop-in motion-reduce:animate-none">{formatPeriod(value)}</span>
            )}
            <ChevronDown aria-hidden className="size-3.5 shrink-0 text-muted max-sm:hidden transition-transform duration-200 group-data-open:rotate-180 motion-reduce:transition-none" />
          </PopoverButton>
          <PopoverPanel
            anchor={{ to: 'bottom', gap: 6, padding: 12 }}
            transition
            className="z-50 w-64 rounded-lg border border-border bg-surface p-2.5 shadow-md focus:outline-none origin-top transition duration-150 ease-out data-closed:-translate-y-1 data-closed:scale-95 data-closed:opacity-0 data-leave:duration-120 data-leave:ease-in motion-reduce:transition-none"
          >
            {({ close }) =>
              options.length === 0 ? (
                <p className="px-1.5 py-2 text-sm text-muted">
                  {isPending ? 'Memuat periode…' : isError ? 'Gagal memuat periode. Coba muat ulang halaman.' : 'Belum ada data sesi untuk memilih periode.'}
                </p>
              ) : (
                <div ref={panelBodyRef} tabIndex={-1} className="flex flex-col gap-2 focus:outline-none">
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <button
                      ref={prevYearRef}
                      type="button"
                      aria-label="Tahun sebelumnya"
                      disabled={!previousYear}
                      onClick={(event) => stepYear('prev', event.detail === 0)}
                      className="grid size-8 cursor-pointer place-items-center rounded-md text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-35 pointer-coarse:size-11 motion-reduce:transition-none"
                    >
                      <ChevronLeft aria-hidden className="size-4" />
                    </button>
                    <span className="text-sm font-semibold text-text tabular-nums">{activeYear}</span>
                    <button
                      ref={nextYearRef}
                      type="button"
                      aria-label="Tahun berikutnya"
                      disabled={!nextYear}
                      onClick={(event) => stepYear('next', event.detail === 0)}
                      className="grid size-8 cursor-pointer place-items-center rounded-md text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-35 pointer-coarse:size-11 motion-reduce:transition-none"
                    >
                      <ChevronRight aria-hidden className="size-4" />
                    </button>
                  </div>
                  <div role="group" aria-label={`Bulan tahun ${activeYear}`} className="grid grid-cols-4 gap-1.5">
                    {SHORT_MONTHS.map((shortLabel, index) => {
                      const period = `${activeYear}-${String(index + 1).padStart(2, '0')}`;
                      const isAvailable = availableSet.has(period);
                      const isSelected = period === value;
                      return (
                        <button
                          key={period}
                          type="button"
                          aria-label={formatPeriod(period)}
                          aria-pressed={isSelected}
                          disabled={!isAvailable}
                          onClick={() => {
                            if (!periodSchema.safeParse(period).success) return;
                            onChange(period);
                            close();
                          }}
                          className={cn(
                            'min-h-9 rounded-md border text-xs tabular-nums transition-colors duration-150 pointer-coarse:min-h-11 motion-reduce:transition-none',
                            isSelected
                              ? 'cursor-pointer border-primary bg-primary font-semibold text-primary-foreground shadow-xs'
                              : isAvailable
                                ? 'cursor-pointer border-border bg-surface font-medium text-text hover:border-border-strong hover:bg-surface-muted active:bg-surface-muted'
                                : 'cursor-not-allowed border-transparent bg-surface-muted/40 font-normal text-muted opacity-40',
                          )}
                        >
                          {shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )
            }
          </PopoverPanel>
        </Popover>
        <button type="button" aria-label="Bulan berikutnya" className={stepClass} disabled={!next} onClick={() => next && onChange(next)}>
          <ChevronRight aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}
