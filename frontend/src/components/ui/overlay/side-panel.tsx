import { Description, Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { m } from 'motion/react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../../lib/cn';
import { useHeaderSlots } from '../../layout/header/header-slot';
import { Button } from '../actions/button';

/** Breakpoint desktop yang sama dengan AppShell (`lg` = 1024px). */
const DESKTOP_PANEL_QUERY = '(min-width: 64rem)';
/** Breakpoint desktop lega (`xl` = 1280px) untuk halaman bertabel lebar agar tabel tidak terjepit saat panel kanan dibuka. */
const WIDE_DOCK_PANEL_QUERY = '(min-width: 80rem)';

const SIDE_PANEL_WIDTH_STORAGE_KEY = 'mumtaz:side-panel-width';
const MIN_PANEL_WIDTH = 320;
const MAX_PANEL_WIDTH = 720;
const DEFAULT_FALLBACK_WIDTH = 384;
const WIDE_PRESET_WIDTH = 560;
const KEYBOARD_RESIZE_STEP = 24;
const KEYBOARD_RESIZE_LARGE_STEP = 48;

function getMaxPanelWidth(): number {
  if (typeof window === 'undefined') return MAX_PANEL_WIDTH;
  // Sisakan minimal 45% lebar viewport agar sidebar kiri dan area konten utama tetap nyaman dibaca.
  const viewportCap = Math.floor(window.innerWidth * 0.55);
  return Math.max(MIN_PANEL_WIDTH, Math.min(MAX_PANEL_WIDTH, viewportCap));
}

function clampPanelWidth(width: number): number {
  return Math.min(getMaxPanelWidth(), Math.max(MIN_PANEL_WIDTH, Math.round(width)));
}

// Preferensi lebar tampilan saja (bukan credential/sesi), selaras dengan useSidebarCollapsed.
function readStoredPanelWidth(): number | null {
  try {
    const raw = localStorage.getItem(SIDE_PANEL_WIDTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < MIN_PANEL_WIDTH) return null;
    return clampPanelWidth(parsed);
  } catch {
    return null;
  }
}

function writeStoredPanelWidth(width: number | null) {
  try {
    if (width === null) {
      localStorage.removeItem(SIDE_PANEL_WIDTH_STORAGE_KEY);
    } else {
      localStorage.setItem(SIDE_PANEL_WIDTH_STORAGE_KEY, String(width));
    }
  } catch {
    // Abaikan bila localStorage tidak tersedia (mode privat / kebijakan browser).
  }
}

function useMediaMatch(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return () => undefined;
      }
      const media = window.matchMedia(query);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    () => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return false;
      }
      return window.matchMedia(query).matches;
    },
    () => false,
  );
}

/**
 * Mengembalikan `true` saat lebar viewport ≥ 1024px (`lg`).
 * Memakai `useSyncExternalStore` agar sinkron dengan resize layar tanpa flicker state awal.
 */
export function useIsDesktop(): boolean {
  return useMediaMatch(DESKTOP_PANEL_QUERY);
}

/**
 * Mengembalikan `true` saat lebar viewport ≥ 1280px (`xl`) — ruang cukup untuk menampung
 * sidebar kiri, tabel multi-kolom di tengah, dan `DockedSidePanel` di kanan tanpa saling tumpang tindih.
 */
export function useCanDockWidePanel(): boolean {
  return useMediaMatch(WIDE_DOCK_PANEL_QUERY);
}

export interface SidePanelSharedProps {
  /** Judul utama panel (menjadi accessible name panel). */
  title: string;
  /** Subjudul ringkas di bawah judul (mis. tanggal · mata pelajaran). */
  description?: string | undefined;
  /** Konten utama panel yang bisa di-scroll secara independen. */
  children: ReactNode;
  /** Aksi bawah yang menempel di dasar panel (mis. navigasi Sebelumnya / Berikutnya). */
  footer?: ReactNode | undefined;
  /** Callback penutup panel (tombol `×`, `Esc`, atau klik luar pada mode drawer). */
  onClose: () => void;
  /** Label tombol tutup untuk screen reader. */
  closeLabel?: string;
  /** Menahan penutupan panel (tombol `×`, `Esc`, backdrop) saat mutasi berlangsung. */
  closeDisabled?: boolean;
  /**
   * Bila `true` (default), wadah badan panel otomatis scrollable dengan padding standar.
   * Set `false` bila anak mengelola sub-header tetap (mis. TabList) + area scroll sendiri.
   */
  bodyScrollable?: boolean;
}

