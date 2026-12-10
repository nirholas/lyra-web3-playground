/**
 * UI string translation for the Smart Contract Playground.
 *
 * Runs on Cloudflare Workers AI and stores every translated batch in KV, so a
 * given batch of strings is translated once for all visitors instead of once
 * per browser.
 */

export const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  es: 'Spanish',
  zh: 'Chinese (Simplified)',
  fr: 'French',
  de: 'German',
  ja: 'Japanese',
  ko: 'Korean',
  pt: 'Portuguese (Brazilian)',
  ru: 'Russian',
  ar: 'Arabic',
};

export const TRANSLATION_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

/** Limits that keep one request inside a single model call and the free plan. */
export const MAX_KEYS = 100;
export const MAX_TOTAL_CHARS = 16_000;

/** Bump to invalidate every cached translation after a prompt or model change. */
const CACHE_VERSION = 'v1';
const CACHE_TTL_SECONDS = 60 * 60 * 24 * 30;

export interface TranslateRequest {
  texts: Record<string, string>;
  targetLanguage: string;
  sourceLanguage: string;
}

export type ParseResult =
  | { ok: true; value: TranslateRequest }
  | { ok: false; error: string };

export function parseTranslateRequest(body: unknown): ParseResult {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object' };
  }
  const { texts, targetLanguage, sourceLanguage = 'en' } = body as Record<string, unknown>;

  if (!texts || typeof texts !== 'object' || Array.isArray(texts)) {
    return { ok: false, error: 'texts must be an object of key to string' };
  }
  const entries = Object.entries(texts as Record<string, unknown>);
  if (entries.length === 0) {
    return { ok: false, error: 'texts must contain at least one string' };
  }
  if (entries.length > MAX_KEYS) {
    return { ok: false, error: `texts may contain at most ${MAX_KEYS} strings per request` };
  }
  let totalChars = 0;
  for (const [key, value] of entries) {
    if (typeof value !== 'string') {
      return { ok: false, error: `texts.${key} must be a string` };
    }
    totalChars += key.length + value.length;
  }
  if (totalChars > MAX_TOTAL_CHARS) {
    return { ok: false, error: `texts may total at most ${MAX_TOTAL_CHARS} characters per request` };
  }
  if (typeof targetLanguage !== 'string' || !LANGUAGE_NAMES[targetLanguage]) {
    return { ok: false, error: `targetLanguage must be one of: ${Object.keys(LANGUAGE_NAMES).join(', ')}` };
  }
  if (typeof sourceLanguage !== 'string' || !LANGUAGE_NAMES[sourceLanguage]) {
    return { ok: false, error: `sourceLanguage must be one of: ${Object.keys(LANGUAGE_NAMES).join(', ')}` };
  }

  return {
    ok: true,
    value: { texts: texts as Record<string, string>, targetLanguage, sourceLanguage },
  };
}

export function buildMessages(req: TranslateRequest) {
  const source = LANGUAGE_NAMES[req.sourceLanguage];
  const target = LANGUAGE_NAMES[req.targetLanguage];
  return [
    {
      role: 'system',
      content:
        'You are a professional UI translator. Respond with one JSON object only, no markdown and no explanation.',
    },
    {
      role: 'user',
      content: [
        `Translate the values of this JSON object from ${source} to ${target}.`,
        'Rules:',
        '1. Return a JSON object with exactly the same keys.',
        '2. Keep placeholders such as {name} or {count} exactly as written.',
        '3. Use natural wording suitable for a web application interface.',
        '4. Do not translate brand or technical terms such as "Web3", "Solidity", "DeFi", "NFT", "IDE".',
        '',
        JSON.stringify(req.texts),
      ].join('\n'),
    },
  ];
}

/**
 * Read the model output as a translation of `texts`. Returns null unless every
 * requested key comes back as a string, so a partial answer is never served.
 */
export function parseModelOutput(
  output: unknown,
  texts: Record<string, string>
): Record<string, string> | null {
  let candidate: unknown = output;
  if (typeof candidate === 'string') {
    let raw = candidate.trim();
    if (raw.startsWith('```')) {
      raw = raw.replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
    }
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    try {
      candidate = JSON.parse(raw.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;

  const record = candidate as Record<string, unknown>;
  const result: Record<string, string> = {};
  for (const key of Object.keys(texts)) {
    const value = record[key];
    if (typeof value !== 'string' || value.trim() === '') return null;
    result[key] = value;
  }
  return result;
}

async function cacheKey(req: TranslateRequest): Promise<string> {
  const sorted = Object.keys(req.texts)
    .sort()
    .map((key) => [key, req.texts[key]]);
  const payload = JSON.stringify([TRANSLATION_MODEL, req.sourceLanguage, req.targetLanguage, sorted]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `translate:${CACHE_VERSION}:${req.targetLanguage}:${hex}`;
}

export interface TranslateEnv {
  AI: Ai;
  TRANSLATIONS: KVNamespace;
}

export type TranslateOutcome =
  | { status: 200; body: { translations: Record<string, string>; cached: boolean } }
  | { status: 502; body: { error: string } };

export async function translate(env: TranslateEnv, req: TranslateRequest): Promise<TranslateOutcome> {
  if (req.targetLanguage === req.sourceLanguage) {
    return { status: 200, body: { translations: req.texts, cached: false } };
  }

  const key = await cacheKey(req);
  const stored = await env.TRANSLATIONS.get<Record<string, string>>(key, 'json');
  if (stored) {
    return { status: 200, body: { translations: stored, cached: true } };
  }

  // One retry covers the occasional answer that drops a key or breaks JSON.
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = (await env.AI.run(TRANSLATION_MODEL, {
      messages: buildMessages(req),
      temperature: 0.2,
      max_tokens: 4096,
      response_format: { type: 'json_object' },
    })) as { response?: unknown };

    const translations = parseModelOutput(result?.response, req.texts);
    if (translations) {
      await env.TRANSLATIONS.put(key, JSON.stringify(translations), {
        expirationTtl: CACHE_TTL_SECONDS,
      });
      return { status: 200, body: { translations, cached: false } };
    }
  }

  return { status: 502, body: { error: 'The translation model returned an incomplete answer. Try again.' } };
}
