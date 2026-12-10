import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getNonceStore, resetNonceStore } from '../../src/core/nonce-store.js';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf-8')) as {
  dependencies?: Record<string, string>;
};

afterEach(() => {
  resetNonceStore();
  vi.restoreAllMocks();
});

describe('nonce store Redis backend', () => {
  it('declares ioredis as a runtime dependency, so REDIS_URL can actually load it', async () => {
    expect(pkg.dependencies?.ioredis).toBeTruthy();
    const mod = await import('ioredis');
    expect(typeof mod.default).toBe('function');
  });

  it('falls back to a working in-memory store when the configured Redis is unreachable', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const store = await getNonceStore('redis://127.0.0.1:1');
    const expiresAt = Math.floor(Date.now() / 1000) + 60;

    await store.set('eip155:8453', '0xAbC0000000000000000000000000000000000001', '0x01', expiresAt);

    expect(await store.has('eip155:8453', '0xabc0000000000000000000000000000000000001', '0x01')).toBe(true);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('falling back to in-memory store'));
  });

  it('closes the failed Redis client instead of leaving it reconnecting in the background', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});

    await getNonceStore('redis://127.0.0.1:1');
    // The client's retry strategy would reconnect after 100ms, 200ms, ...
    await new Promise((resolve) => setTimeout(resolve, 500));

    const reconnectNoise = errors.mock.calls.filter((call) =>
      String(call[0]).includes('[ioredis] Unhandled error event')
    );
    expect(reconnectNoise).toEqual([]);
  });

  it.skipIf(!process.env.TEST_REDIS_URL)(
    'shares recorded nonces between store instances through a real Redis',
    async () => {
      const url = process.env.TEST_REDIS_URL as string;
      const nonce = `0x${Date.now().toString(16)}`;
      const expiresAt = Math.floor(Date.now() / 1000) + 60;

      const first = await getNonceStore(url);
      await first.set('eip155:8453', '0x00000000000000000000000000000000000000aa', nonce, expiresAt);

      resetNonceStore();
      const second = await getNonceStore(url);

      expect(second).not.toBe(first);
      expect(await second.has('eip155:8453', '0x00000000000000000000000000000000000000aa', nonce)).toBe(true);
    }
  );
});
