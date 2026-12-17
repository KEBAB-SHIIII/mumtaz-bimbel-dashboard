import { describe, expect, it } from 'vitest';
import { createTestDatabase } from './helpers/test-db.js';

const EXPECTED_INDEXES = [
  'anomaly_flags_related_session_idx',
  'student_grade_audit_student_created_idx',
  'lesson_sessions_status_date_idx',
  'lesson_sessions_date_submitted_id_idx',
  'lesson_sessions_tutor_date_submitted_idx',
  'users_role_full_name_idx',
  'students_active_full_name_idx',
] as const;

describe('index performa (migration 0016)', () => {
  it('memasang 7 index aditif pada tabel jalur transaksi dan pencarian', async () => {
    const database = await createTestDatabase();
    try {
      const placeholders = EXPECTED_INDEXES.map((_, index) => `$${index + 1}`).join(', ');
      const { rows } = await database.sessionPool.query(
        `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname IN (${placeholders})`,
        [...EXPECTED_INDEXES],
      );
      const installed = rows
        .map((row) => (row as { indexname: string }).indexname)
        .sort();
      expect(installed).toEqual([...EXPECTED_INDEXES].sort());
    } finally {
      await database.close();
    }
  });

  it('index parsial anomaly_flags hanya memuat relasi yang tidak null', async () => {
    const database = await createTestDatabase();
    try {
      const { rows } = await database.sessionPool.query(
        "SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'anomaly_flags_related_session_idx'",
      );
      expect((rows[0] as { indexdef: string }).indexdef).toMatch(/WHERE .*related_lesson_session_id.* IS NOT NULL/i);
    } finally {
      await database.close();
    }
  });
});
