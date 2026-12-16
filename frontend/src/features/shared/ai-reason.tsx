import { humanizeAiText } from '../../lib/format';

/** Awalan dari layanan AI sudah diwakili judul/label UI, jadi tidak perlu diulang. */
const stripReasonPrefix = (reason: string) => reason.replace(/^Perlu konfirmasi\/revisi:\s*/i, '');

/** Durasi, jam, dan tanggal ditebalkan agar pembaca langsung melihat angka yang bermasalah. */
const FACT_PATTERN =
  /(\([+-]\d+ menit\)|[+-]?\d+ menit|\d{2}[:.]\d{2}(?:\s*[–-]\s*\d{2}[:.]\d{2})?(?: WIB)?|\d{1,2} (?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember) \d{4})/g;

/**
 * Kalimat dari layanan validasi (alasan validitas / temuan) dalam format Indonesia:
 * tanggal & jam dimanusiakan, lalu durasi, jam, dan tanggal ditebalkan.
 */
export function AiText({ text }: { text: string }) {
  return humanizeAiText(stripReasonPrefix(text))
    .split(FACT_PATTERN)
    .map((part, index) => (index % 2 === 1 ? <strong key={index} className="font-semibold text-text">{part}</strong> : part));
}
