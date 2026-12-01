import { useQuery } from '@tanstack/react-query';
import type { ParentBill } from '@mumtaz/contracts';
import { Chip } from '../../components/ui/data-display/chip';
import { DataTable } from '../../components/ui/data-display/data-table';
import { EmptyState } from '../../components/ui/feedback/states';
import { QueryView } from '../../components/ui/feedback/query-view';
import { SkeletonCardList, SkeletonDataTable } from '../../components/ui/feedback/skeleton';
import { SegmentedTabs } from '../../components/ui/navigation/segmented-tabs';
import { Card, PageHeader } from '../../components/ui/surfaces/layout-primitives';
import { formatPeriod, formatRupiah } from '../../lib/format';
import { currentPeriod } from '../../lib/period';
import { queryKeys } from '../../lib/query-keys';
import { BILLING_LINE_HEADERS, BillingMobileCard, BillingMobileSummary, billingLineColumns } from '../shared/billing-lines';
import { PaymentBadge } from '../shared/payment-badge';
import { SessionDisclosure } from '../shared/session-disclosure';
import { fetchParentBilling, fetchParentBills } from './api';
import { ChildCard, ParentPageFrame } from './parent-pages';

const columns = billingLineColumns();
const DESCRIPTION = 'Tagihan les per bulan berdasarkan tanggal les. Hanya sesi yang sudah divalidasi yang ditagihkan.';

/** Rincian sesi satu bulan; dimuat saat disclosure dibuka (lazy). */
function BillLines({ studentId, studentName, period }: { studentId: string; studentName: string; period: string }) {
  const detail = useQuery({ queryKey: queryKeys.parent.billing(studentId, period), queryFn: () => fetchParentBilling(studentId, period) });
  return (
    <QueryView query={detail} skeleton={<SkeletonDataTable headers={BILLING_LINE_HEADERS} rows={2} />}>
      {(data) => (
        <DataTable
          caption={`Rincian tagihan ${studentName} ${formatPeriod(period)}`}
          columns={columns}
          data={data.lines}
          getRowId={(row) => row.session_id}
          footer={['', 'Total', '', '', '', `${data.sessions} sesi`, <span key="total" className="block text-right tabular-nums">{formatRupiah(data.total_amount)}</span>]}
          mobileContainerClassName="bg-surface-muted/50 p-3"
          renderMobileCard={(line, index) => <BillingMobileCard line={line} number={index + 1} />}
          renderMobileFooter={() => <BillingMobileSummary sessions={data.sessions} totalAmount={data.total_amount} />}
        />
      )}
    </QueryView>
  );
}

/** Kartu tagihan satu bulan: bulan, status lunas, total & sesi; rincian sesi di dalam disclosure. */
function BillCard({ bill, studentId, studentName }: { bill: ParentBill; studentId: string; studentName: string }) {
  const isCurrent = bill.period === currentPeriod();
  const headingId = `bill-${bill.period}`;
  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
      <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={headingId} className="text-card-title text-text">{formatPeriod(bill.period)}</h2>
            {isCurrent && <Chip variant="subtle" color="cyan">Sementara</Chip>}
          </div>
          <p className="mt-0.5 text-meta text-muted">
            {bill.sessions} sesi ditagihkan
            {bill.pending_sessions > 0 && ` · ${bill.pending_sessions} sesi masih menunggu validasi`}
          </p>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3 sm:flex-col sm:items-end sm:gap-1 sm:border-t-0 sm:pt-0">
          <p className="text-lg font-semibold tracking-tight text-text tabular-nums">{formatRupiah(bill.total_amount)}</p>
          <PaymentBadge status={bill.payment_status} paidOn={bill.paid_on} outstanding={bill.outstanding_amount} />
        </div>
      </div>
      <SessionDisclosure count={bill.sessions} defaultOpen={false}>
        <BillLines studentId={studentId} studentName={studentName} period={bill.period} />
      </SessionDisclosure>
    </section>
  );
}

function BillList({ bills, studentId, studentName, empty }: { bills: ParentBill[]; studentId: string; studentName: string; empty: { title: string; description: string } }) {
  if (bills.length === 0) {
    return (
      <Card>
        <EmptyState title={empty.title} description={empty.description} />
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      {bills.map((bill) => <BillCard key={bill.period} bill={bill} studentId={studentId} studentName={studentName} />)}
    </div>
  );
}

function BillsContent({ studentId, studentName }: { studentId: string; studentName: string }) {
  const bills = useQuery({ queryKey: queryKeys.parent.bills(studentId), queryFn: () => fetchParentBills(studentId) });
  return (
    <QueryView query={bills} skeleton={<Card><SkeletonCardList count={2} /></Card>}>
      {(data) => {
        // Kurang/lebih bayar tetap di tab Belum lunas agar orang tua melihat sisa yang perlu diselesaikan.
        const unpaid = data.bills.filter((bill) => bill.payment_status !== 'paid');
        const paid = data.bills.filter((bill) => bill.payment_status === 'paid');
        return (
          <SegmentedTabs
            label="Status tagihan"
            tabs={[
              {
                key: 'unpaid',
                label: `Belum lunas (${unpaid.length})`,
                content: (
                  <BillList
                    bills={unpaid}
                    studentId={studentId}
                    studentName={studentName}
                    empty={{ title: 'Semua tagihan sudah lunas', description: 'Tidak ada tagihan yang perlu dibayar saat ini.' }}
                  />
                ),
              },
              {
                key: 'paid',
                label: `Lunas (${paid.length})`,
                content: (
                  <BillList
                    bills={paid}
                    studentId={studentId}
                    studentName={studentName}
                    empty={{ title: 'Belum ada tagihan lunas', description: 'Tagihan yang sudah dibayar akan muncul di sini.' }}
                  />
                ),
              },
            ]}
          />
        );
      }}
    </QueryView>
  );
}

/** Tagihan: daftar tagihan bulanan anak, dipisah tab Belum lunas / Lunas (D-30). Invoice resmi dari Admin. */
export function ParentBillingPage() {
  return (
    <ParentPageFrame title="Tagihan" showPeriod={false}>
      {({ student, controls }) => (
        <>
          <PageHeader title="Tagihan" description={DESCRIPTION} />
          <ChildCard student={student}>{controls}</ChildCard>
          <BillsContent key={student.id} studentId={student.id} studentName={student.full_name} />
        </>
      )}
    </ParentPageFrame>
  );
}
