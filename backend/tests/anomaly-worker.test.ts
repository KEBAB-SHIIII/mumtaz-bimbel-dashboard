import { describe, expect, it } from 'vitest';
import { createLogger } from '../src/lib/logger.js';
import { AnomalyWorker } from '../src/services/anomaly/anomaly-worker.js';

const logger = createLogger({ silent: true });

describe('AnomalyWorker concurrency default', () => {
  it('menjalankan hingga 3 analisis bersamaan secara default tanpa melebihi batas', async () => {
    const started: string[] = [];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const worker = new AnomalyWorker(async (sessionId) => {
      started.push(sessionId);
      await gate;
      return 'completed';
    }, logger);

    worker.enqueue('a');
    worker.enqueue('b');
    worker.enqueue('c');
    worker.enqueue('d');
    // Job tambahan di tick yang sama mulai pada microtask berikutnya.
    await Promise.resolve();
    expect(started).toEqual(['a', 'b', 'c']);

    release();
    await worker.onIdle();
    expect(started).toEqual(['a', 'b', 'c', 'd']);
  });
});
