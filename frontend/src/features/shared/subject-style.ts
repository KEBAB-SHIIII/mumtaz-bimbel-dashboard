/**
 * Pemetaan warna dan ikon dinamis mata pelajaran (dibagikan oleh Portal Orang Tua & Portal Tutor).
 *
 * Setiap mata pelajaran baru dari Master Data otomatis mendapatkan:
 * - Nada warna pastel yang deterministik (4 nada utama tetap + hash untuk mapel baru).
 * - Kategori ikon berdasarkan kata kunci nama mapel, dengan fallback `general` (`BookOpen`).
 */

/** Kategori ikon mata pelajaran yang dipetakan dinamis dari nama mapel. */
export type SubjectIconKey =
  | 'math'
  | 'religion'
  | 'language'
  | 'science'
  | 'social'
  | 'art'
  | 'sport'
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

/** Empat nada palet landing page. Kelas ditulis utuh agar terdeteksi Tailwind. */
const TONES = [
  { noteClass: 'bg-pastel-blue before:bg-bar-blue/60', barClass: 'bg-bar-blue', badgeClass: 'bg-pastel-blue text-ink-blue' },
  { noteClass: 'bg-pastel-teal before:bg-bar-teal/60', barClass: 'bg-bar-teal', badgeClass: 'bg-pastel-teal text-ink-teal' },
  { noteClass: 'bg-pastel-amber before:bg-bar-amber/60', barClass: 'bg-bar-amber', badgeClass: 'bg-pastel-amber text-ink-amber' },
  { noteClass: 'bg-pastel-sky before:bg-bar-sky/60', barClass: 'bg-bar-sky', badgeClass: 'bg-pastel-sky text-ink-sky' },
] as const;

/** Nada tetap untuk mapel yang paling sering muncul agar warnanya selalu berbeda satu sama lain. */
const FIXED_TONE: Record<string, number> = {
  matematika: 0,
  'bahasa indonesia': 1,
  'mengaji, tajwid, dan hafalan': 2,
  'bahasa inggris': 3,
};

/** Nama mapel bawaan yang memuat koma (selaras dengan `COMMA_SUBJECTS` pada backend impor). */
const COMMA_NAMES = ['mengaji, tajwid, dan hafalan'];

/**
 * Aturan kata kunci dinamis untuk memilih ikon mapel secara otomatis.
 * Urutan menempatkan kategori spesifik lebih dulu agar nama gabungan tetap akurat.
 */
const SUBJECT_ICON_RULES: ReadonlyArray<{ key: SubjectIconKey; pattern: RegExp }> = [
  {
    key: 'math',
    pattern: /\b(matematika|mtk|math|hitung|berhitung|calistung|aritmatika|aljabar|geometri|kalkulus|statistika|sempoa)\b/i,
  },
  {
    key: 'religion',
    pattern: /\b(mengaji|ngaji|tajwid|hafalan|tahfidz|tahfiz|muroja'?ah|muraja'?ah|iqro|iqra|qur'?an|al-?qur'?an|pai|agama|fiqih|fikih|akidah|aqidah|akhlak|hadits|hadis|sirah|islam)\b/i,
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
    pattern: /\b(bahasa|inggris|english|arab|arabic|dayak|mandarin|jepang|jerman|prancis|vocabulary|grammar|speaking|literasi)\b/i,
  },
  {
    key: 'art',
    pattern: /\b(mewarnai|menggambar|gambar|seni|lukis|sbk|sbdp|prakarya|kerajinan|musik|tari)\b/i,
  },
  {
    key: 'sport',
    pattern: /\b(pjok|olahraga|penjas|penjaskes)\b/i,
  },
  {
    key: 'tech',
    pattern: /\b(komputer|tik|tikom|informatika|coding|koding|pemrograman|robotika|robotik|desain)\b/i,
  },
  {
    key: 'writing',
    pattern: /\b(menulis|tulis|dikte|membaca|baca|karangan|kaligrafi)\b/i,
  },
];

/**
 * Mengambil nama mapel pertama pada sesi multi-mapel ("A, B" → "A"),
 * sambil menjaga nama mapel bawaan yang memang mengandung koma tetap utuh.
 */
function leadingSubject(normalizedName: string): string {
  return COMMA_NAMES.find((known) => normalizedName.startsWith(known)) ?? normalizedName.split(', ')[0] ?? normalizedName;
}

/**
 * Menentukan kategori ikon (`SubjectIconKey`) berdasarkan pencocokan kata kunci.
 * Mengembalikan `'general'` bila belum ada kata kunci yang cocok agar mapel baru tetap rapi.
 */
function resolveSubjectIconKey(normalizedLeading: string): SubjectIconKey {
  if (!normalizedLeading) return 'general';
  for (const rule of SUBJECT_ICON_RULES) {
    if (rule.pattern.test(normalizedLeading)) return rule.key;
  }
  return 'general';
}

/** Menghasilkan nilai hash deterministik (unsigned 32-bit) untuk memilih nada warna mapel baru. */
function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/**
 * Mengembalikan identitas warna dan kategori ikon dinamis untuk satu nama mata pelajaran.
 * Aman dipanggil dengan string kosong maupun nama mapel baru dari Master Data.
 */
export function subjectStyle(name: string): SubjectStyle {
  const key = leadingSubject(name.trim().toLowerCase().replace(/[\u2018\u2019]/g, "'"));
  const tone = TONES[FIXED_TONE[key] ?? hash(key) % TONES.length] ?? TONES[0];
  return { ...tone, iconKey: resolveSubjectIconKey(key) };
}
