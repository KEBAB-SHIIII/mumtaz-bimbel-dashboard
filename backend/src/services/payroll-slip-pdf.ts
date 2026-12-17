import PDFDocument from 'pdfkit';
import {
  BUSINESS_TIME_ZONE,
  formatCalendarDate,
  formatPeriodLabel,
  type Period,
  type SessionValidity,
} from '@mumtaz/contracts';
import { fileURLToPath } from 'node:url';
import type { TutorSlipData } from './payroll-service.js';

const LOCALE = 'id-ID';
const rupiah = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const formatRupiah = (amount: string | number) => rupiah.format(Number(amount));

const formatDate = (isoDate: string) => formatCalendarDate(isoDate, 'long');
const formatShortDate = (isoDate: string) => formatCalendarDate(isoDate, 'short');
const formatPeriod = (period: Period) => formatPeriodLabel(period);

const formatIssued = (now: Date) =>
  new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: BUSINESS_TIME_ZONE }).format(now);

/** Nomor slip gaji deterministik per tutor & periode: SLP-202610-AB12CD. */
export function payrollSlipNumber(period: Period, tutorId: string): string {
  return `SLP-${period.replace('-', '')}-${tutorId.replace(/-/g, '').slice(-6).toUpperCase()}`;
}

/** Nama file unduhan ASCII-safe: Slip Gaji Farhan - Oktober 2026.pdf. */
export function payrollSlipFileName(period: Period, tutorName: string): string {
  const safe = tutorName.normalize('NFKD').replace(/[^\w\s&-]/g, '').trim().replace(/\s+/g, ' ') || 'Tutor';
  return `Slip Gaji ${safe} - ${formatPeriod(period)}.pdf`;
}

// Palet identik dengan Invoice PDF agar branding dokumen resmi Mumtaz seragam.
const COLORS = { blue: '#26468F', cyan: '#6DCFE3', pale: '#E3F5FA', ink: '#172B4D', muted: '#62758B', line: '#DFE7EF', white: '#FFFFFF' };
const MARGIN = 44;
const LOGO = fileURLToPath(new URL('../../assets/mumtaz-logo.jpg', import.meta.url));
const COLUMNS = [
  { key: 'no', label: 'NO.', width: 24, align: 'left' },
  { key: 'date', label: 'TANGGAL', width: 85, align: 'left' },
  { key: 'description', label: 'SISWA & MAPEL', width: 205, align: 'left' },
  { key: 'duration', label: 'DURASI', width: 55, align: 'right' },
  { key: 'validity', label: 'VALIDITAS', width: 63.28, align: 'left' },
  { key: 'amount', label: 'HONOR', width: 75, align: 'right' },
] as const;
type ColumnKey = (typeof COLUMNS)[number]['key'];

function validityLabel(validity: SessionValidity | null): string {
  if (validity === 'valid') return 'Valid';
  if (validity === 'needs_revision') return 'Perlu revisi';
  if (validity === 'rejected') return 'Ditolak';
  return 'Menunggu';
}

function slipStatusLabel(slip: TutorSlipData): string {
  if (slip.payment_status === 'paid') {
    return slip.paid_on ? `Sudah dibayarkan (${formatShortDate(slip.paid_on)})` : 'Sudah dibayarkan';
  }
  if (slip.payment_status === 'mismatch') {
    return 'Selisih honor (perlu pembaruan)';
  }
  return 'Belum dibayarkan';
}

/**
 * Slip Gaji PDF A4 (Opsi A): hanya menampilkan honor bersih per sesi dan total gaji bersih tutor,
 * tanpa tarif kotor orang tua dan tanpa potongan admin. Seluruh sesi periode (valid maupun
 * non-valid/anomali) dicantumkan agar transparan saat crosscheck; sesi non-valid ditandai "Tidak dihitung".
 */
