import PDFDocument from 'pdfkit';
import { Decimal } from 'decimal.js';
import {
  BUSINESS_TIME_ZONE,
  formatCalendarDate,
  formatPeriodLabel,
  formatTimeRange,
  type BillingFamily,
  type BillingLine,
  type BillingStudent,
  type InvoiceScope,
  type Period,
} from '@mumtaz/contracts';
import { fileURLToPath } from 'node:url';
import { money } from '../../lib/format.js';
import { conflict } from '../../lib/http-error.js';

const LOCALE = 'id-ID';
const rupiah = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const formatRupiah = (amount: string | number) => rupiah.format(Number(amount));

const formatDate = (isoDate: string) => formatCalendarDate(isoDate, 'long');
const formatShortDate = (isoDate: string) => formatCalendarDate(isoDate, 'short');
const formatPeriod = (period: Period) => formatPeriodLabel(period);

const formatIssued = (now: Date) =>
  new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: BUSINESS_TIME_ZONE }).format(now);

/** Nomor invoice deterministik per keluarga & periode: INV-202610-AB12CD. */
export function invoiceNumber(period: Period, familyId: string): string {
  return `INV-${period.replace('-', '')}-${familyId.replace(/-/g, '').slice(-6).toUpperCase()}`;
}

/** Pihak yang ditagih: nama orang tua ("Sari & Budi"), atau nama murid bila belum terhubung ke orang tua. */
export function billedName(family: BillingFamily): string {
  return family.parent_names.length > 0 ? family.parent_names.join(' & ') : (family.students[0]?.student_name ?? 'Siswa');
}

/** Nama file unduhan aman (ASCII): Tagihan Sari & Budi - Oktober 2026.pdf. */
export function invoiceFileName(period: Period, name: string, partialUnpaidOnly = false): string {
  const safe = name.normalize('NFKD').replace(/[^\w\s&-]/g, '').trim().replace(/\s+/g, ' ') || 'Siswa';
  const suffix = partialUnpaidOnly ? ' (Belum Lunas)' : '';
  return `Tagihan ${safe}${suffix} - ${formatPeriod(period)}.pdf`;
}

export interface PreparedInvoice {
  family: BillingFamily;
  partialUnpaidOnly: boolean;
}

function isPayableLine(line: BillingLine): boolean {
  return line.payment.status === 'unpaid' || (line.payment.status === 'mismatch' && Number(line.payment.outstanding_amount) > 0);
}

/**
 * Menyaring isi invoice sesuai `scope`:
 * - `unpaid` (Opsi B): hanya sesi belum lunas / kurang bayar, lalu menghitung ulang subtotal & total sisa.
 *   Bila seluruh sesi sudah lunas, menolak dengan 409 agar tidak mencetak tagihan kosong.
 * - `all`: seluruh sesi bulan itu beserta status lunas tiap sesi.
 */
export function prepareInvoiceFamily(family: BillingFamily, scope: InvoiceScope): PreparedInvoice {
  if (scope === 'all') return { family, partialUnpaidOnly: false };

  const students: BillingStudent[] = [];
  for (const student of family.students) {
    const unpaidLines = student.lines.filter(isPayableLine).map((line) => ({
      ...line,
      amount: money(line.payment.outstanding_amount),
    }));
    if (unpaidLines.length === 0) continue;
    const studentTotal = unpaidLines.reduce((sum, line) => sum.plus(line.amount), new Decimal(0));
    students.push({
      ...student,
      sessions: unpaidLines.length,
      total_amount: money(studentTotal),
      lines: unpaidLines,
    });
  }

  if (students.length === 0) {
    throw conflict('Semua sesi pada periode ini sudah lunas.');
  }

  const familyTotal = students.reduce((sum, student) => sum.plus(student.total_amount), new Decimal(0));
  return {
    family: {
      ...family,
      sessions: students.reduce((sum, student) => sum + student.sessions, 0),
      total_amount: money(familyTotal),
      students,
    },
    partialUnpaidOnly: family.paid_sessions > 0,
  };
}

// Helvetica PDF encoding does not support the grade-transition arrow.
const gradeLabel = (student: BillingStudent) => student.grade.replace(/\s*→\s*/g, ' ke ');

// Brand palette from the supplied Mumtaz logo; cyan is reserved for quiet emphasis.
const COLORS = { blue: '#26468F', cyan: '#6DCFE3', pale: '#E3F5FA', ink: '#172B4D', muted: '#62758B', line: '#DFE7EF', white: '#FFFFFF' };
const MARGIN = 44;
const LOGO = fileURLToPath(new URL('../../../assets/mumtaz-logo.jpg', import.meta.url));
const COLUMNS = [
  { key: 'no', label: 'NO.', width: 26, align: 'left' },
  { key: 'date', label: 'TANGGAL / JAM', width: 95, align: 'left' },
  { key: 'description', label: 'RINCIAN LES', width: 205, align: 'left' },
  { key: 'duration', label: 'DURASI', width: 65, align: 'right' },
  { key: 'amount', label: 'JUMLAH', width: 116.28, align: 'right' },
] as const;
type ColumnKey = (typeof COLUMNS)[number]['key'];

