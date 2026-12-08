// @vitest-environment node
/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { sessionCardStyle, subjectStyle } from '../../features/parent/subject-style';

describe('subjectStyle: identitas warna & ikon dinamis mapel', () => {
  it('mapel tak dikenal tetap mendapat nada warna, badge, dan ikon fallback tanpa error', () => {
    expect(subjectStyle('Seni Rupa').barClass).toMatch(/^bg-bar-(blue|teal|amber|sky)$/);
    expect(subjectStyle('Seni Rupa').badgeClass).toMatch(/^bg-pastel-(blue|teal|amber|sky) text-ink-(blue|teal|amber|sky)$/);
    expect(subjectStyle('').barClass).toMatch(/^bg-bar-(blue|teal|amber|sky)$/);
    expect(subjectStyle('').iconKey).toBe('general');
    expect(subjectStyle('Pramuka').iconKey).toBe('general');
  });

  it('warna & ikon deterministik: nama sama (beda huruf besar) → gaya sama', () => {
    expect(subjectStyle('Bahasa Inggris')).toEqual(subjectStyle('bahasa inggris'));
    expect(subjectStyle('Matematika').barClass).toMatch(/^bg-bar-(blue|teal|amber|sky)$/);
  });

  it('memetakan ikon secara dinamis untuk mapel baru berdasarkan kata kunci kategori', () => {
    expect(subjectStyle('Matematika Olimpiade').iconKey).toBe('math');
    expect(subjectStyle('Calistung Dasar').iconKey).toBe('math');
    expect(subjectStyle('Mengaji, Tajwid, dan Hafalan').iconKey).toBe('religion');
    expect(subjectStyle('Tahfidz Quran').iconKey).toBe('religion');
    expect(subjectStyle("Muroja'ah").iconKey).toBe('religion');
    expect(subjectStyle('Muroja’ah').iconKey).toBe('religion');
    expect(subjectStyle("Qur'an Hadis").iconKey).toBe('religion');
    expect(subjectStyle('Qur’an').iconKey).toBe('religion');
    expect(subjectStyle('Akidah Akhlak').iconKey).toBe('religion');
    expect(subjectStyle('Sejarah Kebudayaan Islam').iconKey).toBe('religion');
    expect(subjectStyle('Bahasa Jepang').iconKey).toBe('language');
    expect(subjectStyle('Bahasa Dayak').iconKey).toBe('language');
    expect(subjectStyle('Public Speaking').iconKey).toBe('language');
    expect(subjectStyle('Fisika Dasar').iconKey).toBe('science');
    expect(subjectStyle('Ekonomi').iconKey).toBe('social');
    expect(subjectStyle('Seni Musik').iconKey).toBe('art');
    expect(subjectStyle('Mewarnai').iconKey).toBe('art');
    expect(subjectStyle('PJOK').iconKey).toBe('sport');
    expect(subjectStyle('Robotika').iconKey).toBe('tech');
    expect(subjectStyle('TIKOM').iconKey).toBe('tech');
    expect(subjectStyle('Kaligrafi').iconKey).toBe('writing');
  });

  it('sesi multi-mapel memakai gaya mapel pertama (termasuk mapel bernama koma)', () => {
    expect(subjectStyle('Matematika, Bahasa Inggris')).toEqual(subjectStyle('Matematika'));
    expect(subjectStyle('Bahasa Inggris, Matematika')).toEqual(subjectStyle('Bahasa Inggris'));
    expect(subjectStyle('Mengaji, Tajwid, dan Hafalan, Matematika')).toEqual(subjectStyle('Mengaji, Tajwid, dan Hafalan'));
    expect(subjectStyle('Seni Rupa, Matematika')).toEqual(subjectStyle('Seni Rupa'));
  });
});

describe('sessionCardStyle: 4 warna kontekstual kartu Catatan Belajar', () => {
  it('memetakan 3 status perkembangan + kondisi belum dibuka ke 4 tema pastel berbeda', () => {
    expect(sessionCardStyle('very_good').cardClass).toContain('bg-pastel-teal');
    expect(sessionCardStyle('very_good').statusLabel).toBe('Sangat baik');

    expect(sessionCardStyle('good').cardClass).toContain('bg-pastel-blue');
    expect(sessionCardStyle('good').statusLabel).toBe('Berkembang baik');

    expect(sessionCardStyle('needs_attention').cardClass).toContain('bg-pastel-amber');
    expect(sessionCardStyle('needs_attention').statusLabel).toBe('Perlu pendampingan');

    expect(sessionCardStyle(undefined).cardClass).toContain('bg-pastel-paper');
    expect(sessionCardStyle(undefined).statusLabel).toBeNull();
  });
});

/** Kontras WCAG (rasio luminans relatif) antara dua warna hex. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe('token warna portal Orang Tua', () => {
  // Dibaca dari file sumber: konfigurasi test memakai `css: false`, jadi import CSS selalu kosong.
  const tokens = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8');
  const token = (name: string) => new RegExp(`--color-${name}: (#[0-9a-f]{6});`, 'i').exec(tokens)?.[1] ?? '';

  it('teks ink di atas latar pastel yang sama memenuhi kontras AA (≥ 4,5:1) untuk teks kecil', () => {
    for (const tone of ['blue', 'teal', 'amber', 'sky', 'paper']) {
      expect(contrast(token(`ink-${tone}`), token(`pastel-${tone}`)), tone).toBeGreaterThanOrEqual(4.5);
    }
  });
});
