import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChartLine, ExternalLink } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  REGISTRATION_SOURCE_LABELS,
  type AdminDashboardCharts,
  type AdminRegistrationSources,
  type AdminRevenue,
  type AdminStudentGrowth,
} from '@mumtaz/contracts';
import { DashboardChartsSkeleton } from '../../../components/ui/feedback/skeleton';
import { FilterSelect } from '../../../components/ui/forms/filter-select';
import { Card } from '../../../components/ui/surfaces/layout-primitives';
import { useThemeColors, type ThemeColors } from '../../../hooks/use-theme-colors';
import { cn } from '../../../lib/cn';
import { formatLessonDate, formatPeriod, formatRupiah } from '../../../lib/format';
import { STREAMLIT_DASHBOARD_URL } from '../../../lib/links';
import { queryKeys } from '../../../lib/query-keys';
import {
  fetchAdminDashboardCharts,
  fetchAdminRegistrationSources,
  fetchAdminRevenue,
  fetchAdminStudentGrowth,
} from '../api';

// Warna seri pastel lembut yang konsisten dan tenang di atas permukaan putih.
const CHART_PALETTE = {
  sessions: '#7EC496',
  studentGrowth: '#6BB584',
  tutor: '#86B4E4',
  students: '#B09CD8',
  revenue: '#E2AC7E',
};

/**
 * Warna per jenjang: pastel lembut terikat ke jenjang, bukan urutan irisan.
 * Celah antar-irisan dan label legenda tetap menjadi penanda kedua.
 */
const GRADE_COLORS: Record<string, string> = {
  'PAUD–TK': CHART_PALETTE.revenue,
  'SD 1–3': CHART_PALETTE.students,
  'SD 4–6': CHART_PALETTE.sessions,
  SMP: CHART_PALETTE.tutor,
  SMA: '#E594AB',
};

/** Legenda ringkas di bawah grafik: titik kecil dan label pendek dalam satu-dua baris. */
function ChartLegend({ items }: { items: readonly { label: string; color: string; line?: 'solid' | 'dashed' }[] }) {
  return (
    <ul className="m-0 flex list-none flex-wrap justify-center gap-x-3.5 gap-y-1.5 p-0 text-meta text-muted">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5 whitespace-nowrap">
          <span
            aria-hidden
            className={cn('shrink-0', item.line ? 'w-4 border-t-2' : 'size-2 rounded-full', item.line === 'dashed' && 'border-dashed')}
            style={item.line ? { borderColor: item.color } : { background: item.color }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

const REVENUE_LEGEND = [
  { label: 'Omzet kotor', color: CHART_PALETTE.revenue },
  { label: 'Gaji tutor', color: CHART_PALETTE.tutor },
  { label: 'Pendapatan bersih bimbel', color: CHART_PALETTE.sessions },
];

const compactRupiah = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });
const formatCompactRupiah = (value: number) => `Rp${compactRupiah.format(value)}`;

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
const compactViewportQuery = '(max-width: 39.99rem)';

function subscribeMedia(query: string) {
  return (onChange: () => void) => {
    if (typeof window === 'undefined' || !window.matchMedia) return () => {};
    const media = window.matchMedia(query);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  };
}

function getMediaSnapshot(query: string) {
  return () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(query).matches;
}

const subscribeReducedMotion = subscribeMedia(reducedMotionQuery);
const getReducedMotionSnapshot = getMediaSnapshot(reducedMotionQuery);
const subscribeCompactViewport = subscribeMedia(compactViewportQuery);
const getCompactViewportSnapshot = getMediaSnapshot(compactViewportQuery);

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, getReducedMotionSnapshot, () => false);
}

function useIsCompactViewport(): boolean {
  return useSyncExternalStore(subscribeCompactViewport, getCompactViewportSnapshot, () => false);
}

function chartStyle(colors: ThemeColors, animate: boolean, compact: boolean) {
  return {
    axis: { tick: { fontSize: compact ? 11 : 12, fill: colors.muted }, tickLine: false, axisLine: false } as const,
    tooltip: {
      content: <ChartTooltip />,
      cursor: { stroke: colors.muted, strokeDasharray: '4 4' },
      isAnimationActive: animate,
      animationDuration: 220,
      animationEasing: 'ease-out',
    } as const,
    activeDot: (fill: string) => ({ r: 5, strokeWidth: 2, stroke: colors.surface, fill, className: 'chart-dot' }),
    barCursor: { fill: colors.surfaceMuted },
  };
}