function lineStatusLabel(line: BillingLine): string {
  if (line.payment.status === 'paid') {
    return line.payment.paid_on ? `Lunas (${formatShortDate(line.payment.paid_on)})` : 'Lunas';
  }
  if (line.payment.status === 'mismatch') {
    return `Selisih tarif (sudah dibayar ${formatRupiah(line.payment.paid_amount ?? '0')})`;
  }
  return 'Belum lunas';
}

/**
 * A4 invoice gabungan satu keluarga: logo lokal, harga per sesi bertanggal, header halaman berulang, dan
 * pita pembatas per anak (nama, kelas, sekolah) dengan subtotal masing-masing sebelum total keluarga.
 */
export function renderInvoicePdf(input: { period: Period; family: BillingFamily; scope?: InvoiceScope; now: Date }): Promise<Buffer> {
  const { period, scope = 'unpaid', now } = input;
  const sourceFamily = input.family;
  const { family, partialUnpaidOnly } = prepareInvoiceFamily(sourceFamily, scope);
  const billed = billedName(family);
  const number = invoiceNumber(period, family.family_id);
  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGIN,
    bufferPages: true,
    info: { Title: `Tagihan ${billed} - ${formatPeriod(period)}`, Author: 'Bimbel Mumtaz Sampit' },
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
  const headerSubtitle = partialUnpaidOnly
    ? `Tagihan sesi belum lunas\n${formatPeriod(period)}`
    : `Tagihan les bulanan\n${formatPeriod(period)}`;
  const header = (continuation = false) => {
    const height = continuation ? 74 : 166;
    doc.rect(0, 0, doc.page.width, height).fill(COLORS.blue);
    doc.rect(0, height, doc.page.width, 4).fill(COLORS.cyan);
    if (!continuation) {
      logo();
      text('Invoice', MARGIN, 110, width / 2, 30, COLORS.white);
      text('MUMTAZ BIMBEL', right - 250, 42, 250, 17, COLORS.white, true, 'right');
      text('Bimbingan belajar · Sampit', right - 250, 68, 250, 10, COLORS.white, false, 'right');
      text(headerSubtitle, right - 250, 113, 250, 10, COLORS.white, false, 'right');
    } else {
      text('MUMTAZ BIMBEL', MARGIN, 25, 240, 14, COLORS.white, true);
      text(`${number}\n${billed}`, right - 240, 24, 240, 9, COLORS.white, false, 'right');
    }
    return height + 27;
  };
  let y = header();
  const start = y;
  text('DITAGIHKAN KEPADA', MARGIN, y, 270, 8, COLORS.muted, true);
  y = text(family.parent_names.length ? family.parent_names.join(' & ') : 'Orang tua / wali', MARGIN, y + 19, 270, 12, COLORS.ink, true);
  y = text(family.students.length > 1 ? `UNTUK ${family.students.length} ANAK` : 'UNTUK ANAK', MARGIN, y + 8, 270, 7.5, COLORS.muted, true);
  for (const student of family.students) {
    y = text(`${student.student_name} (${gradeLabel(student)}) · ${student.school_name}`, MARGIN, y + 3, 270, 9.5);
  }
  let metaY = start;
  const metaRows: [string, string][] = [
    ['NO. INVOICE', number],
    ['TANGGAL TERBIT', formatIssued(now)],
  ];
  if (scope === 'all' && sourceFamily.payment_status === 'paid') {
    const paidText = sourceFamily.paid_on ? `Lunas (${formatShortDate(sourceFamily.paid_on)})` : 'Lunas';
    metaRows.push(['STATUS', paidText]);
  }
  for (const [label, value] of metaRows) {
    text(label, right - 200, metaY, 200, 7.5, COLORS.muted, true, 'right');
    metaY = text(value, right - 200, metaY + 13, 200, 9, COLORS.ink, false, 'right') + 10;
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
  const BAND = 28;
  const studentBand = (student: BillingStudent, continued = false) => {
    doc.rect(MARGIN, y, width, BAND).fill(COLORS.pale);
    doc.rect(MARGIN, y, 3, BAND).fill(COLORS.blue);
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(COLORS.blue).text(student.student_name, MARGIN + 14, y + 9, { continued: true, lineBreak: false });
    doc.font('Helvetica').fontSize(9).fillColor(COLORS.muted).text(`  ·  ${gradeLabel(student)}  ·  ${student.school_name}${continued ? '  (lanjutan)' : ''}`, { lineBreak: false });
    text(`${student.sessions} sesi`, right - 120, y + 9, 112, 9, COLORS.muted, false, 'right');
    y += BAND;
  };
  const rowHeight = (values: Record<ColumnKey, string>) => {
    doc.font('Helvetica').fontSize(9);
    return Math.max(48, ...COLUMNS.map((c) => doc.heightOfString(values[c.key], { width: c.width - 8, lineGap: 3 }) + 24));
  };
  const SUBTOTAL = 34;
  y = tableHeader(y);
  family.students.forEach((student, studentIndex) => {
    const lastStudent = studentIndex === family.students.length - 1;
    if (y + BAND + 48 > bottom) y = newTablePage();
    studentBand(student);
    student.lines.forEach((line, index) => {
      const statusDetail =
        scope === 'all'
          ? `\nStatus: ${lineStatusLabel(line)}`
          : line.payment.status === 'mismatch'
            ? `\n${lineStatusLabel(line)}`
            : '';
      const values: Record<ColumnKey, string> = {
        no: String(index + 1),
        date: `${formatDate(line.lesson_date)}\n${line.start_time && line.end_time ? formatTimeRange(line.start_time, line.end_time) : 'Jam belum tercatat'}`,
        description: `${line.subject_name}${line.grade ? ` · ${line.grade}` : ''}\nTutor: ${line.tutor_name}${statusDetail}`,
        duration: `${line.duration_minutes} menit`,
        amount: `${formatRupiah(line.amount)}${line.hourly_rate ? `\n${formatRupiah(line.hourly_rate)}/jam` : ''}`,
      };
      const height = rowHeight(values);
      const lastRow = index === student.lines.length - 1;
      if (y + height + (lastRow ? SUBTOTAL : 0) + (lastRow && lastStudent ? 133 : 0) > bottom) {
        y = newTablePage();
        studentBand(student, true);
      }
      let x = MARGIN;
      for (const col of COLUMNS) {
        text(values[col.key], x + 4, y + 12, col.width - 8, 9, col.key === 'no' ? COLORS.muted : COLORS.ink, false, col.align);
        x += col.width;
      }
      y += height;
      doc.moveTo(MARGIN, y).lineTo(right, y).lineWidth(0.5).strokeColor(COLORS.line).stroke();
    });
    const amountX = right - COLUMNS[4].width;
    text(`Subtotal ${student.student_name}`, MARGIN + 4, y + 11, amountX - COLUMNS[3].width - MARGIN - 8, 9, COLORS.ink, true, 'right');
    text(`${student.sessions} sesi`, amountX - COLUMNS[3].width + 4, y + 11, COLUMNS[3].width - 8, 9, COLORS.muted, false, 'right');
    text(formatRupiah(student.total_amount), amountX + 4, y + 11, COLUMNS[4].width - 8, 9.5, COLORS.blue, true, 'right');
    y += SUBTOTAL;
    doc.moveTo(MARGIN, y).lineTo(right, y).lineWidth(0.7).strokeColor(COLORS.line).stroke();
    if (!lastStudent) y += 14;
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
  const noteText = partialUnpaidOnly
    ? `Hanya menampilkan sesi yang belum lunas. ${sourceFamily.paid_sessions} sesi lainnya pada bulan ini sudah dibayar.`
    : 'Tagihan mengikuti kelas dan durasi pada setiap sesi les. Hubungi admin jika ada rincian yang perlu diperiksa.';
  text(noteText, MARGIN + 16, y + 35, notesWidth - 32, 9, COLORS.ink);

  const showPartialAllSummary = scope === 'all' && Number(sourceFamily.paid_amount) > 0 && sourceFamily.payment_status !== 'paid';
  const isOverpaid = Number(sourceFamily.outstanding_amount) < 0;
  const totalTitle = partialUnpaidOnly ? 'SISA TAGIHAN' : showPartialAllSummary ? (isOverpaid ? 'LEBIH BAYAR' : 'SISA BELUM DIBAYAR') : 'TOTAL TAGIHAN';
  const totalValue = showPartialAllSummary ? sourceFamily.outstanding_amount.replace(/^-/, '') : family.total_amount;
  const totalSubtext = partialUnpaidOnly
    ? `${family.sessions} sesi belum lunas${family.students.length > 1 ? ` · ${family.students.length} anak` : ''}`
    : showPartialAllSummary
      ? `Total ${formatRupiah(sourceFamily.total_amount)} · Dibayar ${formatRupiah(sourceFamily.paid_amount)}`
      : `${family.sessions} sesi les${family.students.length > 1 ? ` · ${family.students.length} anak` : ''}`;

  text(totalTitle, MARGIN + notesWidth + 16, y + 18, width - notesWidth - 32, 8, COLORS.white, true, 'right');
  text(formatRupiah(totalValue), MARGIN + notesWidth + 16, y + 39, width - notesWidth - 32, formatRupiah(totalValue).length > 14 ? 16 : 20, COLORS.white, true, 'right');
  text(totalSubtext, MARGIN + notesWidth + 16, y + 73, width - notesWidth - 32, 8.5, COLORS.white, false, 'right');

  const range = doc.bufferedPageRange();
  for (let page = range.start; page < range.start + range.count; page++) {
    doc.switchToPage(page);
    doc.page.margins.bottom = 0;
    text('Terima kasih telah belajar bersama Mumtaz.', MARGIN, doc.page.height - 47, width - 95, 8, COLORS.muted);
    text(`${page - range.start + 1} / ${range.count}`, right - 80, doc.page.height - 47, 80, 8, COLORS.muted, false, 'right');
  }
  doc.end();
  return done;
}
