import { describe, expect, it } from 'vitest';
import { createDatabase } from '../src/db/client.js';

interface PoolWithOptions {
  options: { max: number };
}

describe('createDatabase pool', () => {
  it('memakai max default 15 dan dapat dikonfigurasi', async () => {
    const defaultDb = createDatabase('postgresql://test:test@127.0.0.1:1/mumtaz_test');
    try {
      expect((defaultDb.sessionPool as unknown as PoolWithOptions).options.max).toBe(15);
    } finally {
      await defaultDb.close();
    }

    const customDb = createDatabase('postgresql://test:test@127.0.0.1:1/mumtaz_test', 24);
    try {
      expect((customDb.sessionPool as unknown as PoolWithOptions).options.max).toBe(24);
    } finally {
      await customDb.close();
    }
  });
});
