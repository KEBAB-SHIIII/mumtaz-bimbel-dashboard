import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, CircleCheck, ClipboardList, ReceiptText } from 'lucide-react';
import { DataTable } from '../../components/ui/data-display/data-table';
import { EmptyState, InlineAlert } from '../../components/ui/feedback/states';
import { QueryView } from '../../components/ui/feedback/query-view';
import { SkeletonDataTable, SkeletonStatCards } from '../../components/ui/feedback/skeleton';
import { CountUp } from '../../components/ui/motion/count-up';
import { HelpPopover } from '../../components/ui/overlay/help-popover';
import { Card, PageHeader } from '../../components/ui/surfaces/layout-primitives';
import { formatPeriod, formatRupiah, formatShortDate } from '../../lib/format';
import { currentPeriod } from '../../lib/period';
import { queryKeys } from '../../lib/query-keys';
import { BILLING_LINE_HEADERS, BillingMobileCard, BillingMobileSummary, billingLineColumns } from '../shared/billing-lines';
import { PaymentBadge } from '../shared/payment-badge';
import { fetchParentBilling } from './api';
import { ChildCard, ParentPageFrame } from './parent-pages';

const columns = billingLineColumns();
const DESCRIPTION = 'Tagihan les per bulan berdasarkan tanggal les. Hanya sesi yang sudah divalidasi yang ditagihkan.';

