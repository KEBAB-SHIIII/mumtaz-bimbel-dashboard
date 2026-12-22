import type { ColumnDef } from '@tanstack/react-table';
import type { ParentBillingLine } from '@mumtaz/contracts';
import { Button } from '../../components/ui/actions/button';
import { formatDuration, formatLessonDate, formatLessonTime, formatRupiah, formatShortDate } from '../../lib/format';
import { SessionPaymentBadge } from './payment-badge';
import { SubjectBadge } from './subject-icon';

/**
 * Rincian tagihan per sesi yang dipakai bersama Penagihan Admin dan Tagihan Orang Tua.
 * `BillingLineView` = field yang aman ditampilkan ke keduanya (subset dari `BillingLine` Admin).
 */
export type BillingLineView = ParentBillingLine;

export interface BillingLineActions<T extends BillingLineView> {
  onMark: (line: T) => void;
  onCancel: (line: T) => void;
}

export const BILLING_CANCEL_BUTTON_CLASS = 'border border-danger/35 bg-danger-subtle text-danger-strong hover:bg-danger/15';

function sessionAriaSuffix(line: BillingLineView): string {
  return `${formatLessonDate(line.lesson_date)} ${line.subject_name}`;
}

function SessionActionButtons<T extends BillingLineView>({ line, actions }: { line: T; actions: BillingLineActions<T> }) {
  const suffix = sessionAriaSuffix(line);
  if (line.payment.status === 'paid') {
    return (
      <Button
        variant="danger-ghost"
        size="sm"
        className={BILLING_CANCEL_BUTTON_CLASS}
        aria-label={`Batalkan lunas sesi ${suffix}`}
        onClick={() => actions.onCancel(line)}
      >
        Batalkan
      </Button>
    );
  }
  if (line.payment.status === 'unpaid') {
    return (
      <Button variant="primary" size="sm" aria-label={`Tandai lunas sesi ${suffix}`} onClick={() => actions.onMark(line)}>
        Lunas
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button variant="primary" size="sm" aria-label={`Perbarui lunas sesi ${suffix}`} onClick={() => actions.onMark(line)}>
        Perbarui
      </Button>
      <Button
        variant="danger-ghost"
        size="sm"
        className={BILLING_CANCEL_BUTTON_CLASS}
        aria-label={`Batalkan lunas sesi ${suffix}`}
        onClick={() => actions.onCancel(line)}
      >
        Batalkan
      </Button>
    </div>
  );
}

/** Kolom tabel rincian sesi (desktop); generic agar cocok untuk baris Admin maupun Orang Tua. */
export function billingLineColumns<T extends BillingLineView>(options?: {
  actions?: BillingLineActions<T>;
}): ColumnDef<T, unknown>[] {
  const actions = options?.actions;
  const columns: ColumnDef<T, unknown>[] = [
    { id: 'no', header: 'No', cell: ({ row }) => row.index + 1 },
    { id: 'date', header: 'Tanggal les', meta: { cardTitle: true }, cell: ({ row }) => <span className="whitespace-nowrap">{formatLessonDate(row.original.lesson_date)}</span> },
    { id: 'time', header: 'Jam', cell: ({ row }) => <span className="whitespace-nowrap">{formatLessonTime(row.original.start_time, row.original.end_time)}</span> },
    { id: 'subject', header: 'Mata pelajaran', cell: ({ row }) => <div>{row.original.subject_name}<p className="text-meta text-muted">{row.original.grade}</p></div> },
    { id: 'tutor', header: 'Tutor', cell: ({ row }) => row.original.tutor_name },
    { id: 'duration', header: 'Durasi', cell: ({ row }) => <span className="whitespace-nowrap">{formatDuration(row.original.duration_minutes)}</span> },
    { id: 'amount', header: () => <span className="block text-right">Tarif per sesi</span>, cell: ({ row }) => <span className="block text-right tabular-nums">{formatRupiah(row.original.amount)}{row.original.hourly_rate && <span className="block text-meta text-muted">{formatRupiah(row.original.hourly_rate)}/jam</span>}</span> },
    { id: 'status', header: 'Status bayar', cell: ({ row }) => <SessionPaymentBadge payment={row.original.payment} variant="caption" /> },
  ];

  if (actions) {
    columns.push({
      id: 'actions',
      header: () => <span className="block text-right">Aksi</span>,
      meta: { stickyRight: true },
      cell: ({ row }) => (
        <div className="flex justify-end">
          <SessionActionButtons line={row.original} actions={actions} />
        </div>
      ),
    });
  }

  return columns;
}

export const BILLING_LINE_HEADERS = ['No', 'Tanggal les', 'Jam', 'Mata pelajaran', 'Tutor', 'Durasi', 'Tarif per sesi', 'Status bayar'];

interface BillingMobileCardProps<T extends BillingLineView = BillingLineView> {
  line: T;
  actions?: BillingLineActions<T>;
}

/**
 * Baris rincian sesi khusus mobile (`< 640px`) pada Penagihan Admin & Tagihan Orang Tua.
 * Dua tingkat agar cepat dipindai: mapel + tarif di atas, lalu tanggal · jam · tutor + status bayar di bawah.
 * Tarif per jam hanya ditampilkan bila durasi bukan 60 menit (selain itu sama dengan tarif sesi).
 */
export function BillingMobileCard<T extends BillingLineView>({ line, actions }: BillingMobileCardProps<T>) {
  const showHourly = Boolean(line.hourly_rate) && line.duration_minutes !== 60;
  return (
    <article className="rounded-xl border border-border/80 bg-surface px-3.5 py-3 shadow-xs">
      <div className="flex items-start gap-3">
        <SubjectBadge name={line.subject_name} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="min-w-0 text-sm font-semibold leading-snug break-words text-text">{line.subject_name}</h3>
            <p className="shrink-0 text-sm font-semibold text-text tabular-nums">{formatRupiah(line.amount)}</p>
          </div>
          <div className="mt-1 flex items-center justify-between gap-3">
            <p className="min-w-0 text-meta leading-snug text-muted">
              <time dateTime={line.lesson_date}>{formatShortDate(line.lesson_date)}</time>
              {' · '}
              <span className="tabular-nums">{formatLessonTime(line.start_time, line.end_time)}</span>
              {' · '}
              <span className="whitespace-nowrap">Tutor {line.tutor_name}</span>
              {showHourly && line.hourly_rate && (
                <span className="tabular-nums">{` · ${formatDuration(line.duration_minutes)} × ${formatRupiah(line.hourly_rate)}/jam`}</span>
              )}
            </p>
            <span className="shrink-0">
              <SessionPaymentBadge payment={line.payment} variant="caption" />
            </span>
          </div>
        </div>
      </div>
      {actions && (
        <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2 border-t border-border/60 pt-2.5">
          <SessionActionButtons line={line} actions={actions} />
        </div>
      )}
    </article>
  );
}

interface BillingMobileSummaryProps {
  sessions: number;
  totalAmount: string;
  /** Default "Total tagihan"; "Subtotal" untuk rincian satu anak di kartu keluarga Admin. */
  label?: string;
}

/** Ringkasan total tagihan khusus tampilan mobile di bawah daftar kartu rincian sesi. */
export function BillingMobileSummary({ sessions, totalAmount, label = 'Total tagihan' }: BillingMobileSummaryProps) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-primary/20 bg-primary-subtle/35 px-3.5 py-3">
      <div className="min-w-0">
        <p className="text-meta font-semibold text-primary">{label}</p>
        <p className="text-meta text-muted tabular-nums">{sessions} sesi</p>
      </div>
      <p className="text-base font-semibold tracking-tight text-text tabular-nums">
        {formatRupiah(totalAmount)}
      </p>
    </div>
  );
}
