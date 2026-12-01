import type { ColumnDef } from '@tanstack/react-table';
import { Calendar, Clock, UserRound } from 'lucide-react';
import type { ParentBillingLine } from '@mumtaz/contracts';
import { formatDuration, formatLessonDate, formatLessonTime, formatRupiah } from '../../lib/format';

/**
 * Rincian tagihan per sesi yang dipakai bersama Penagihan Admin dan Tagihan Orang Tua.
 * `BillingLineView` = field yang aman ditampilkan ke keduanya (subset dari `BillingLine` Admin).
 */
export type BillingLineView = ParentBillingLine;

/** Kolom tabel rincian sesi (desktop); generic agar cocok untuk baris Admin maupun Orang Tua. */
export function billingLineColumns<T extends BillingLineView>(): ColumnDef<T, unknown>[] {
  return [
    { id: 'no', header: 'No', cell: ({ row }) => row.index + 1 },
    { id: 'date', header: 'Tanggal les', meta: { cardTitle: true }, cell: ({ row }) => <span className="whitespace-nowrap">{formatLessonDate(row.original.lesson_date)}</span> },
    { id: 'time', header: 'Jam', cell: ({ row }) => <span className="whitespace-nowrap">{formatLessonTime(row.original.start_time, row.original.end_time)}</span> },
    { id: 'subject', header: 'Mata pelajaran', cell: ({ row }) => <div>{row.original.subject_name}<p className="text-meta text-muted">{row.original.grade}</p></div> },
    { id: 'tutor', header: 'Tutor', cell: ({ row }) => row.original.tutor_name },
    { id: 'duration', header: 'Durasi', cell: ({ row }) => <span className="whitespace-nowrap">{formatDuration(row.original.duration_minutes)}</span> },
    { id: 'amount', header: () => <span className="block text-right">Tarif per sesi</span>, cell: ({ row }) => <span className="block text-right tabular-nums">{formatRupiah(row.original.amount)}{row.original.hourly_rate && <span className="block text-meta text-muted">{formatRupiah(row.original.hourly_rate)}/jam</span>}</span> },
  ];
}

export const BILLING_LINE_HEADERS = ['No', 'Tanggal les', 'Jam', 'Mata pelajaran', 'Tutor', 'Durasi', 'Tarif per sesi'];

interface BillingMobileCardProps {
  line: BillingLineView;
  number: number;
}

/**
 * Kartu rincian sesi khusus tampilan mobile (`< 640px`) pada Penagihan Admin & Tagihan Orang Tua.
 * Disusun menjadi 3 section ringan agar tiap sesi terpisah jelas dan nominal tarif cepat dipindai:
 * 1. Pita header (nomor sesi, tanggal les, dan pil durasi).
 * 2. Bagian isi terstruktur (strip jam + tutor dan blok mata pelajaran beraksen sage dengan badge kelas).
 * 3. Footer tarif per sesi (tarif/jam di kiri, nominal sesi tegas di kanan).
 */
export function BillingMobileCard({ line, number }: BillingMobileCardProps) {
  return (
    <article className="overflow-hidden rounded-xl border border-border/90 bg-surface shadow-xs">
      {/* Section 1: Header tanggal & durasi */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-surface-muted/45 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-primary-subtle px-1.5 py-0.5 text-meta font-semibold text-primary tabular-nums">
            #{number}
          </span>
          <h3 className="flex min-w-0 items-center gap-1.5 text-sm font-semibold leading-snug text-balance break-words text-text">
            <Calendar aria-hidden className="size-3.5 shrink-0 text-primary/80" />
            <time dateTime={line.lesson_date}>{formatLessonDate(line.lesson_date)}</time>
          </h3>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-meta font-medium text-text tabular-nums ring-1 ring-inset ring-border/75">
          <Clock aria-hidden className="size-3 shrink-0 text-muted" />
          {formatDuration(line.duration_minutes)}
        </span>
      </header>

      {/* Section 2: Detail jam, tutor, & mata pelajaran */}
      <div className="flex flex-col gap-2.5 px-3.5 py-3">
        <dl className="grid grid-cols-1 gap-2 rounded-lg border border-border/70 bg-surface-muted/50 px-3 py-2 min-[340px]:grid-cols-2 min-[340px]:gap-x-3">
          <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-meta font-medium text-muted">
              <Clock aria-hidden className="size-3.5 shrink-0 text-primary/80" />
              Jam
            </dt>
            <dd className="mt-0.5 text-sm font-medium text-text tabular-nums">
              {formatLessonTime(line.start_time, line.end_time)}
            </dd>
          </div>
          <div className="min-w-0 min-[340px]:border-s min-[340px]:border-border/70 min-[340px]:ps-3">
            <dt className="flex items-center gap-1.5 text-meta font-medium text-muted">
              <UserRound aria-hidden className="size-3.5 shrink-0 text-primary/80" />
              Tutor
            </dt>
            <dd className="mt-0.5 text-sm font-medium leading-snug break-words text-text">
              {line.tutor_name}
            </dd>
          </div>
        </dl>

        <div className="rounded-lg border border-primary/15 bg-primary-subtle/30 px-3 py-2.5">
          <div className="flex items-stretch gap-2.5">
            <span aria-hidden className="my-0.5 w-0.5 shrink-0 rounded-full bg-primary/55" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className="text-meta font-semibold text-primary">Mata pelajaran</p>
                <span className="inline-flex items-center rounded-full bg-surface/90 px-2 py-0.5 text-[11px] font-medium text-muted ring-1 ring-inset ring-border/70">
                  {line.grade}
                </span>
              </div>
              <p className="mt-1 text-sm font-medium leading-snug text-pretty break-words text-text">
                {line.subject_name}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Section 3: Footer tarif per sesi */}
      <footer className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border/75 bg-surface-muted/30 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="text-meta font-medium text-muted">Tarif per sesi</p>
          {line.hourly_rate && (
            <p className="text-meta text-muted/90 tabular-nums">{formatRupiah(line.hourly_rate)}/jam</p>
          )}
        </div>
        <p className="text-[15px] font-semibold tracking-tight text-text tabular-nums">
          {formatRupiah(line.amount)}
        </p>
      </footer>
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
