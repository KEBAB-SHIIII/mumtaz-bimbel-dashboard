import { Combobox, ComboboxButton, ComboboxInput, ComboboxOption, ComboboxOptions, Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react';
import { Check, ChevronDown } from 'lucide-react';
import { useState, type ComponentPropsWithRef, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '../../../lib/cn';

/**
 * Kontrol form: 36px desktop, 44px + font 16px di perangkat sentuh/HP (iOS tidak auto-zoom).
 * Batas memakai `border-strong` (≥ 3:1) karena border adalah satu-satunya penanda bentuk kontrol.
 */
const CONTROL_BASE =
  'w-full border border-border-strong bg-surface text-text shadow-xs placeholder:text-muted ' +
  'transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none ' +
  'hover:border-text/50 focus-visible:border-primary ' +
  'max-sm:text-base pointer-coarse:text-base ' +
  'disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-muted disabled:text-muted ' +
  'aria-[invalid=true]:border-danger';

const CONTROL = `${CONTROL_BASE} rounded-md px-3 text-sm`;

const CONTROL_HEIGHT = 'h-9 pointer-coarse:h-11';

/** `lg` (48px, sudut kartu 14px): form tunggal halaman login. */
const INPUT_SIZES = {
  md: `${CONTROL} ${CONTROL_HEIGHT}`,
  lg: `${CONTROL_BASE} h-12 rounded-lg px-4 text-base`,
} as const;

export type InputProps = ComponentPropsWithRef<'input'> & { inputSize?: keyof typeof INPUT_SIZES };

export function Input({ className, inputSize = 'md', ...props }: InputProps) {
  return <input className={cn(INPUT_SIZES[inputSize], className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(CONTROL, CONTROL_HEIGHT, 'pe-8', className)} {...props}>
      {children}
    </select>
  );
}

export interface SearchSelectItem {
  value: string;
  label: string;
  /** Keterangan kedua (mis. kelas & sekolah); ikut dicari. */
  hint?: string;
}

interface SelectFieldProps {
  id: string;
  items: SearchSelectItem[];
  /** Nilai terpilih (`''` = belum memilih). */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string | undefined;
}

export function Dropdown({ id, items, value, onChange, placeholder, invalid, describedBy }: SelectFieldProps) {
  const selected = items.find((item) => item.value === value);
  return (
    <Listbox value={value} onChange={onChange}>
      <ListboxButton
        id={id}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cn(CONTROL, CONTROL_HEIGHT, 'group flex items-center justify-between gap-2 text-start', !selected && 'text-muted')}
      >
        {selected?.label ?? placeholder}
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted transition-transform group-data-open:rotate-180 motion-reduce:transition-none" />
      </ListboxButton>
      <ListboxOptions
        anchor="bottom start"
        transition
        className="z-50 max-h-60 w-(--button-width) origin-top overflow-y-auto overscroll-contain rounded-lg border border-border bg-surface p-1 text-sm shadow-md transition duration-150 ease-out [--anchor-gap:0.25rem] data-closed:scale-95 data-closed:opacity-0 motion-reduce:transition-none"
      >
        {items.map((item) => (
          <ListboxOption key={item.value} value={item.value} className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 font-medium text-text select-none data-focus:bg-surface-muted pointer-coarse:min-h-11">
            {item.label}
            {item.value === value && <Check aria-hidden className="size-4 shrink-0 text-primary" />}
          </ListboxOption>
        ))}
      </ListboxOptions>
    </Listbox>
  );
}

/**
 * Pilihan dengan pencarian (Headless UI Combobox): ketik untuk menyaring daftar panjang
 * (mis. ratusan murid), panah/Enter untuk memilih. Hanya nilai dari daftar yang dapat dipilih.
 */
export function SearchSelect({ id, items, value, onChange, placeholder, invalid, describedBy }: SelectFieldProps) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const filtered = needle ? items.filter((item) => `${item.label} ${item.hint ?? ''}`.toLowerCase().includes(needle)) : items;
  const selected = items.find((item) => item.value === value) ?? null;

  return (
    <Combobox value={selected} onChange={(item: SearchSelectItem | null) => onChange(item?.value ?? '')} onClose={() => setQuery('')}>
      <div className="relative">
        <ComboboxInput
          id={id}
          className={cn(CONTROL, CONTROL_HEIGHT, 'pe-9')}
          placeholder={placeholder}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          autoComplete="off"
          displayValue={(item: SearchSelectItem | null) => item?.label ?? ''}
          onChange={(event) => setQuery(event.target.value)}
          // Isi pilihan terpilih (mis. "Semua murid") diseleksi penuh agar ketikan langsung menggantinya,
          // bukan tersambung jadi "Semua muridBima". Juga saat klik: di Chrome klik membatalkan seleksi fokus.
          onFocus={(event) => event.currentTarget.select()}
          onClick={(event) => event.currentTarget.select()}
        />
        <ComboboxButton aria-label="Tampilkan daftar pilihan" className="absolute inset-y-0 end-0 flex items-center px-2.5 text-muted">
          <ChevronDown aria-hidden className="size-4" />
        </ComboboxButton>
        <ComboboxOptions
          transition
          anchor="bottom start"
          // Anchor = dirender di portal: tidak terpotong kartu/dialog yang `overflow-hidden`.
          className="z-50 max-h-60 w-(--input-width) origin-top [--anchor-gap:0.25rem] overflow-auto overscroll-contain rounded-lg border border-border bg-surface p-1 text-sm shadow-md transition duration-150 ease-out empty:invisible data-closed:scale-95 data-closed:opacity-0 motion-reduce:transition-none"
        >
          {filtered.length === 0 && <div className="px-3 py-2 text-muted">Tidak ada yang cocok</div>}
          {filtered.map((item) => (
            <ComboboxOption
              key={item.value}
              value={item}
              className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 data-focus:bg-surface-muted pointer-coarse:min-h-11"
            >
              <span>
                <span className="font-medium text-text">{item.label}</span>
                {item.hint && <span className="ms-2 text-meta text-muted">{item.hint}</span>}
              </span>
              {item.value === value && <Check aria-hidden className="size-4 shrink-0 text-primary" />}
            </ComboboxOption>
          ))}
        </ComboboxOptions>
      </div>
    </Combobox>
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(CONTROL, 'min-h-24 py-2', className)} {...props} />;
}

export interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string | undefined;
  error?: string | undefined;
  children: ReactNode;
  className?: string;
}

/**
 * Label persisten + penanda wajib/opsional + hint + error di dekat field.
 * Kontrol anak wajib memakai `id`, `aria-describedby={describedBy(id)}`, dan `aria-invalid`.
 */
export function FormField({ id, label, required = false, hint, error, children, className }: FormFieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-text">
        {label}{' '}
        <span className="font-normal text-muted">{required ? '(wajib)' : '(opsional)'}</span>
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-meta text-pretty text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-meta text-pretty text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function describedBy(id: string, error?: string, hint?: string): string | undefined {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

/** Satu item pilihan pada `CheckboxGroupField`. */
export interface CheckboxOption {
  value: string;
  label: string;
  /** Ikon dekoratif opsional di sebelah kiri label pilihan (`aria-hidden="true"`). */
  icon?: ReactNode;
}

/** Kelompok/section pilihan pada `CheckboxGroupField` mode grid seragam. */
export interface CheckboxOptionGroup {
  key: string;
  label: string;
  /** Ikon dekoratif opsional untuk header section (`aria-hidden="true"`). */
  icon?: ReactNode;
  options: CheckboxOption[];
}

interface CheckboxGroupFieldProps {
  id: string;
  legend: string;
  required?: boolean;
  hint?: string | undefined;
  error?: string | undefined;
  /** Daftar pilihan datar (kompatibilitas lama bila tidak memakai `groups`). */
  options?: CheckboxOption[];
  /** Daftar pilihan terkelompok per section dengan grid ukuran seragam. */
  groups?: CheckboxOptionGroup[];
  /** Jumlah kolom maksimum pada mode `groups`: `'default'` (1/2/3 kolom) atau `'compact'` (1/2 kolom untuk panel sempit). */
  columns?: 'default' | 'compact';
  value: readonly string[];
  onChange: (value: string[]) => void;
  /** Batas jumlah pilihan; pilihan lain dinonaktifkan saat batas tercapai. */
  max?: number;
  className?: string;
}

/**
 * Merender satu kartu checkbox pilihan yang aksesibel dengan ring fokus keyboard dan target sentuh 44px.
 * Mode `uniform` membuat lebar penuh mengikuti sel grid agar seluruh pilihan sejajar rapi dan membungkus teks panjang.
 */
function renderCheckboxOption({
  option,
  checked,
  full,
  uniform,
  onToggle,
}: {
  option: CheckboxOption;
  checked: boolean;
  full: boolean;
  uniform: boolean;
  onToggle: (value: string, checked: boolean) => void;
}) {
  return (
    <label
      key={option.value}
      className={cn(
        uniform
          ? 'group flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm leading-snug transition-colors duration-150 pointer-coarse:min-h-11 motion-reduce:transition-none'
          : 'group inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm transition-colors duration-150 pointer-coarse:min-h-11 motion-reduce:transition-none',
        'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring',
        checked
          ? 'border-primary bg-primary-subtle font-medium text-text shadow-xs'
          : full
            ? 'cursor-not-allowed border-border-strong bg-surface text-text opacity-50'
            : 'border-border-strong bg-surface text-text hover:border-primary/45 hover:bg-surface-muted/70',
      )}
    >
      <input
        type="checkbox"
        className="size-4 shrink-0 accent-[var(--color-primary)] focus-visible:outline-none"
        checked={checked}
        disabled={!checked && full}
        onChange={(event) => onToggle(option.value, event.target.checked)}
      />
      {option.icon}
      <span className={cn(uniform && 'min-w-0 break-words')}>{option.label}</span>
    </label>
  );
}

/**
 * Pilihan ganda (checkbox) dalam `fieldset` + `legend`, dengan penanda wajib, hint, dan error.
 * Mendukung daftar datar (`options`) maupun daftar terkelompok per section (`groups`) dalam grid seragam.
 */
export function CheckboxGroupField({
  id,
  legend,
  required = false,
  hint,
  error,
  options = [],
  groups,
  columns = 'default',
  value,
  onChange,
  max,
  className,
}: CheckboxGroupFieldProps) {
  const full = max !== undefined && value.length >= max;
  const toggle = (option: string, checked: boolean) =>
    onChange(checked ? [...value, option] : value.filter((selected) => selected !== option));
  const visibleGroups = groups ? groups.filter((group) => group.options.length > 0) : null;

  return (
    <fieldset className={cn('min-w-0 flex flex-col gap-1.5', className)} aria-describedby={describedBy(id, error, hint)} aria-invalid={Boolean(error) || undefined}>
      <legend className="mb-1.5 text-sm font-medium text-text">
        {legend} <span className="font-normal text-muted">{required ? '(wajib)' : '(opsional)'}</span>
      </legend>
      {visibleGroups ? (
        <div className="flex flex-col gap-3">
          {visibleGroups.map((group) => {
            const headingId = `${id}-group-${group.key}`;
            return (
              <div
                key={group.key}
                role="group"
                aria-labelledby={headingId}
                className="@container flex flex-col gap-2 rounded-lg border border-border bg-surface-muted/40 p-3"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted">
                  {group.icon}
                  <p id={headingId}>{group.label}</p>
                </div>
                <div className={cn('grid grid-cols-1 gap-2 @[26rem]:grid-cols-2', columns === 'default' && '@[40rem]:grid-cols-3')}>
                  {group.options.map((option) =>
                    renderCheckboxOption({
                      option,
                      checked: value.includes(option.value),
                      full,
                      uniform: true,
                      onToggle: toggle,
                    }),
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {options.map((option) =>
            renderCheckboxOption({
              option,
              checked: value.includes(option.value),
              full,
              uniform: false,
              onToggle: toggle,
            }),
          )}
        </div>
      )}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-meta text-pretty text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-meta text-pretty text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
