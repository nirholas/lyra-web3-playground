import { describe, it, expect, vi, afterEach } from 'vitest';
import { generateShareToken } from '../src/utils/shareToken';

// A share token is the only secret guarding an unlisted project link, so it must
// come from the CSPRNG. Math.random is predictable from a handful of outputs.
describe('generateShareToken', () => {
  afterEach(() => vi.restoreAllMocks());

  it('never calls Math.random', () => {
    const spy = vi.spyOn(Math, 'random');
    generateShareToken();
    expect(spy).not.toHaveBeenCalled();
  });

  it('draws from crypto.getRandomValues', () => {
    const spy = vi.spyOn(globalThis.crypto, 'getRandomValues');
    generateShareToken();
    expect(spy).toHaveBeenCalled();
  });

  it('returns 12 URL-safe alphanumeric characters', () => {
    for (let i = 0; i < 200; i++) expect(generateShareToken()).toMatch(/^[A-Za-z0-9]{12}$/);
  });

  it('does not repeat across many draws', () => {
    const seen = new Set(Array.from({ length: 5000 }, () => generateShareToken()));
    expect(seen.size).toBe(5000);
  });
});
