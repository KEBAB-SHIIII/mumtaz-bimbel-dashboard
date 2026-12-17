import { useMutation } from '@tanstack/react-query';
import { CalendarCheck, CalendarClock, Download, ReceiptText, Wallet } from 'lucide-react';
import { MAX_SUBJECTS_PER_SESSION, type TutorPayrollResponse } from '@mumtaz/contracts';
import { Button } from '../../components/ui/actions/button';
import { EmptyState, InlineAlert } from '../../components/ui/feedback/states';
import { CountUp } from '../../components/ui/motion/count-up';
import { HelpPopover } from '../../components/ui/overlay/help-popover';
import { Card } from '../../components/ui/surfaces/layout-primitives';
import { toApiError } from '../../lib/api-error';
import { saveBlob } from '../../lib/download';
import { formatPeriod } from '../../lib/format';
import { PayrollPaymentBadge } from '../shared/payment-badge';
import { PayrollSessionLines, PayrollWarnings, rupiahCount } from '../shared/payroll-view';
import { SectionIconBadge } from '../shared/subject-icon';
import { downloadMyPayrollSlip } from './api';

/**
 * Honor Saya (Tutor; Calm Editorial Workspace):
 * Hanya menampilkan pendapatan bersih setelah potongan admin, komposisi sesi, dan status pencairan
 * dari Admin beserta tombol Unduh slip gaji setelah Admin menandai selesai (Opsi 1).
 */
export function TutorPayrollView({ payroll }: { payroll: TutorPayrollResponse }) {
  const totalSessions = payroll.counted_sessions + payroll.not_counted_sessions;
  const countedPercent = totalSessions > 0 ? Math.round((payroll.counted_sessions / totalSessions) * 100) : 0;
  const download = useMutation({
    mutationFn: () => downloadMyPayrollSlip(payroll.period),
    onSuccess: ({ blob, fileName }) => saveBlob(blob, fileName),
  });

  return (
    <>
      <PayrollWarnings warnings={payroll.warnings} />

      <div className="@container">
        <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-[1.45fr_1fr] sm:gap-4">
          {/* Kartu Utama Kiri: <dl> valid dengan satu <div> pembungkus langsung label & nominal */}
          <dl className="flex flex-col justify-between rounded-xl border border-primary/20 bg-primary-subtle/30 p-4 shadow-xs sm:p-5">
            <div className="flex h-full flex-col justify-between">
              <dt className="flex items-center justify-between gap-2 text-sm font-medium text-text/90">
                <span className="flex items-center gap-2">
                  <SectionIconBadge icon={Wallet} tone="primary" />
                  <span>Pendapatan bersih bulan ini</span>
                </span>
                <HelpPopover label="Pendapatan bersih" title="Pendapatan bersih bulan ini" align="end">
                  <p>Total honor bersih setelah potongan admin dari sesi berstatus Valid pada bulan terpilih.</p>
                  <p>Status pencairan diperbarui oleh Admin. Slip gaji tersedia setelah Admin menandai pencairan bulan ini selesai.</p>
                </HelpPopover>
              </dt>
              <dd className="mt-2 sm:mt-3">
                <span className="block text-2xl font-semibold tracking-tight text-text tabular-nums sm:text-3xl">
                  <CountUp {...rupiahCount(payroll.net_amount)} />
                </span>
                <span className="mt-1.5 block text-meta text-muted sm:mt-2">Setelah potongan admin</span>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-primary/15 pt-3">
                  <PayrollPaymentBadge
                    status={payroll.payment_status}
                    paidOn={payroll.paid_on}
                    outstanding={payroll.outstanding_amount}
                    variant="caption"
                  />
                  {payroll.payment_status === 'paid' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Download aria-hidden="true" className="size-4" />}
                      loading={download.isPending}
                      onClick={() => download.mutate()}
                    >
                      Unduh slip gaji
                    </Button>
                  )}
                </div>
                {download.isError && (
                  <div className="mt-3">
                    <InlineAlert tone="danger" title="Gagal mengunduh slip gaji">
                      {toApiError(download.error).message}
                    </InlineAlert>
                  </div>
                )}
              </dd>
            </div>
          </dl>

          {/* Kartu Kanan: Komposisi Sesi (<dl> valid untuk 2 metrik + bar rasio proporsi di luar <dl>) */}
          <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-4 shadow-xs sm:p-5">
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-meta font-semibold text-muted">Komposisi sesi</p>
                <HelpPopover label="Komposisi sesi" align="end">
                  <p>Sesi valid (dihitung) adalah sesi Disetujui yang masuk ke total honor bulan ini.</p>
                  <p>
                    Sesi belum dihitung mencakup sesi Menunggu validasi dan Perlu revisi. Sesi Ditolak tidak dihitung ke honor.
                  </p>
                </HelpPopover>
              </div>
              <dl className="grid grid-cols-2 gap-3 sm:gap-4">
                <div className="min-w-0">
                  <dt className="flex items-start gap-1.5 text-meta font-medium leading-snug text-muted sm:items-center">
                    <CalendarCheck aria-hidden="true" strokeWidth={1.85} className="mt-0.5 size-3.5 shrink-0 text-success sm:mt-0 sm:size-4" />
                    <span className="break-words">Sesi valid (dihitung)</span>
                  </dt>
                  <dd className="mt-1.5 text-xl font-semibold text-text tabular-nums sm:text-2xl">
                    <CountUp value={payroll.counted_sessions} />
                  </dd>
                </div>
                <div className="min-w-0 border-s border-border ps-3 sm:ps-4">
                  <dt className="flex items-start gap-1.5 text-meta font-medium leading-snug text-muted sm:items-center">
                    <CalendarClock aria-hidden="true" strokeWidth={1.85} className="mt-0.5 size-3.5 shrink-0 text-muted sm:mt-0 sm:size-4" />
                    <span className="break-words">Sesi belum dihitung</span>
                  </dt>
                  <dd className="mt-1.5 text-xl font-semibold text-text tabular-nums sm:text-2xl">
                    <CountUp value={payroll.not_counted_sessions} />
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-3.5 border-t border-border pt-3 sm:mt-4">
              <div className="flex items-center justify-between gap-2 text-meta text-muted tabular-nums">
                <span>
                  {totalSessions > 0
                    ? `${payroll.counted_sessions} dari ${totalSessions} sesi dihitung`
                    : 'Belum ada sesi tercatat bulan ini'}
                </span>
                {totalSessions > 0 && <span className="font-medium text-text">{countedPercent}%</span>}
              </div>
              <div aria-hidden="true" className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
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
        <Card
          leading={<SectionIconBadge icon={ReceiptText} tone="neutral" />}
          title="Rincian honor"
          help={
            <HelpPopover label="Rincian honor">
              <p>
                Tarif dihitung per sesi sesuai jenjang kelas anak saat les berlangsung. Memilih 1 sampai {MAX_SUBJECTS_PER_SESSION} mapel dalam satu sesi tetap dihitung 1 sesi.
              </p>
            </HelpPopover>
          }
        >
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
