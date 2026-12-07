import type { LearningSummaryStatus } from '@mumtaz/contracts';

/** Kategori ikon mata pelajaran (dipetakan dinamis dari kata kunci nama mapel + fallback `general`). */
export type SubjectIconKey =
  | 'math'
  | 'religion'
  | 'language'
  | 'science'
  | 'social'
  | 'art'
  | 'tech'
  | 'writing'
  | 'general';

export interface SubjectStyle {
  /** Kertas catatan tempel (latar + warna selotip `before:`). */
  noteClass: string;
  /** Garis proporsi jumlah sesi. */
  barClass: string;
  /** Wadah ikon lembut + warna ikon kontras AA (≥ 4,5:1). */
  badgeClass: string;
  /** Kategori ikon dinamis untuk mata pelajaran. */
  iconKey: SubjectIconKey;
}

export interface SessionCardStyle {
  /** Latar kertas pastel + garis tepi tipis + warna selotip di atas (`before:`). */
  cardClass: string;
  /** Warna teks aksen (waktu relatif, label Materi, teks badge status). */
  accentTextClass: string;
  /** Warna titik 6px di dalam badge status (`● Berkembang baik`). */
  dotClass: string;
  /** Label status perkembangan dalam Bahasa Indonesia, atau `null` bila belum dibuka. */
  statusLabel: string | null;
}

/** Empat nada palet landing page. Kelas ditulis utuh agar terdeteksi Tailwind. */
const TONES = [
  { noteClass: 'bg-pastel-blue before:bg-bar-blue/60', barClass: 'bg-bar-blue', badgeClass: 'bg-pastel-blue text-ink-blue' },
  { noteClass: 'bg-pastel-teal before:bg-bar-teal/60', barClass: 'bg-bar-teal', badgeClass: 'bg-pastel-teal text-ink-teal' },
  { noteClass: 'bg-pastel-amber before:bg-bar-amber/60', barClass: 'bg-bar-amber', badgeClass: 'bg-pastel-amber text-ink-amber' },
  { noteClass: 'bg-pastel-sky before:bg-bar-sky/60', barClass: 'bg-bar-sky', badgeClass: 'bg-pastel-sky text-ink-sky' },
] as const;

/** Nada tetap untuk mapel yang paling sering muncul agar berbeda satu sama lain. */
const FIXED_TONE: Record<string, number> = {
  matematika: 0,
  'bahasa indonesia': 1,
  'mengaji, tajwid, dan hafalan': 2,
  'bahasa inggris': 3,
};

/** Nama mapel bawaan yang memuat koma (lihat `COMMA_SUBJECTS` backend impor). */
const COMMA_NAMES = ['mengaji, tajwid, dan hafalan'];

/**
 * Aturan kata kunci dinamis untuk memilih ikon mapel baru secara otomatis.
 * Urutan sengaja menempatkan kategori spesifik lebih dulu agar nama gabungan tetap akurat.
 */
const SUBJECT_ICON_RULES: ReadonlyArray<{ key: SubjectIconKey; pattern: RegExp }> = [
  {
    key: 'math',
    pattern: /\b(matematika|mtk|math|hitung|berhitung|calistung|aritmatika|aljabar|geometri|kalkulus|statistika|sempoa)\b/i,
  },
  {
    key: 'religion',
    pattern: /\b(mengaji|ngaji|tajwid|hafalan|tahfidz|tahfiz|iqro|iqra|quran|al-?quran|pai|agama|fiqih|fikih|akidah|aqidah|hadits|hadis|sirah)\b/i,
  },
  {
    key: 'science',
    pattern: /\b(ipa|ipas|fisika|kimia|biologi|sains|science)\b/i,
  },
  {
    key: 'social',
    pattern: /\b(ips|sejarah|geografi|ekonomi|sosiologi|pkn|ppkn|kewarganegaraan|akuntansi|antropologi)\b/i,
  },
  {
    key: 'language',
    pattern: /\b(bahasa|inggris|english|arab|arabic|mandarin|jepang|jerman|prancis|vocabulary|grammar|speaking|literasi)\b/i,
  },
  {
    key: 'art',
    pattern: /\b(mewarnai|menggambar|gambar|seni|lukis|sbk|sbdp|prakarya|kerajinan|musik|tari)\b/i,
  },
  {
    key: 'tech',
    pattern: /\b(komputer|tik|informatika|coding|koding|pemrograman|robotika|robotik|desain)\b/i,
  },
  {
    key: 'writing',
    pattern: /\b(menulis|tulis|dikte|membaca|baca|karangan|kaligrafi)\b/i,
  },
];

/** Sesi multi-mapel datang sebagai "A, B" → gaya mengikuti mapel pertama; nama berkoma tetap utuh. */
function leadingSubject(key: string): string {
  return COMMA_NAMES.find((known) => key.startsWith(known)) ?? key.split(', ')[0] ?? key;
}

function resolveSubjectIconKey(normalizedLeading: string): SubjectIconKey {
  if (!normalizedLeading) return 'general';
  for (const rule of SUBJECT_ICON_RULES) {
    if (rule.pattern.test(normalizedLeading)) return rule.key;
  }
  return 'general';
}

function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/**
 * Identitas warna & ikon dinamis mapel untuk portal Orang Tua.
 * - Warna: 4 nada tetap untuk mapel utama, sisanya deterministik dari hash nama.
 * - Ikon: cocokkan kata kunci kategori secara otomatis; mapel baru tanpa kecocokan memakai ikon `general`.
 */
export function subjectStyle(name: string): SubjectStyle {
  const key = leadingSubject(name.trim().toLowerCase());
  const tone = TONES[FIXED_TONE[key] ?? hash(key) % TONES.length] ?? TONES[0];
  return { ...tone, iconKey: resolveSubjectIconKey(key) };
}

/**
 * Empat warna lembut kartu Catatan Belajar sesuai konteks status perkembangan:
 * - `very_good`       → Teal lembut ("Sangat baik")
 * - `good`            → Biru lembut ("Berkembang baik")
 * - `needs_attention` → Amber lembut ("Perlu pendampingan")
 * - belum dibuka      → Kertas krem hangat (netral sebelum ringkasan dibuka)
 */
const SESSION_CARD_THEMES: Record<LearningSummaryStatus | 'pending', SessionCardStyle> = {
  very_good: {
    cardClass: 'bg-pastel-teal border-bar-teal/60 before:bg-bar-teal/85',
    accentTextClass: 'text-ink-teal',
    dotClass: 'bg-ink-teal',
    statusLabel: 'Sangat baik',
  },
  good: {
    cardClass: 'bg-pastel-blue border-bar-blue/60 before:bg-bar-blue/85',
    accentTextClass: 'text-ink-blue',
    dotClass: 'bg-ink-blue',
    statusLabel: 'Berkembang baik',
  },
  needs_attention: {
    cardClass: 'bg-pastel-amber border-bar-amber/70 before:bg-bar-amber/85',
    accentTextClass: 'text-ink-amber',
    dotClass: 'bg-ink-amber',
    statusLabel: 'Perlu pendampingan',
  },
  pending: {
    cardClass: 'bg-pastel-paper border-bar-paper/75 before:bg-bar-paper/90',
    accentTextClass: 'text-ink-paper',
    dotClass: 'bg-ink-paper',
    statusLabel: null,
  },
};

export function sessionCardStyle(status?: LearningSummaryStatus): SessionCardStyle {
  return SESSION_CARD_THEMES[status ?? 'pending'];
}