function BillingContent({ studentId, studentName, period }: { studentId: string; studentName: string; period: string }) {
  const billing = useQuery({ queryKey: queryKeys.parent.billing(studentId, period), queryFn: () => fetchParentBilling(studentId, period) });
  const isCurrentPeriod = period === currentPeriod();

  return (
    <QueryView
      query={billing}
      skeleton={<><SkeletonStatCards count={3} /><Card><SkeletonDataTable headers={BILLING_LINE_HEADERS} rows={3} /></Card></>}
    >
      {(data) => {
        const isOverpaid = data.outstanding_amount.startsWith('-');
        const remainingAmount = isOverpaid ? data.outstanding_amount.slice(1) : data.outstanding_amount;
        const primaryTitle = isOverpaid ? 'Lebih bayar' : 'Sisa tagihan';

        return (
        <>
          <div className="@container">
            <dl className="grid grid-cols-2 gap-2.5 @xl:grid-cols-3 sm:gap-3.5">
              <div className="col-span-2 flex flex-col justify-between rounded-xl border border-primary/20 bg-primary-subtle/25 p-4 shadow-xs @xl:col-span-1 sm:p-5">
                <dt className="flex items-center justify-between gap-2 text-xs font-medium text-text/80 sm:text-sm">
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary-subtle text-primary">
                      <ReceiptText aria-hidden="true" strokeWidth={1.85} className="size-4" />
                    </span>
                    <span>{primaryTitle}</span>
                  </span>
                  <HelpPopover
                    label="Tagihan bulanan"
                    title={isCurrentPeriod ? 'Tagihan sementara' : primaryTitle}
                    align="end"
                  >
                    <p>
                      Dihitung berdasarkan tanggal les khusus untuk sesi yang sudah divalidasi. Pada bulan berjalan, total masih bersifat sementara dan dapat bertambah.
                    </p>
                    <p>
                      Status pelunasan dicatat per sesi sehingga sesi yang sudah lunas tetap tercatat Lunas meski ada sesi tambahan di bulan yang sama. Invoice dan pembayaran resmi melalui Admin.
                    </p>
                  </HelpPopover>
                </dt>
                <dd className="mt-2 flex flex-col items-start gap-1.5 sm:mt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="block text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] text-text tabular-nums sm:text-[1.75rem]">
                      <CountUp value={Number(remainingAmount)} format={(value) => formatRupiah(String(value))} />
                    </span>
                    {data.lines.length > 0 && (
                      <PaymentBadge
                        status={data.payment_status}
                        paidOn={data.paid_on}
                        outstanding={data.outstanding_amount}
                        paidSessions={data.paid_sessions}
                        totalSessions={data.sessions}
                        variant="caption"
                      />
                    )}
                  </div>
                  {data.lines.length > 0 ? (
                    <p className="text-meta text-muted tabular-nums">
                      Subtotal {formatRupiah(data.total_amount)}
                    </p>
                  ) : isCurrentPeriod ? (
                    <p className="text-meta text-muted tabular-nums">Tagihan sementara</p>
                  ) : null}
                </dd>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-3.5 shadow-xs sm:p-5">
                <dt className="flex items-center gap-2 text-xs font-medium text-muted sm:text-sm">
                  <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-lg bg-success-subtle text-success">
                    <CircleCheck aria-hidden="true" strokeWidth={1.85} className="size-4" />
                  </span>
                  <span>Sudah dibayar</span>
                </dt>
                <dd className="mt-2 sm:mt-3">
                  <span className="block text-xl font-semibold tracking-tight [overflow-wrap:anywhere] text-text tabular-nums sm:text-[1.75rem]">
                    <CountUp value={Number(data.paid_amount)} format={(value) => formatRupiah(String(value))} />
                  </span>
                  {data.paid_on ? (
                    <p className="mt-1.5 text-meta text-muted tabular-nums">Terakhir {formatShortDate(data.paid_on)}</p>
                  ) : data.lines.length > 0 ? (
                    <p className="mt-1.5 text-meta text-muted">Belum ada pembayaran</p>
                  ) : null}
                </dd>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-3.5 shadow-xs sm:p-5">
                <dt className="flex items-center gap-2 text-xs font-medium text-muted sm:text-sm">
                  <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-lg bg-info-subtle text-info">
                    <CalendarCheck aria-hidden="true" strokeWidth={1.85} className="size-4" />
                  </span>
                  <span>Sesi ditagihkan</span>
                </dt>
                <dd className="mt-2 sm:mt-3">
                  <span className="block text-xl font-semibold tracking-tight text-text tabular-nums sm:text-[1.75rem]">
                    <CountUp value={data.sessions} />
                  </span>
                  {data.sessions > 0 && (
                    <p className="mt-1.5 text-meta text-muted tabular-nums">
                      {data.payment_status === 'paid'
                        ? 'Semua sudah lunas'
                        : data.payment_status === 'mismatch'
                          ? 'Ada sesi perlu penyesuaian'
                          : data.paid_sessions > 0
                            ? `${data.paid_sessions} lunas · ${data.sessions - data.paid_sessions} belum`
                            : 'Belum ada sesi lunas'}
                    </p>
                  )}
                </dd>
              </div>
            </dl>
          </div>

          {(isCurrentPeriod || data.pending_sessions > 0) && (
            <InlineAlert tone="info" title={isCurrentPeriod ? 'Tagihan bulan ini masih sementara' : 'Ada sesi yang belum divalidasi'}>
              {isCurrentPeriod && <p>Total dapat bertambah hingga akhir bulan seiring sesi baru divalidasi.</p>}
              {data.pending_sessions > 0 && (
                <p>{data.pending_sessions} sesi masih menunggu validasi dan belum masuk tagihan.</p>
              )}
            </InlineAlert>
          )}

          {data.lines.length === 0 ? (
            <Card>
              <EmptyState title="Belum ada tagihan" description={`Belum ada sesi yang ditagihkan pada ${formatPeriod(period)}.`} />
            </Card>
          ) : (
            <section aria-labelledby="billing-lines-title" className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
              <div className="flex items-center gap-1.5 border-b border-border/75 bg-surface-muted/55 px-4 py-3.5 sm:px-5">
                <h2 id="billing-lines-title" className="flex items-center gap-2 text-card-title text-text">
                  <ClipboardList aria-hidden="true" strokeWidth={1.85} className="size-4 shrink-0 text-muted" />
                  <span>Rincian sesi</span>
                </h2>
                <HelpPopover label="Rincian sesi">
                  <p>
                    Tarif setiap baris mengikuti jenjang kelas anak saat sesi berlangsung. Perubahan jenjang kelas di masa depan tidak mengubah tagihan bulan yang sudah lewat.
                  </p>
                </HelpPopover>
              </div>
              <DataTable
                caption={`Rincian tagihan ${studentName} ${formatPeriod(period)}`}
                columns={columns}
                data={data.lines}
                getRowId={(row) => row.session_id}
                footer={['', 'Total', '', '', '', `${data.sessions} sesi`, <span key="total" className="block text-right tabular-nums">{formatRupiah(data.total_amount)}</span>, '']}
                mobileContainerClassName="bg-surface-muted/50 p-3"
                renderMobileCard={(line, index) => <BillingMobileCard line={line} number={index + 1} />}
                renderMobileFooter={() => <BillingMobileSummary sessions={data.sessions} totalAmount={data.total_amount} />}
              />
            </section>
          )}
        </>
        );
      }}
    </QueryView>
  );
}

/** Tagihan: orang tua melihat tagihan anaknya sendiri per bulan (lihat di layar; invoice resmi dari Admin). */
export function ParentBillingPage() {
  return (
    <ParentPageFrame title="Tagihan">
      {({ student, period, controls }) => (
        <>
          <PageHeader title="Tagihan" description={DESCRIPTION} />
          <ChildCard student={student}>{controls}</ChildCard>
          <BillingContent key={`${student.id}:${period}`} studentId={student.id} studentName={student.full_name} period={period} />
        </>
      )}
    </ParentPageFrame>
  );
}
