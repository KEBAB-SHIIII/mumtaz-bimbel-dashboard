import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '../../lib/cn';

const CLAMP_CLASSES = {
  2: 'line-clamp-2',
  3: 'line-clamp-3',
  4: 'line-clamp-4',
} as const;

export interface ExpandableTextProps {
  text: string;
  /** Batas baris saat terlipat. */
  lines: keyof typeof CLAMP_CLASSES;
  /** Kelas tipografi untuk paragraf isi. */
  className?: string;
  /** Kelas warna/aksesibilitas untuk tautan tombol `Lihat selengkapnya`. */
  toggleClassName?: string;
  /** Label opsional untuk konteks pembaca layar, mis. `"Catatan tutor"`. */
  label?: string;
}

/**
 * Paragraf teks dengan batas baris (`line-clamp-*`) yang otomatis menampilkan tombol bergaris
 * bawah `Lihat selengkapnya` / `Tampilkan lebih ringkas` hanya ketika teks benar-benar terpotong.
 * Isi penuh tetap berada di DOM agar pembaca layar dan fitur cari browser (`Ctrl+F`) tetap menemukannya.
 */
export function ExpandableText({ text, lines, className, toggleClassName, label }: ExpandableTextProps) {
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);
  const textId = useId();

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || expanded) return;
    setOverflows(el.scrollHeight - el.clientHeight > 1);
  }, [text, lines, expanded]);

  useEffect(() => {
    const el = textRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (!expanded) {
        setOverflows(el.scrollHeight - el.clientHeight > 1);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded]);

  const showToggle = expanded || overflows;

  return (
    <div>
      <p
        ref={textRef}
        id={textId}
        className={cn(className, !expanded && CLAMP_CLASSES[lines])}
      >
        {text}
      </p>
      {showToggle && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={textId}
          aria-label={label ? `${expanded ? 'Tampilkan lebih ringkas' : 'Lihat selengkapnya'} ${label}` : undefined}
          onClick={() => setExpanded((prev) => !prev)}
          className={cn(
            'mt-1 inline-flex min-h-6 items-center rounded-xs text-meta font-semibold underline decoration-current/60 underline-offset-4 transition-opacity duration-150 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring pointer-coarse:min-h-11 motion-reduce:transition-none',
            toggleClassName ?? 'text-primary',
          )}
        >
          {expanded ? 'Tampilkan lebih ringkas' : 'Lihat selengkapnya'}
        </button>
      )}
    </div>
  );
}