interface TooltipItem {
  name?: string | number;
  value?: number | string | readonly (number | string)[];
  color?: string;
  payload?: { fill?: string };
}

/** Isi tooltip umum: label + titik warna seri + nilai tabular; muncul dengan keyframe `pop-in`. */
function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: readonly TooltipItem[]; label?: string | number }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[0.625rem] border border-border bg-surface px-3 py-2 text-meta shadow-md animate-pop-in motion-reduce:animate-none">
      {label !== undefined && label !== '' && <p className="font-semibold text-text">{label}</p>}
      <dl className="mt-0.5 flex flex-col gap-0.5">
        {payload.map((item) => (
          <div key={String(item.name)} className="flex items-center gap-2">
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: item.color ?? item.payload?.fill }} />
            <dt className="text-muted">{item.name}</dt>
            <dd className="ms-auto ps-3 font-medium text-text tabular-nums">{String(item.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Kartu grafik tenang dengan ruang bernapas proporsional di mobile maupun desktop. */
function ChartCard({
  title,
  subtitle,
  summary,
  wide = false,
  actions,
  error,
  children,
}: {
  title: string;
  subtitle: string;
  summary: string;
  wide?: boolean;
  actions?: ReactNode;
  error?: string | false;
  children: ReactNode;
}) {
  return (
    <Card title={title} description={subtitle} actions={actions} className={wide ? 'rounded-xl shadow-xs lg:col-span-2' : 'rounded-xl shadow-xs'}>
      <figure className="m-0 px-2.5 py-3.5 sm:px-4 sm:py-4" aria-label={`${title}: ${summary}`}>
        <div className="relative h-60 w-full sm:h-64">
          {error && <p role="alert" className="absolute inset-0 z-10 grid place-items-center text-sm text-muted">{error}</p>}
          {children}
        </div>
      </figure>
    </Card>
  );
}

const monthLabel = new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' });
/** "2026-10" → "Okt" (tahun sudah tampil di filter). */
const formatMonth = (period: string) => {
  const [year, month] = period.split('-').map(Number) as [number, number];
  return monthLabel.format(new Date(Date.UTC(year, month - 1, 1)));
};

const SESSION_FORECAST = {
  sourceDate: '2026-10-21',
  partial: { period: '2026-10', sessions: 86 },
  missingPeriod: '2026-11',
  estimate: { period: '2026-12', sessions: 429 },
  lastComplete: { period: '2026-09', sessions: 429 },
  mae: 100.29,
  recentMae: 72,
} as const;

const FORECAST_ACTUALS = [
  ['2025-02', 2], ['2025-03', 1], ['2025-04', 4], ['2025-05', 262], ['2025-06', 217],
  ['2025-07', 221], ['2025-08', 329], ['2025-09', 365], ['2025-10', 263], ['2025-11', 378],
  ['2025-12', 261], ['2026-01', 351], ['2026-02', 295], ['2026-03', 180], ['2026-04', 418],
  ['2026-05', 399], ['2026-06', 213], ['2026-07', 239], ['2026-08', 294],
  [SESSION_FORECAST.lastComplete.period, SESSION_FORECAST.lastComplete.sessions],
] as const;

const FORECAST_DATA = [
  ...FORECAST_ACTUALS.map(([period, actual]) => ({ title: formatPeriod(period), actual })),
  { title: formatPeriod(SESSION_FORECAST.partial.period), partial: SESSION_FORECAST.partial.sessions },
  { title: formatPeriod(SESSION_FORECAST.missingPeriod) },
  { title: formatPeriod(SESSION_FORECAST.estimate.period), estimate: SESSION_FORECAST.estimate.sessions },
];

const FORECAST_COLORS = { actual: '#23805c', partial: '#a46118', estimate: '#7853a3', horizon: '#f2ebfa' };
const FORECAST_LEGEND = [
  { label: 'Aktual bulan lengkap', color: FORECAST_COLORS.actual, line: 'solid' },
  { label: 'Aktual parsial', color: FORECAST_COLORS.partial },
  { label: 'Forecast Naive', color: FORECAST_COLORS.estimate, line: 'dashed' },
] as const;
const forecastMaes = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const forecastAxisLabel = (label: string) => `${label.slice(0, 3)} ${label.slice(-2)}`;

function forecastTicks(monthStep: number) {
  const lastIndex = FORECAST_DATA.length - 1;
  return FORECAST_DATA.flatMap(({ title }, index) => (
    index === lastIndex || (index % monthStep === 0 && lastIndex - index >= Math.ceil(monthStep / 2))
      ? [{ title, position: `${(index / lastIndex) * 100}%` }]
      : []
  ));
}

const FORECAST_DESKTOP_TICKS = forecastTicks(3);
const FORECAST_MOBILE_TICKS = forecastTicks(6);

export function SessionForecastChart() {
  const compact = useIsCompactViewport();
  const animate = !usePrefersReducedMotion();
  const colors = useThemeColors();
  const style = chartStyle(colors, animate, compact);
  const { estimate, partial, lastComplete, missingPeriod, sourceDate, mae, recentMae } = SESSION_FORECAST;
  const estimatePeriod = formatPeriod(estimate.period);
  const historyEnd = formatPeriod(lastComplete.period);
  const plotRight = compact ? 20 : 24;
  const axisWidth = 36;
  const metrics = [
    { label: 'Seluruh bulan uji', value: mae },
    { label: '3 bulan uji terbaru', value: recentMae },
  ];

  return (
    <Card
      title="Forecast jumlah sesi"
      description={`Hasil analisis tim Data Science · Data hingga ${formatLessonDate(sourceDate)}`}
      className="min-w-0 rounded-xl border-primary/20 shadow-xs"
      leading={
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-subtle text-primary">
          <ChartLine aria-hidden className="size-[1.125rem]" />
        </span>
      }
      actions={
        <a
          href={STREAMLIT_DASHBOARD_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-primary/20 bg-primary-subtle/70 px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary-subtle hover:border-primary/40 pointer-coarse:min-h-11 motion-reduce:transition-none"
        >
          Buka analisis terbaru
          <ExternalLink aria-hidden className="size-3.5" />
        </a>
      }
    >
      <div className="@container px-4 pt-4 sm:px-5">
        <div className="grid gap-3 @xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] @xl:items-center @xl:gap-6">
          <dl className="rounded-lg bg-primary-subtle/75 px-3.5 py-3 sm:px-4">
            <dt className="text-meta font-semibold text-primary">Estimasi {estimatePeriod}</dt>
            <dd className="mt-1 flex flex-wrap items-baseline gap-x-1.5 font-semibold text-primary tabular-nums">
              <span className="text-3xl leading-none tracking-tight">{estimate.sessions}</span>
              <span className="text-sm">sesi</span>
            </dd>
          </dl>
          <div className="px-0.5">
            <p className="text-meta font-medium text-muted">Rata-rata meleset</p>
            <dl className="mt-1.5 grid grid-cols-2 gap-2 sm:gap-3">
              {metrics.map(({ label, value }) => (
                <div key={label} className="min-w-0 border-s-2 border-warning/30 ps-2.5">
                  <dt className="text-meta text-muted">{label}</dt>
                  <dd className="mt-0.5 text-base font-semibold text-text tabular-nums sm:text-lg">{forecastMaes.format(value)} sesi</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
      <figure
        className="m-0 px-2.5 pt-3 pb-4 sm:px-4 sm:pt-4"
        aria-label={`Forecast jumlah sesi: ${estimate.sessions} sesi untuk ${estimatePeriod}. ${formatPeriod(partial.period)} tercatat ${partial.sessions} sesi parsial. Data ${formatPeriod(missingPeriod)} belum tersedia.`}
      >
        <div className="h-60 w-full sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={FORECAST_DATA} margin={{ top: 12, right: plotRight, bottom: 6, left: 0 }}>
              <defs>
                <linearGradient id="session-forecast-actual-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={FORECAST_COLORS.actual} stopOpacity={0.24} />
                  <stop offset="100%" stopColor={FORECAST_COLORS.actual} stopOpacity={0.04} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={colors.border} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="title" type="category" scale="point" hide />
              <YAxis {...style.axis} allowDecimals={false} tickCount={6} width={axisWidth} />
              <Tooltip {...style.tooltip} />
              <ReferenceArea x1={historyEnd} fill={FORECAST_COLORS.horizon} fillOpacity={0.8} stroke="none" />
              <ReferenceLine
                segment={[
                  { x: historyEnd, y: lastComplete.sessions },
                  { x: estimatePeriod, y: estimate.sessions },
                ]}
                stroke={FORECAST_COLORS.estimate}
                strokeWidth={2}
                strokeDasharray="6 4"
              />
              <Area
                dataKey="actual"
                name="Aktual bulan lengkap"
                stroke={FORECAST_COLORS.actual}
                strokeWidth={2.5}
                fill="url(#session-forecast-actual-fill)"
                dot={{ r: compact ? 0 : 2 }}
                activeDot={style.activeDot(FORECAST_COLORS.actual)}
                isAnimationActive={false}
              />
              <Line dataKey="partial" name="Aktual parsial" stroke={FORECAST_COLORS.partial} dot={{ r: 4, fill: FORECAST_COLORS.partial }} isAnimationActive={false} />
              <Line dataKey="estimate" name="Forecast Naive" stroke={FORECAST_COLORS.estimate} dot={{ r: 4, fill: FORECAST_COLORS.estimate }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div aria-hidden className="relative h-6 text-meta text-muted" style={{ marginLeft: axisWidth, marginRight: plotRight }}>
          {(compact ? FORECAST_MOBILE_TICKS : FORECAST_DESKTOP_TICKS).map(({ title, position }) => (
            <span key={title} className="absolute top-0 -translate-x-1/2 whitespace-nowrap" style={{ left: position }}>
              {forecastAxisLabel(title)}
            </span>
          ))}
        </div>
        <ChartLegend items={FORECAST_LEGEND} />
        <figcaption className="mt-3 border-t border-border/70 px-1.5 pt-2.5 text-center text-meta text-muted">
          Forecast Naive memakai {historyEnd}, bulan terakhir dengan data lengkap. Data aktual {formatPeriod(missingPeriod)} belum tersedia.
        </figcaption>
      </figure>
    </Card>
  );
}

/** Pendapatan Jan–Des dari API (data asli); nominal string desimal → angka hanya untuk sumbu grafik. */
function toRevenueChart(months: AdminRevenue['months']) {
  return months.map((month) => ({
    month: formatMonth(month.period),
    title: formatPeriod(month.period),
    gross: Number(month.gross_revenue),
    salary: Number(month.tutor_salary),
    net: Number(month.net_revenue),
  }));
}

/** Label jenjang tampilan (en dash) dari kode jenjang API. */
const TIER_LABEL: Record<AdminDashboardCharts['grade_composition'][number]['tier'], string> = {
  'PAUD-TK': 'PAUD–TK',
  'SD 1-3': 'SD 1–3',
  'SD 4-6': 'SD 4–6',
  SMP: 'SMP',
  SMA: 'SMA',
};

/** Pertumbuhan Jan–Des dari API; sumbu memakai bulan singkat (tahun tampil di filter). */
function toGrowthChart(months: AdminStudentGrowth['months']) {
  return months.map((m) => ({ month: formatMonth(m.period), title: formatPeriod(m.period), students: m.students, change: m.change }));
}

const toYearOptions = (years: number[] | undefined, shown: number | undefined) =>
  (years?.length ? years : shown ? [shown] : []).map((y) => ({ value: String(y), label: String(y) }));
type GrowthPoint = ReturnType<typeof toGrowthChart>[number];

/** Tooltip pertumbuhan: murid aktif + selisih dari bulan sebelumnya. */
function GrowthTooltip({ active, payload }: { active?: boolean; payload?: { payload?: GrowthPoint }[] }) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  const change = point.change > 0 ? `+${point.change}` : String(point.change);
  return (
    <div className="rounded-[0.625rem] border border-border bg-surface px-3 py-2 text-meta shadow-md animate-pop-in motion-reduce:animate-none">
      <p className="font-semibold text-text">{point.title}</p>
      <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 tabular-nums">
        <dt className="flex items-center gap-2 text-muted">
          <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: CHART_PALETTE.studentGrowth }} />
          Murid aktif
        </dt>
        <dd className="text-end font-semibold text-text">{point.students}</dd>
        <dt className="ps-4 text-muted">vs bulan lalu</dt>
        <dd className="text-end text-text">{change}</dd>
      </dl>
    </div>
  );
}

/** Sumber pendaftaran dari API; `null` = murid lama yang belum dilengkapi. */
const toSourceChart = (sources: AdminRegistrationSources['sources']) =>
  sources.map((item) => ({ source: item.source ? REGISTRATION_SOURCE_LABELS[item.source] : 'Belum diisi', students: item.students }));

type RevenuePoint = ReturnType<typeof toRevenueChart>[number];

/** Tooltip pendapatan dengan penanda warna yang sama seperti seri grafik. */
function RevenueTooltip({ active, payload }: { active?: boolean; payload?: { payload?: RevenuePoint }[] }) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-[0.625rem] border border-border bg-surface px-3 py-2 text-meta shadow-md animate-pop-in motion-reduce:animate-none">
      <p className="font-semibold text-text">{point.title}</p>
      <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 tabular-nums">
        <dt className="flex items-center gap-2 font-medium text-text">
          <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: CHART_PALETTE.revenue }} />
          Omzet kotor
        </dt>
        <dd className="text-end font-semibold text-text">{formatRupiah(String(point.gross))}</dd>
        <dt className="flex items-center gap-2 text-muted">
          <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: CHART_PALETTE.tutor }} />
          Gaji tutor
        </dt>
        <dd className="text-end text-text">{formatRupiah(String(point.salary))}</dd>
        <dt className="flex items-center gap-2 text-muted">
          <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: CHART_PALETTE.sessions }} />
          Pendapatan bersih bimbel
        </dt>
        <dd className="text-end text-text">{formatRupiah(String(point.net))}</dd>
      </dl>
    </div>
  );
}

