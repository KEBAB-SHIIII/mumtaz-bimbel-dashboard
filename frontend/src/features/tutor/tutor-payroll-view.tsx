import { CalendarCheck, CalendarClock, Wallet } from 'lucide-react';
import type { TutorPayrollResponse } from '@mumtaz/contracts';
import { EmptyState } from '../../components/ui/feedback/states';
import { CountUp } from '../../components/ui/motion/count-up';
import { Card } from '../../components/ui/surfaces/layout-primitives';
import { formatPeriod } from '../../lib/format';
import { PayrollSessionLines, PayrollWarnings, rupiahCount } from '../shared/payroll-view';

/**
 * Honor Saya (Tutor; Calm Editorial Workspace):
 * Hanya menampilkan pendapatan bersih setelah potongan admin dan komposisi sesi —
 * tanpa nominal kotor, tanpa rincian potongan admin, dan tanpa klaim status pembayaran.
 */
export function TutorPayrollView({ payroll }: { payroll: TutorPayrollResponse }) {
  const totalSessions = payroll.counted_sessions + payroll.not_counted_sessions;
  const countedPercent = totalSessions > 0 ? Math.round((payroll.counted_sessions / totalSessions) * 100) : 0;

  return (
    <>
      <PayrollWarnings warnings={payroll.warnings} />

      <div className="@container">
        <div className="grid grid-cols-1 gap-4 @2xl:grid-cols-[1.45fr_1fr]">
          {/* Kartu Utama Kiri: <dl> valid dengan satu <div> pembungkus langsung label & nominal */}
          <dl className="flex flex-col justify-between rounded-xl border border-primary/20 bg-primary-subtle/30 p-5 shadow-xs">
            <div className="flex h-full flex-col justify-between">
              <dt className="flex items-center gap-2 text-sm font-medium text-text/90">
                <Wallet aria-hidden className="size-4 shrink-0 text-primary" />
                Pendapatan bersih bulan ini
              </dt>
              <dd className="mt-3">
                <span className="block text-3xl font-semibold tracking-tight text-text tabular-nums">
                  <CountUp {...rupiahCount(payroll.net_amount)} />
                </span>
                <span className="mt-2 block text-meta text-muted">Setelah potongan admin</span>
              </dd>
            </div>
          </dl>

          {/* Kartu Kanan: Komposisi Sesi (<dl> valid untuk 2 metrik + bar rasio proporsi di luar <dl>) */}
          <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5 shadow-xs">
            <dl className="grid grid-cols-2 gap-4">
              <div className="min-w-0">
                <dt className="flex items-center gap-1.5 text-meta font-medium text-muted">
                  <CalendarCheck aria-hidden className="size-3.5 shrink-0 text-success" />
                  <span className="truncate">Sesi valid (dihitung)</span>
                </dt>
                <dd className="mt-1.5 text-2xl font-semibold text-text tabular-nums">
                  <CountUp value={payroll.counted_sessions} />
                </dd>
              </div>
              <div className="min-w-0 border-s border-border ps-4">
                <dt className="flex items-center gap-1.5 text-meta font-medium text-muted">
                  <CalendarClock aria-hidden className="size-3.5 shrink-0 text-muted" />
                  <span className="truncate">Sesi belum dihitung</span>
                </dt>
                <dd className="mt-1.5 text-2xl font-semibold text-text tabular-nums">
                  <CountUp value={payroll.not_counted_sessions} />
                </dd>
              </div>
            </dl>

            <div className="mt-4 border-t border-border pt-3">
              <div className="flex items-center justify-between gap-2 text-meta text-muted tabular-nums">
                <span>
                  {totalSessions > 0
                    ? `${payroll.counted_sessions} dari ${totalSessions} sesi dihitung`
                    : 'Belum ada sesi tercatat bulan ini'}
                </span>
                {totalSessions > 0 && <span className="font-medium text-text">{countedPercent}%</span>}
              </div>
              <div aria-hidden className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                <div
                  className="h-full rounded-full bg-success transition-[width] duration-300 motion-reduce:transition-none"
                  style={{ width: `${countedPercent}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {payroll.sessions.length === 0 ? (
        <Card>
          <EmptyState title="Belum ada sesi" description={`Tidak ada sesi pada ${formatPeriod(payroll.period)}.`} />
        </Card>
      ) : (
        <Card title="Rincian honor">
          <PayrollSessionLines
            caption="Rincian honor per sesi"
            amountLabel="Honor (bersih)"
            rows={payroll.sessions.map((line) => ({ ...line, amount: line.net_amount }))}
          />
        </Card>
      )}
    </>
  );
}