export function renderPayrollSlipPdf(input: { period: Period; slip: TutorSlipData; now: Date }): Promise<Buffer> {
  const { period, slip, now } = input;
  const number = payrollSlipNumber(period, slip.tutor_id);
  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGIN,
    bufferPages: true,
    info: { Title: `Slip Gaji ${slip.tutor_name} - ${formatPeriod(period)}`, Author: 'Bimbel Mumtaz Sampit' },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const right = doc.page.width - MARGIN;
  const width = right - MARGIN;
  const bottom = doc.page.height - 76;
  const text = (value: string, x: number, y: number, w: number, size = 9, color = COLORS.ink, bold = false, align: 'left' | 'right' = 'left') => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor(color).text(value, x, y, { width: w, align, lineGap: 3 });
    return doc.y;
  };
  const logo = () => {
    doc.save().circle(MARGIN + 35, 61, 35).fill(COLORS.white).restore();
    doc.save().circle(MARGIN + 35, 61, 33).clip();
    doc.image(LOGO, MARGIN - 2, 25.48, { width: 74, height: 74 });
    doc.restore();
  };
  const header = (continuation = false) => {
    const height = continuation ? 74 : 166;
    doc.rect(0, 0, doc.page.width, height).fill(COLORS.blue);
    doc.rect(0, height, doc.page.width, 4).fill(COLORS.cyan);
    if (!continuation) {
      logo();
      text('Slip Gaji', MARGIN, 110, width / 2, 30, COLORS.white);
      text('MUMTAZ BIMBEL', right - 250, 42, 250, 17, COLORS.white, true, 'right');
      text('Bimbingan belajar · Sampit', right - 250, 68, 250, 10, COLORS.white, false, 'right');
      text(`Rekap honor mengajar bulanan\n${formatPeriod(period)}`, right - 250, 113, 250, 10, COLORS.white, false, 'right');
    } else {
      text('MUMTAZ BIMBEL', MARGIN, 25, 240, 14, COLORS.white, true);
      text(`${number}\n${slip.tutor_name}`, right - 240, 24, 240, 9, COLORS.white, false, 'right');
    }
    return height + 27;
  };

  let y = header();
  const start = y;
  text('DIBAYARKAN KEPADA', MARGIN, y, 270, 8, COLORS.muted, true);
  y = text(slip.tutor_name, MARGIN, y + 19, 270, 12, COLORS.ink, true);
  y = text('PERIODE REKAP', MARGIN, y + 8, 270, 7.5, COLORS.muted, true);
  y = text(formatPeriod(period), MARGIN, y + 3, 270, 9.5);
  const summaryText =
    slip.not_counted_sessions > 0
      ? `${slip.counted_sessions} sesi valid · ${slip.not_counted_sessions} sesi tidak dihitung`
      : `${slip.counted_sessions} sesi valid`;
  y = text(summaryText, MARGIN, y + 2, 270, 9, COLORS.muted);

  let metaY = start;
  const metaRows: [string, string][] = [
    ['NO. SLIP', number],
    ['TANGGAL TERBIT', formatIssued(now)],
    ['STATUS', slipStatusLabel(slip)],
  ];
  for (const [label, value] of metaRows) {
    text(label, right - 210, metaY, 210, 7.5, COLORS.muted, true, 'right');
    metaY = text(value, right - 210, metaY + 13, 210, 9, COLORS.ink, false, 'right') + 10;
  }
  y = Math.max(y, metaY) + 22;

  const tableHeader = (top: number) => {
    doc.moveTo(MARGIN, top).lineTo(right, top).lineWidth(0.7).strokeColor(COLORS.line).stroke();
    let x = MARGIN;
    for (const col of COLUMNS) {
      text(col.label, x + 4, top + 13, col.width - 8, 7.5, COLORS.blue, true, col.align);
      x += col.width;
    }
    return top + 37;
  };
  const newTablePage = () => {
    doc.addPage();
    return tableHeader(header(true));
  };
  const rowHeight = (values: Record<ColumnKey, string>) => {
    doc.font('Helvetica').fontSize(9);
    return Math.max(44, ...COLUMNS.map((c) => doc.heightOfString(values[c.key], { width: c.width - 8, lineGap: 3 }) + 22));
  };

  y = tableHeader(y);
  slip.sessions.forEach((line, index) => {
    const values: Record<ColumnKey, string> = {
      no: String(index + 1),
      date: formatDate(line.lesson_date),
      description: `${line.student_name} (${line.student_grade})\n${line.subject_name}`,
      duration: `${line.duration_minutes} mnt`,
      validity: validityLabel(line.validity),
      amount: line.counted && line.net_amount !== null ? formatRupiah(line.net_amount) : 'Tidak dihitung',
    };
    const height = rowHeight(values);
    const lastRow = index === slip.sessions.length - 1;
    if (y + height + (lastRow ? 133 : 0) > bottom) {
      y = newTablePage();
    }
    let x = MARGIN;
    for (const col of COLUMNS) {
      const color = col.key === 'no' || !line.counted ? COLORS.muted : COLORS.ink;
      text(values[col.key], x + 4, y + 12, col.width - 8, 9, color, false, col.align);
      x += col.width;
    }
    y += height;
    doc.moveTo(MARGIN, y).lineTo(right, y).lineWidth(0.5).strokeColor(COLORS.line).stroke();
  });

  const bandHeight = 105;
  if (y + bandHeight + 28 > bottom) {
    doc.addPage();
    y = header(true);
  }
  y = Math.max(y + 26, bottom - bandHeight);
  const notesWidth = width * 0.59;
  doc.rect(MARGIN, y, notesWidth, bandHeight).fill(COLORS.pale);
  doc.rect(MARGIN + notesWidth, y, width - notesWidth, bandHeight).fill(COLORS.blue);
  text('CATATAN', MARGIN + 16, y + 17, notesWidth - 32, 8, COLORS.blue, true);
  text(
    'Hanya sesi berstatus Valid yang dihitung ke total gaji bersih. Sesi menunggu validasi, perlu revisi, atau ditolak tetap tercatat sebagai arsip tanpa menambah nominal.',
    MARGIN + 16,
    y + 35,
    notesWidth - 32,
    9,
    COLORS.ink,
  );

  const isMismatch = slip.payment_status === 'mismatch';
  const isOverpaid = Number(slip.outstanding_amount) < 0;
  const totalTitle =
    slip.payment_status === 'paid'
      ? 'TOTAL GAJI BERSIH'
      : isMismatch
        ? isOverpaid
          ? 'LEBIH BAYAR'
          : 'SISA BELUM DIBAYAR'
        : 'ESTIMASI GAJI BERSIH';
  const totalValue = isMismatch ? slip.outstanding_amount.replace(/^-/, '') : slip.net_amount;
  const totalSubtext =
    slip.payment_status === 'paid'
      ? `${slip.paid_on ? `Dibayarkan ${formatShortDate(slip.paid_on)} · ` : ''}${slip.counted_sessions} sesi valid`
      : isMismatch
        ? `Total ${formatRupiah(slip.net_amount)} · Dibayar ${formatRupiah(slip.paid_amount)}`
        : `${slip.counted_sessions} sesi valid · Belum dibayarkan`;

  text(totalTitle, MARGIN + notesWidth + 16, y + 18, width - notesWidth - 32, 8, COLORS.white, true, 'right');
  text(
    formatRupiah(totalValue),
    MARGIN + notesWidth + 16,
    y + 39,
    width - notesWidth - 32,
    formatRupiah(totalValue).length > 14 ? 16 : 20,
    COLORS.white,
    true,
    'right',
  );
  text(totalSubtext, MARGIN + notesWidth + 16, y + 73, width - notesWidth - 32, 8.5, COLORS.white, false, 'right');

  const range = doc.bufferedPageRange();
  for (let page = range.start; page < range.start + range.count; page++) {
    doc.switchToPage(page);
    doc.page.margins.bottom = 0;
    text('Terima kasih atas dedikasi mengajar bersama Mumtaz.', MARGIN, doc.page.height - 47, width - 95, 8, COLORS.muted);
    text(`${page - range.start + 1} / ${range.count}`, right - 80, doc.page.height - 47, 80, 8, COLORS.muted, false, 'right');
  }
  doc.end();
  return done;
}
