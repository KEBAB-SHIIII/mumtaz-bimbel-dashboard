ALTER TABLE "subjects" ADD COLUMN "category" varchar(24) DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_category_check" CHECK ("subjects"."category" IN ('general', 'language', 'religion', 'early_childhood', 'arts_skills', 'other'));--> statement-breakpoint
-- Backfill 25 mata pelajaran yang sudah ada ke 5 section baku; mapel khusus di luar daftar tetap 'other'.
UPDATE "subjects" SET "category" = 'general' WHERE lower("name") IN (
  'matematika', 'ipa', 'ipas', 'fisika', 'kimia', 'ips', 'pkn'
);--> statement-breakpoint
UPDATE "subjects" SET "category" = 'language' WHERE lower("name") IN (
  'bahasa indonesia', 'bahasa inggris', 'bahasa arab', 'bahasa dayak'
);--> statement-breakpoint
UPDATE "subjects" SET "category" = 'religion' WHERE lower("name") IN (
  'mengaji, tajwid, dan hafalan',
  'muroja''ah',
  'pendidikan agama islam',
  'qur''an hadis',
  'akidah akhlak',
  'fiqih',
  'sejarah kebudayaan islam'
);--> statement-breakpoint
UPDATE "subjects" SET "category" = 'early_childhood' WHERE lower("name") IN (
  'calistung', 'mewarnai'
);--> statement-breakpoint
UPDATE "subjects" SET "category" = 'arts_skills' WHERE lower("name") IN (
  'seni budaya', 'seni musik', 'seni rupa', 'pjok', 'tikom'
);