export interface SideDrawerProps extends SidePanelSharedProps {
  open: boolean;
  /** Lebar maksimum drawer di layar lebar. Default `'md'` (`max-w-lg`). */
  size?: 'md' | 'lg';
}

/**
 * Drawer geser dari tepi kanan berbasis Headless UI `Dialog`.
 *
 * Dipakai pada layar < 1024px (atau < 1280px untuk halaman bertabel lebar) ketika ruang horizontal
 * belum cukup untuk menempatkan sidebar kanan berdampingan dengan area konten utama.
 * `overscroll-contain` pada area konten mencegah scroll di dalam drawer ikut menggulir
 * halaman di belakangnya.
 */
export function SideDrawer({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  closeLabel = 'Tutup panel',
  closeDisabled = false,
  bodyScrollable = true,
}: SideDrawerProps) {
  return (
    <Dialog open={open} onClose={closeDisabled ? () => undefined : onClose} className="relative z-50">
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-overlay transition-opacity duration-200 ease-out data-closed:opacity-0 motion-reduce:transition-none"
      />
      <div className="fixed inset-0 flex justify-end">
        <DialogPanel
          transition
          className={cn(
            'flex h-dvh w-full flex-col bg-surface shadow-xl ring-1 ring-black/8',
            'pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pe-[env(safe-area-inset-right)]',
            'transition duration-250 ease-out data-closed:translate-x-full data-leave:duration-200 data-leave:ease-in motion-reduce:transition-none',
            size === 'lg' ? 'sm:max-w-xl' : 'sm:max-w-lg',
          )}
        >
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 pt-4 pb-3.5">
            <div className="min-w-0">
              <DialogTitle className="text-base font-semibold text-balance text-text">
                {title}
              </DialogTitle>
              {description && (
                <Description className="mt-1 text-sm text-pretty text-muted">
                  {description}
                </Description>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={closeLabel}
              className="-me-1.5 -mt-1 shrink-0"
              disabled={closeDisabled}
              onClick={onClose}
            >
              <X aria-hidden className="size-4" />
            </Button>
          </header>

          {bodyScrollable ? (
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
              {children}
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {children}
            </div>
          )}

          {footer && (
            <footer className="shrink-0 border-t border-border bg-surface-muted/40 px-5 py-3">
              {footer}
            </footer>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
}

export interface DockedSidePanelProps extends SidePanelSharedProps {
  /** ID HTML opsional untuk dihubungkan lewat `aria-controls` dari kartu pemicu. */
  id?: string | undefined;
  /** Kelas tambahan untuk penyesuaian lebar bila diperlukan. */
  className?: string | undefined;
  /** Aktifkan drag-to-resize & tombol perlebar pada mode sidebar kanan desktop. Default `true`. */
  resizable?: boolean;
}

/**
 * Panel samping non-modal (`<aside>`) di slot kanan `AppShell` untuk desktop.
 *
 * Dirender lewat React Portal ke slot `rightPanel` `AppShell` sehingga:
 * - Tinggi penuh `h-dvh` dari tepi atas hingga tepi bawah dan menempel rapi di tepi kanan
 *   dengan garis pemisah `border-s`, sejajar dengan sidebar kiri.
 * - Lebar dapat diseret langsung dari tepi kiri (`cursor-col-resize`), diubah lewat keyboard
 *   (`ArrowLeft` / `ArrowRight` / `Home` / `End`), atau diperlebar cepat lewat tombol header.
 * - Tetap berada di luar `<main>` dan div kartu — ruang baca lega serta tidak menimpa kartu.
 * - Memakai `<aside>` (bukan `<dialog>` / `role="dialog"`) karena halaman tetap interaktif
 *   sehingga pengguna bebas mengklik kartu sesi lain untuk langsung mengganti isi panel.
 *
 * Mendukung penutupan via tombol `Esc` dengan ref handler stabil agar listener tidak
 * dipasang-lepas setiap render, serta menghormati `event.defaultPrevented` (mis. Combobox).
 */
export function DockedSidePanel({
  id,
  title,
  description,
  children,
  footer,
  onClose,
  closeLabel = 'Tutup panel',
  closeDisabled = false,
  bodyScrollable = true,
  className,
  resizable = true,
}: DockedSidePanelProps) {
  const titleId = useId();
  const rightPanelSlot = useHeaderSlots()?.rightPanel ?? null;
  const canResize = resizable && Boolean(rightPanelSlot);
  const panelRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  const [customWidth, setCustomWidth] = useState<number | null>(() => readStoredPanelWidth());
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    closeDisabledRef.current = closeDisabled;
  }, [closeDisabled]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !closeDisabledRef.current) {
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  // Saat jendela diperkecil, jaga lebar panel agar tidak melewati batas 55% viewport.
  useEffect(() => {
    if (!canResize || customWidth === null) return;
    const onViewportResize = () => {
      setCustomWidth((prev) => (prev === null ? null : clampPanelWidth(prev)));
    };
    window.addEventListener('resize', onViewportResize);
    return () => window.removeEventListener('resize', onViewportResize);
  }, [canResize, customWidth]);

  // Pastikan listener & gaya kursor dibersihkan bila panel ditutup saat masih diseret.
  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
    };
  }, []);

  const commitWidth = useCallback((nextWidth: number | null) => {
    const clamped = nextWidth === null ? null : clampPanelWidth(nextWidth);
    setCustomWidth(clamped);
    writeStoredPanelWidth(clamped);
  }, []);

  const resetWidth = useCallback(() => {
    commitWidth(null);
  }, [commitWidth]);

  const maxWidth = getMaxPanelWidth();
  const effectiveWidth = canResize && customWidth !== null ? clampPanelWidth(customWidth) : null;
  const wideThreshold = Math.min(WIDE_PRESET_WIDTH - 40, maxWidth);
  const isExpanded = effectiveWidth !== null && effectiveWidth >= wideThreshold;

  const toggleWidePreset = useCallback(() => {
    if (isExpanded) {
      commitWidth(null);
    } else {
      commitWidth(WIDE_PRESET_WIDTH);
    }
  }, [commitWidth, isExpanded]);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!canResize || event.button !== 0) return;
      event.preventDefault();

      const measuredWidth = panelRef.current?.getBoundingClientRect().width ?? 0;
      const startWidth =
        measuredWidth >= MIN_PANEL_WIDTH
          ? measuredWidth
          : (effectiveWidth ?? DEFAULT_FALLBACK_WIDTH);
      const startX = event.clientX;
      let latestWidth = clampPanelWidth(startWidth);

      const previousUserSelect = document.body.style.userSelect;
      const previousCursor = document.body.style.cursor;
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'col-resize';
      setIsDragging(true);

      const onPointerMove = (moveEvent: PointerEvent) => {
        const nextWidth = clampPanelWidth(startWidth + (startX - moveEvent.clientX));
        latestWidth = nextWidth;
        setCustomWidth(nextWidth);
      };

      const stopDrag = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', stopDrag);
        window.removeEventListener('pointercancel', stopDrag);
        document.body.style.userSelect = previousUserSelect;
        document.body.style.cursor = previousCursor;
        cleanupDragRef.current = null;
        setIsDragging(false);
        writeStoredPanelWidth(latestWidth);
      };

      cleanupDragRef.current = stopDrag;
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', stopDrag);
      window.addEventListener('pointercancel', stopDrag);
    },
    [canResize, effectiveWidth],
  );

  const handleSeparatorKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (!canResize) return;
      const step = event.shiftKey ? KEYBOARD_RESIZE_LARGE_STEP : KEYBOARD_RESIZE_STEP;
      const measuredWidth = panelRef.current?.getBoundingClientRect().width ?? 0;
      const current =
        effectiveWidth ?? (measuredWidth >= MIN_PANEL_WIDTH ? measuredWidth : DEFAULT_FALLBACK_WIDTH);

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        commitWidth(current + step);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        commitWidth(current - step);
      } else if (event.key === 'Home') {
        event.preventDefault();
        commitWidth(null);
      } else if (event.key === 'End') {
        event.preventDefault();
        commitWidth(getMaxPanelWidth());
      }
    },
    [canResize, commitWidth, effectiveWidth],
  );

  const panel = (
    <m.aside
      ref={panelRef}
      id={id}
      aria-labelledby={titleId}
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      {...(effectiveWidth !== null ? { style: { width: `${effectiveWidth}px` } } : {})}
      className={cn(
        'relative flex flex-col overflow-hidden bg-surface',
        rightPanelSlot
          ? // Mode utama di slot kanan AppShell: tinggi penuh tanpa jarak, menempel di tepi kanan.
            cn(
              'h-full border-s border-border shadow-xs',
              effectiveWidth === null && 'w-[22.5rem] xl:w-[24rem] 2xl:w-[26rem]',
              !isDragging && 'transition-[width] duration-200 ease-out motion-reduce:transition-none',
            )
          : // Fallback aman bila komponen dipakai di luar AppShell (mis. unit test terisolasi).
            'rounded-xl border border-border shadow-sm lg:sticky lg:top-0 lg:max-h-dvh',
        className,
      )}
    >
      {canResize && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Ubah lebar panel"
          aria-valuemin={MIN_PANEL_WIDTH}
          aria-valuemax={maxWidth}
          aria-valuenow={effectiveWidth ?? DEFAULT_FALLBACK_WIDTH}
          tabIndex={0}
          title="Seret untuk mengubah lebar panel · Klik ganda untuk reset"
          data-dragging={isDragging ? 'true' : undefined}
          onPointerDown={handlePointerDown}
          onDoubleClick={resetWidth}
          onKeyDown={handleSeparatorKeyDown}
          className="group/resize absolute inset-y-0 start-0 z-20 flex w-2.5 cursor-col-resize touch-none items-center justify-start select-none focus-visible:outline-none"
        >
          <span
            aria-hidden
            className={cn(
              'h-full w-0.5 transition-colors duration-150',
              isDragging
                ? 'bg-primary'
                : 'bg-transparent group-hover/resize:bg-primary/50 group-focus-visible/resize:bg-primary',
            )}
          />
          <span
            aria-hidden
            className={cn(
              'ms-0.5 h-10 w-1 rounded-full transition-opacity duration-150',
              isDragging
                ? 'bg-primary opacity-100'
                : 'bg-border-strong/75 opacity-0 group-hover/resize:opacity-100 group-focus-visible/resize:opacity-100',
            )}
          />
        </div>
      )}

      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 pt-4 pb-3.5">
        <div className="min-w-0">
          <h2 id={titleId} className="text-base font-semibold text-balance text-text">
            {title}
          </h2>
          {description && (
            <p className="mt-0.5 text-sm text-pretty text-muted">{description}</p>
          )}
        </div>
        <div className="-me-1.5 -mt-0.5 flex shrink-0 items-center gap-0.5">
          {canResize && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={isExpanded ? 'Kembalikan lebar panel' : 'Perlebar panel'}
              aria-pressed={isExpanded}
              title={isExpanded ? 'Kembalikan lebar panel' : 'Perlebar panel'}
              onClick={toggleWidePreset}
            >
              {isExpanded ? (
                <Minimize2 aria-hidden className="size-4" />
              ) : (
                <Maximize2 aria-hidden className="size-4" />
              )}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={closeLabel}
            disabled={closeDisabled}
            onClick={onClose}
          >
            <X aria-hidden className="size-4" />
          </Button>
        </div>
      </header>

      {bodyScrollable ? (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {children}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {children}
        </div>
      )}

      {footer && (
        <footer className="shrink-0 border-t border-border bg-surface-muted/40 px-5 py-3">
          {footer}
        </footer>
      )}
    </m.aside>
  );

  return rightPanelSlot ? createPortal(panel, rightPanelSlot) : panel;
}
