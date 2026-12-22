import { LoaderCircle } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../../lib/cn';

type Variant = 'primary' | 'solid' | 'secondary' | 'danger' | 'danger-ghost' | 'ghost';
type Size = 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-linear-to-r from-brand-gradient-from/65 via-brand-gradient-via/50 to-brand-gradient-to/45 text-brand-ink shadow-sm ring-1 ring-inset ring-brand-border/60 hover:brightness-95',
  /** Isian penuh warna primary (CTA halaman login, gaya tombol landing page). */
  solid: 'bg-primary text-primary-foreground shadow-md shadow-primary/30 hover:brightness-90',
  secondary: 'border border-border bg-surface text-text shadow-sm hover:bg-surface-muted',
  danger: 'bg-danger text-danger-foreground shadow-sm hover:bg-danger/90',
  'danger-ghost': 'text-danger hover:bg-danger-subtle focus-visible:outline-danger',
  ghost: 'text-text hover:bg-surface-muted',
};

/**
 * Kilau sekali lewat saat kursor masuk ke tombol utama. Diadaptasi dari ReactBits "Glare Hover"
 * (https://reactbits.dev/animations/glare-hover), ditulis ulang dengan CSS + token: hanya `transform`,
 * hanya perangkat ber-mouse, mati saat reduced motion. Dekoratif (`pointer-events: none`).
 */
const GLARE =
  'overflow-hidden before:pointer-events-none before:absolute before:inset-y-0 before:start-0 before:w-1/3 before:-translate-x-[120%] ' +
  'before:bg-linear-to-r before:from-transparent before:via-primary-foreground/30 before:to-transparent ' +
  'pointer-fine:enabled:hover:before:animate-glare motion-reduce:before:hidden';

/**
 * 36px desktop (`sm` 32px); minimal 44px di perangkat sentuh ≥ 640px (docs/design/02-tokens.md).
 * HP (< 640px) memakai tinggi sentuh lebih ringkas (`sm` 32px, `md` 36px) agar tombol tidak terasa besar.
 */
const SIZES: Record<Size, string> = {
  sm: 'h-8 gap-1.5 px-3 text-sm max-sm:px-2.5 sm:pointer-coarse:h-11',
  md: 'h-9 gap-2 px-3.5 text-sm max-sm:px-3 sm:pointer-coarse:h-11',
  /** 48px: CTA tunggal halaman login. */
  lg: 'h-12 gap-2 rounded-lg px-5 text-base font-semibold',
  icon: 'size-9 sm:pointer-coarse:size-11',
  'icon-sm': 'size-8 sm:pointer-coarse:size-11',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  /** Matikan efek tekan (`scale 0.96`) di tempat yang geraknya mengganggu. */
  static?: boolean;
}

/**
 * Tombol dengan state loading: otomatis disabled agar tidak terjadi double submit. Saat loading,
 * isi tetap di tempat (opacity 0, jadi nama aksesibel tetap ada) dan spinner ditumpuk di tengah, jadi lebar tombol tidak berubah.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  static: isStatic = false,
  icon,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-md font-medium whitespace-nowrap select-none',
        'transition-[background-color,border-color,color,scale] duration-150 ease-out motion-reduce:transition-none',
        !isStatic && 'enabled:active:scale-[0.96]',
        'disabled:cursor-not-allowed disabled:opacity-60',
        VARIANTS[variant],
        (variant === 'primary' || variant === 'solid') && !isStatic && GLARE,
        SIZES[size],
        className,
      )}
      {...props}
    >
      <span className={cn('inline-flex items-center justify-center gap-[inherit]', loading && 'opacity-0')}>
        {icon}
        {children}
      </span>
      {loading && (
        <span className="absolute inset-0 grid place-items-center">
          <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
        </span>
      )}
    </button>
  );
}
