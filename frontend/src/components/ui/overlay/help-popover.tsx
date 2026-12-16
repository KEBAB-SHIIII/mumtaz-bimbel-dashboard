import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { CircleHelp } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../../lib/cn';

export interface HelpPopoverProps {
  /** Topik singkat untuk nama aksesibel (`Bantuan: <label>`) dan judul default panel. */
  label: string;
  /** Judul khusus di dalam panel bila berbeda dari `label`. */
  title?: string | undefined;
  children: ReactNode;
  /** Preferensi tepi jangkar panel terhadap ikon `?` sebelum auto-flip viewport. */
  align?: 'start' | 'end' | undefined;
  className?: string | undefined;
}

/**
 * Tombol bantuan kontekstual (`?`) berbasis Popover klik/tap (`@headlessui/react`) agar berfungsi di HP
 * maupun desktop/keyboard tanpa memenuhi layout kartu atau memicu navigasi stretched-link induk.
 */
export function HelpPopover({ label, title, children, align = 'start', className }: HelpPopoverProps) {
  return (
    <Popover className={cn('relative inline-flex shrink-0 items-center', className)}>
      <PopoverButton
        type="button"
        aria-label={`Bantuan: ${label}`}
        onClick={(event) => event.stopPropagation()}
        className="relative grid size-6 shrink-0 cursor-pointer place-items-center rounded-full text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring data-open:bg-surface-muted data-open:text-text pointer-coarse:before:absolute pointer-coarse:before:-inset-2.5 pointer-coarse:before:content-[''] motion-reduce:transition-none"
      >
        <CircleHelp aria-hidden="true" strokeWidth={1.85} className="size-4" />
      </PopoverButton>
      <PopoverPanel
        anchor={{ to: align === 'end' ? 'bottom end' : 'bottom start', gap: 6, padding: 12 }}
        transition
        onClick={(event) => event.stopPropagation()}
        className="z-50 w-[min(20rem,calc(100vw-1.5rem))] origin-top rounded-xl border border-border bg-surface p-3.5 text-sm shadow-lg transition duration-150 ease-out focus:outline-none data-closed:-translate-y-1 data-closed:scale-95 data-closed:opacity-0 data-leave:duration-120 data-leave:ease-in motion-reduce:transition-none"
      >
        <p className="text-sm font-semibold text-text">{title ?? label}</p>
        <div className="mt-1.5 space-y-1.5 text-meta leading-relaxed text-pretty text-muted">{children}</div>
      </PopoverPanel>
    </Popover>
  );
}
