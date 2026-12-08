import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';

const EXPECTED_BACKFILL: Record<string, string> = {
  Matematika: 'general',
  IPA: 'general',
  IPAS: 'general',
  Fisika: 'general',
  Kimia: 'general',
  IPS: 'general',
  PKN: 'general',
  'Bahasa Indonesia': 'language',
  'Bahasa Inggris': 'language',
  'Bahasa Arab': 'language',
  'Bahasa Dayak': 'language',
  'Mengaji, Tajwid, dan Hafalan': 'religion',
  "Muroja'ah": 'religion',
  'Pendidikan Agama Islam': 'religion',
  "Qur'an Hadis": 'religion',
  'Akidah Akhlak': 'religion',
  Fiqih: 'religion',
  'Sejarah Kebudayaan Islam': 'religion',
  Calistung: 'early_childhood',
  Mewarnai: 'early_childhood',
  'Seni Budaya': 'arts_skills',
  'Seni Musik': 'arts_skills',
  'Seni Rupa': 'arts_skills',
  PJOK: 'arts_skills',
  TIKOM: 'arts_skills',
  Pramuka: 'other',
};

it('mem-backfill kategori 25 mata pelajaran nyata (termasuk apostrof), fallback ke other, dan menolak kategori tak valid', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE TABLE subjects (
        id serial PRIMARY KEY,
        name varchar(120) NOT NULL,
        is_active boolean NOT NULL DEFAULT true
      );
    `);

    for (const name of Object.keys(EXPECTED_BACKFILL)) {
      await db.query('INSERT INTO subjects (name) VALUES ($1)', [name]);
    }

    const migrationSql = readFileSync(new URL('../drizzle/0012_subject_category.sql', import.meta.url), 'utf8');
    await db.exec(migrationSql);

    const { rows } = await db.query<{ name: string; category: string }>('SELECT name, category FROM subjects ORDER BY id');
    expect(Object.fromEntries(rows.map((row) => [row.name, row.category]))).toEqual(EXPECTED_BACKFILL);

    await expect(
      db.query('INSERT INTO subjects (name, category) VALUES ($1, $2)', ['Mapel Ilegal', 'invalid_section']),
    ).rejects.toThrow(/subjects_category_check/i);
  } finally {
    await db.close();
  }
});
