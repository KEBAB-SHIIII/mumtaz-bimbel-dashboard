import { Description, Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { X } from 'lucide-react';
import { m } from 'motion/react';
import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../../lib/cn';
import { useHeaderSlots } from '../../layout/header/header-slot';
import { Button } from '../actions/button';

/** Breakpoint desktop yang sama dengan AppShell (`lg` = 1024px). */
const DESKTOP_PANEL_QUERY = '(min-width: 64rem)';
/** Breakpoint desktop lega (`xl` = 1280px) untuk halaman bertabel lebar agar tabel tidak terjepit saat panel kanan dibuka. */
const WIDE_DOCK_PANEL_QUERY = '(min-width: 80rem)';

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
}

/**
 * Panel samping non-modal (`<aside>`) di slot kanan `AppShell` untuk desktop.
 *
 * Dirender lewat React Portal ke slot `rightPanel` tepat di bawah header dashboard sehingga:
 * - Tepi atas dan gaya bingkai (`rounded-xl border shadow-sm`) sejajar persis dengan frame utama,
 *   tidak memotong atau menempel pada header dashboard.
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
}: DockedSidePanelProps) {
  const titleId = useId();
  const rightPanelSlot = useHeaderSlots()?.rightPanel ?? null;
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);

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

  const panel = (
    <m.aside
      id={id}
      aria-labelledby={titleId}
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-sm',
        rightPanelSlot
          ? // Mode utama (di bawah header AppShell): lebar proporsional agar frame tengah tetap lega.
            'h-full w-[22.5rem] xl:w-[24rem] 2xl:w-[26rem]'
          : // Fallback aman bila komponen dipakai di luar AppShell (mis. unit test terisolasi).
            'lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6.5rem)]',
        className,
      )}
    >
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 pt-4 pb-3.5">
        <div className="min-w-0">
          <h2 id={titleId} className="text-base font-semibold text-balance text-text">
            {title}
          </h2>
          {description && (
            <p className="mt-0.5 text-sm text-pretty text-muted">{description}</p>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={closeLabel}
          className="-me-1.5 -mt-0.5 shrink-0"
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
    </m.aside>
  );

  return rightPanelSlot ? createPortal(panel, rightPanelSlot) : panel;
}