/**
 * Grafik analitik Admin dalam 3 kelompok tenang:
 * 1. Keuangan (Pendapatan per bulan — lebar penuh).
 * 2. Siswa (Pertumbuhan & Komposisi per jenjang).
 * 3. Operasional & Kanal (Peringkat tutor & Sumber pendaftaran).
 */
export function DashboardCharts({ period }: { period: string }) {
  const animate = !usePrefersReducedMotion();
  const compact = useIsCompactViewport();
  const colors = useThemeColors();
  const style = chartStyle(colors, animate, compact);
  const monthAxisInterval = compact ? 1 : 0;

  // Tanpa pilihan, backend memakai tahun terbaru yang punya sesi dihitung.
  const [year, setYear] = useState<number | undefined>(undefined);
  const revenue = useQuery({
    queryKey: queryKeys.admin.revenue(year ?? 'latest'),
    queryFn: () => fetchAdminRevenue(year),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const shownYear = revenue.data?.year ?? year;
  const yearOptions = toYearOptions(revenue.data?.years, shownYear);
  const revenueData = revenue.data ? toRevenueChart(revenue.data.months) : [];
  const sources = useQuery({
    queryKey: queryKeys.admin.registrationSources,
    queryFn: fetchAdminRegistrationSources,
    refetchInterval: 60_000,
  });
  const sourceData = sources.data ? toSourceChart(sources.data.sources) : [];
  const charts = useQuery({
    queryKey: queryKeys.admin.dashboardCharts(period),
    queryFn: () => fetchAdminDashboardCharts(period),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const chartsError = charts.isError && !charts.data && 'Gagal memuat grafik.';
  const ranking = charts.data?.tutor_ranking ?? [];
  const composition = (charts.data?.grade_composition ?? []).map((entry) => ({ tier: TIER_LABEL[entry.tier], students: entry.students }));
  const compositionTotal = composition.reduce((n, entry) => n + entry.students, 0);
  // Filter tahun sendiri (sama seperti grafik pendapatan); tanpa pilihan → tahun terbaru yang punya data.
  const [growthYear, setGrowthYear] = useState<number | undefined>(undefined);
  const studentGrowth = useQuery({
    queryKey: queryKeys.admin.studentGrowth(growthYear ?? 'latest'),
    queryFn: () => fetchAdminStudentGrowth(growthYear),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const shownGrowthYear = studentGrowth.data?.year ?? growthYear;
  const growthYearOptions = toYearOptions(studentGrowth.data?.years, shownGrowthYear);
  const growth = studentGrowth.data ? toGrowthChart(studentGrowth.data.months) : [];
  const periodLabel = formatPeriod(period);

  // Skeleton sendiri agar grafik dapat dimuat paralel tanpa menunggu ringkasan dashboard.
  if (revenue.isPending || sources.isPending || charts.isPending || studentGrowth.isPending) {
    return <DashboardChartsSkeleton />;
  }

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      {/* Kelompok 1: Keuangan */}
      <section aria-label="Tren keuangan" className="flex flex-col gap-2.5">
        <ChartCard
          title="Pendapatan per bulan"
          subtitle={`Januari–Desember${shownYear ? ` ${shownYear}` : ''} · sesi yang dihitung`}
          summary={`pendapatan bersih bimbel, gaji tutor, dan omzet kotor per bulan sepanjang tahun${shownYear ? ` ${shownYear}` : ''}`}
          actions={
            yearOptions.length > 0 && (
              <FilterSelect label="Tahun" value={String(shownYear ?? '')} onChange={(value) => setYear(Number(value))} options={yearOptions} />
            )
          }
        >
          <div className="flex h-full flex-col gap-2">
            <div className="relative min-h-0 flex-1">
              {revenue.isError && !revenue.data && (
                <p role="alert" className="absolute inset-0 grid place-items-center text-sm text-muted">
                  Gagal memuat grafik pendapatan.
                </p>
              )}
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={revenueData} margin={{ top: 8, right: compact ? 8 : 16, bottom: 0, left: compact ? 0 : 8 }}>
                  <defs>
                    <linearGradient id="revenueNetFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={CHART_PALETTE.sessions} stopOpacity={0.42} />
                      <stop offset="100%" stopColor={CHART_PALETTE.sessions} stopOpacity={0.06} />
                    </linearGradient>
                    <linearGradient id="revenueSalaryFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={CHART_PALETTE.tutor} stopOpacity={0.38} />
                      <stop offset="100%" stopColor={CHART_PALETTE.tutor} stopOpacity={0.06} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={colors.border} strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" {...style.axis} interval={monthAxisInterval} />
                  <YAxis {...style.axis} width={compact ? 56 : 72} tickFormatter={formatCompactRupiah} />
                  <Tooltip {...style.tooltip} content={<RevenueTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="net"
                    name="Pendapatan bersih bimbel"
                    stroke={CHART_PALETTE.sessions}
                    strokeWidth={2.5}
                    fill="url(#revenueNetFill)"
                    activeDot={style.activeDot(CHART_PALETTE.sessions)}
                    isAnimationActive={animate}
                  />
                  <Area
                    type="monotone"
                    dataKey="salary"
                    name="Gaji tutor"
                    stroke={CHART_PALETTE.tutor}
                    strokeWidth={2.5}
                    fill="url(#revenueSalaryFill)"
                    activeDot={style.activeDot(CHART_PALETTE.tutor)}
                    isAnimationActive={animate}
                  />
                  <Line
                    type="monotone"
                    dataKey="gross"
                    name="Omzet kotor"
                    stroke={CHART_PALETTE.revenue}
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={style.activeDot(CHART_PALETTE.revenue)}
                    isAnimationActive={animate}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <ChartLegend items={REVENUE_LEGEND} />
          </div>
        </ChartCard>
      </section>

      {/* Kelompok 2: Perkembangan & Komposisi Siswa */}
      <section aria-label="Perkembangan siswa" className="flex flex-col gap-2.5">
        <p className="text-meta font-semibold text-muted">Siswa &amp; jenjang</p>
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-3">
          <ChartCard
            wide
            title="Pertumbuhan jumlah siswa"
            subtitle="Murid aktif per bulan"
            summary={growth.map((m) => `${m.title} ${m.students}`).join(', ') || 'jumlah murid aktif dari bulan ke bulan'}
            error={studentGrowth.isError && !studentGrowth.data && 'Gagal memuat grafik pertumbuhan.'}
            actions={
              growthYearOptions.length > 0 && (
                <FilterSelect
                  label="Tahun"
                  value={String(shownGrowthYear ?? '')}
                  onChange={(value) => setGrowthYear(Number(value))}
                  options={growthYearOptions}
                />
              )
            }
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={growth} margin={{ top: 8, right: compact ? 8 : 16, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="studentGrowthFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={CHART_PALETTE.studentGrowth} stopOpacity={0.48} />
                    <stop offset="100%" stopColor={CHART_PALETTE.studentGrowth} stopOpacity={0.08} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={colors.border} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" {...style.axis} interval={monthAxisInterval} />
                <YAxis allowDecimals={false} width={compact ? 30 : 40} {...style.axis} />
                <Tooltip {...style.tooltip} content={<GrowthTooltip />} />
                <Area
                  type="monotone"
                  dataKey="students"
                  name="Murid aktif"
                  stroke={CHART_PALETTE.studentGrowth}
                  strokeWidth={2.5}
                  fill="url(#studentGrowthFill)"
                  activeDot={style.activeDot(CHART_PALETTE.studentGrowth)}
                  isAnimationActive={animate}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard
            title="Komposisi murid per jenjang"
            subtitle={`Murid bersesi · ${periodLabel}`}
            summary={composition.map((entry) => `${entry.tier} ${entry.students}`).join(', ') || 'jumlah murid per jenjang'}
            error={chartsError}
          >
            <div className="flex h-full flex-col gap-2">
              <div className="relative min-h-0 flex-1">
                {charts.data && compositionTotal === 0 && (
                  <p className="absolute inset-0 grid place-items-center text-sm text-muted">Belum ada sesi dihitung.</p>
                )}
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Tooltip {...style.tooltip} />
                    <Pie
                      data={composition}
                      dataKey="students"
                      nameKey="tier"
                      innerRadius="58%"
                      outerRadius="80%"
                      paddingAngle={3}
                      stroke="none"
                      isAnimationActive={animate}
                    >
                      {composition.map((entry) => (
                        <Cell key={entry.tier} fill={GRADE_COLORS[entry.tier] ?? colors.muted} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ChartLegend items={composition.map((entry) => ({ label: entry.tier, color: GRADE_COLORS[entry.tier] ?? colors.muted }))} />
            </div>
          </ChartCard>
        </div>
      </section>

      {/* Kelompok 3: Aktivitas Tutor & Kanal Pendaftaran */}
      <section aria-label="Aktivitas tutor dan kanal pendaftaran" className="flex flex-col gap-2.5">
        <p className="text-meta font-semibold text-muted">Aktivitas tutor &amp; kanal</p>
        <div className="grid gap-3 sm:gap-4 md:grid-cols-2">
          <ChartCard
            title="Tutor dengan sesi terbanyak"
            subtitle={`Sesi dihitung · ${periodLabel}`}
            summary={ranking.map((entry) => `${entry.name} ${entry.sessions}`).join(', ') || 'peringkat tutor berdasarkan jumlah sesi'}
            error={chartsError}
          >
            {charts.data && ranking.length === 0 && (
              <p className="absolute inset-0 grid place-items-center text-sm text-muted">Belum ada sesi dihitung.</p>
            )}
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ranking} layout="vertical" margin={{ top: 0, right: compact ? 10 : 16, bottom: 0, left: compact ? 0 : 8 }}>
                <CartesianGrid stroke={colors.border} strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} {...style.axis} />
                <YAxis type="category" dataKey="name" width={compact ? 80 : 104} {...style.axis} />
                <Tooltip {...style.tooltip} cursor={style.barCursor} />
                <Bar dataKey="sessions" name="Sesi" fill={CHART_PALETTE.tutor} radius={[0, 6, 6, 0]} barSize={16} isAnimationActive={animate}>
                  {ranking.map((entry) => (
                    <Cell key={entry.tutor_id} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard
            title="Sumber pendaftaran murid"
            subtitle="Murid aktif per kanal"
            summary={sourceData.length ? sourceData.map((item) => `${item.source} ${item.students}`).join(', ') : 'jumlah murid aktif per kanal pendaftaran'}
          >
            <div className="relative h-full">
              {sources.isError && !sources.data && (
                <p role="alert" className="absolute inset-0 grid place-items-center text-sm text-muted">
                  Gagal memuat grafik sumber pendaftaran.
                </p>
              )}
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sourceData} layout="vertical" margin={{ top: 0, right: compact ? 10 : 16, bottom: 0, left: compact ? 0 : 8 }}>
                  <CartesianGrid stroke={colors.border} strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} {...style.axis} />
                  <YAxis type="category" dataKey="source" width={compact ? 84 : 104} {...style.axis} />
                  <Tooltip {...style.tooltip} cursor={style.barCursor} />
                  <Bar dataKey="students" name="Murid" fill={CHART_PALETTE.students} radius={[0, 6, 6, 0]} barSize={16} isAnimationActive={animate}>
                    {sourceData.map((entry) => (
                      <Cell key={entry.source} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>
        </div>
      </section>
    </div>
  );
}
