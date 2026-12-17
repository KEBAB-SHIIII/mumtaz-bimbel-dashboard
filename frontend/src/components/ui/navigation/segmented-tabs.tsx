import { Radio, RadioGroup, Tab, TabGroup, TabList, TabPanel, TabPanels } from '@headlessui/react';
import { m } from 'motion/react';
import { useId, type ReactNode } from 'react';
import { cn } from '../../../lib/cn';

/** Pegas indikator "pil" yang meluncur (docs/design/02-tokens.md). */
const INDICATOR_SPRING = { type: 'spring', stiffness: 400, damping: 32 } as const;

export type SegmentedTone = 'primary' | 'info' | 'warning' | 'success';

const TRACK =
  'inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-border/80 bg-surface p-1 shadow-xs';
const ITEM =
  'relative inline-flex h-8 shrink-0 items-center justify-center rounded-lg px-3.5 text-sm font-medium whitespace-nowrap text-muted transition-colors duration-150 hover:bg-surface-muted/70 hover:text-text pointer-coarse:h-10 motion-reduce:transition-none focus-visible:-outline-offset-2';

const ACTIVE_TONES: Record<SegmentedTone, { indicator: string; text: string }> = {
  primary: {
    indicator: 'bg-primary-subtle ring-1 ring-inset ring-primary/25',
    text: 'data-checked:text-brand-ink data-selected:text-brand-ink data-checked:hover:bg-transparent data-selected:hover:bg-transparent',
  },
  info: {
    indicator: 'bg-info-subtle ring-1 ring-inset ring-info/25',
    text: 'data-checked:text-info-strong data-selected:text-info-strong data-checked:hover:bg-transparent data-selected:hover:bg-transparent',
  },
  warning: {
    indicator: 'bg-warning-subtle ring-1 ring-inset ring-warning/30',
    text: 'data-checked:text-warning-strong data-selected:text-warning-strong data-checked:hover:bg-transparent data-selected:hover:bg-transparent',
  },
  success: {
    indicator: 'bg-success-subtle ring-1 ring-inset ring-success/25',
    text: 'data-checked:text-success-strong data-selected:text-success-strong data-checked:hover:bg-transparent data-selected:hover:bg-transparent',
  },
};

function Indicator({ layoutId, tone = 'primary' }: { layoutId: string; tone?: SegmentedTone }) {
  return (
    <m.span
      aria-hidden
      layoutId={layoutId}
      transition={INDICATOR_SPRING}
      className={cn(
        'absolute inset-0 -z-10 rounded-[inherit] forced-colors:outline-2 forced-colors:-outline-offset-2 forced-colors:outline-solid',
        ACTIVE_TONES[tone].indicator,
      )}
    />
  );
}

export interface SegmentedOption<V extends string> {
  value: V;
  label: string;
  tone?: SegmentedTone;
}

interface SegmentedControlProps<V extends string> {
  /** Nama grup untuk pembaca layar, mis. "Rentang waktu". */
  label: string;
  options: readonly SegmentedOption<V>[];
  value: V;
  onChange: (value: V) => void;
  className?: string;
}

/**
 * Filter cepat (chip segmented): satu pilihan aktif dari beberapa opsi dengan semantik radio group
 * (panah kiri/kanan berpindah pilihan). Untuk mengganti isi tampilan, pakai `SegmentedTabs`.
 */
export function SegmentedControl<V extends string>({ label, options, value, onChange, className }: SegmentedControlProps<V>) {
  const layoutId = useId();
  return (
    <RadioGroup value={value} onChange={onChange} aria-label={label} className={cn(TRACK, 'isolate', className)}>
      {options.map((option) => {
        const tone = option.tone ?? 'primary';
        return (
          <Radio key={option.value} value={option.value} className={cn(ITEM, ACTIVE_TONES[tone].text, 'cursor-pointer')}>
            {({ checked }) => (
              <>
                {checked && <Indicator layoutId={layoutId} tone={tone} />}
                {option.label}
              </>
            )}
          </Radio>
        );
      })}
    </RadioGroup>
  );
}

export interface SegmentedTab {
  key: string;
  label: string;
  content: ReactNode;
}

interface SegmentedTabsProps {
  label: string;
  tabs: readonly SegmentedTab[];
  selectedIndex?: number;
  onChange?: (index: number) => void;
  className?: string;
  listClassName?: string;
}

/**
 * Tab segmented abu-abu (Ref 3) dengan indikator meluncur dan isi yang berganti: isi baru fade + naik 6px
 * 200ms. Reduced motion: hanya fade.
 */
export function SegmentedTabs({ label, tabs, selectedIndex, onChange, className, listClassName }: SegmentedTabsProps) {
  const layoutId = useId();
  return (
    <TabGroup
      {...(selectedIndex === undefined ? {} : { selectedIndex })}
      {...(onChange ? { onChange } : {})}
      className={cn('flex flex-col gap-4', className)}
    >
      <TabList aria-label={label} className={cn(TRACK, 'isolate self-start', listClassName)}>
        {tabs.map((tab) => (
          <Tab key={tab.key} className={cn(ITEM, ACTIVE_TONES.primary.text, 'cursor-pointer')}>
            {({ selected }) => (
              <>
                {selected && <Indicator layoutId={layoutId} tone="primary" />}
                {tab.label}
              </>
            )}
          </Tab>
        ))}
      </TabList>
      <TabPanels>
        {tabs.map((tab) => (
          <TabPanel key={tab.key} className="focus-visible:outline-offset-4">
            {/* Headless UI melepas panel lama seketika, jadi hanya isi baru yang beranimasi (fade + naik 6px). */}
            <m.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}>
              {tab.content}
            </m.div>
          </TabPanel>
        ))}
      </TabPanels>
    </TabGroup>
  );
}
