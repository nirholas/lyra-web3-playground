import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearTranslationCache,
  getCachedTranslations,
  translateAllStrings,
  translateTexts,
} from '../src/services/translation';

const texts = { greeting: 'Hello', farewell: 'Goodbye' };

function mockFetchJson(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('translation cache', () => {
  beforeEach(() => {
    clearTranslationCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearTranslationCache();
  });

  it('caches a real translation', async () => {
    mockFetchJson({ translations: { greeting: 'Hola', farewell: 'Adiós' } });

    const result = await translateTexts(texts, 'es');

    expect(result.translations).toEqual({ greeting: 'Hola', farewell: 'Adiós' });
    expect(getCachedTranslations('es')).toEqual({ greeting: 'Hola', farewell: 'Adiós' });
  });

  it('does not cache untranslated text when the server reports a fallback', async () => {
    mockFetchJson({ translations: texts, fallback: true, error: 'Translation API error' });

    const result = await translateTexts(texts, 'es');

    expect(result.translations).toEqual(texts);
    expect(result.error).toBeDefined();
    expect(getCachedTranslations('es')).toBeNull();
  });

  it('does not cache English as a complete translation when a batch fails', async () => {
    mockFetchJson({ error: 'Translation service unavailable' }, 502);

    const result = await translateAllStrings(texts, 'fr');

    expect(result).toEqual(texts);
    expect(getCachedTranslations('fr')).toBeNull();
  });
});
