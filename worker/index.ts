/**
 * Cloudflare Worker for the Smart Contract Playground.
 *
 * Static files in dist/ are served by Workers Static Assets without invoking
 * this script (see wrangler.jsonc). Only requests under /api/ run here.
 */

import { parseTranslateRequest, translate, type TranslateEnv } from './translate';
import { generateContract, parseGenerateRequest, type GenerateEnv } from './generateContract';

interface Env extends TranslateEnv, GenerateEnv {
  ASSETS: Fetcher;
  /** Per-visitor limit on contract generation, configured in wrangler.jsonc. */
  GENERATE_LIMITER: RateLimit;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
}

async function readJsonBody(request: Request): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  if (request.method !== 'POST') {
    return { ok: false, response: json({ error: 'Use POST with a JSON body' }, 405) };
  }
  try {
    return { ok: true, body: await request.json() };
  } catch {
    return { ok: false, response: json({ error: 'Request body is not valid JSON' }, 400) };
  }
}

async function handleTranslate(request: Request, env: Env): Promise<Response> {
  const read = await readJsonBody(request);
  if (!read.ok) return read.response;

  const parsed = parseTranslateRequest(read.body);
  if (!parsed.ok) {
    return json({ error: parsed.error }, 400);
  }

  try {
    const outcome = await translate(env, parsed.value);
    return json(outcome.body, outcome.status);
  } catch (error) {
    console.error('translate failed', error);
    return json({ error: 'The translation service is unavailable right now. Try again shortly.' }, 503);
  }
}

async function handleGenerateContract(request: Request, env: Env): Promise<Response> {
  const read = await readJsonBody(request);
  if (!read.ok) return read.response;

  const parsed = parseGenerateRequest(read.body);
  if (!parsed.ok) {
    return json({ error: parsed.error }, 400);
  }

  const visitor = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const { success } = await env.GENERATE_LIMITER.limit({ key: visitor });
  if (!success) {
    return json({ error: 'Too many generations in the last minute. Wait a moment and try again.' }, 429);
  }

  try {
    const outcome = await generateContract(env, parsed.value);
    return json(outcome.body, outcome.status);
  } catch (error) {
    console.error('generate-contract failed', error);
    // Workers AI reports an exhausted daily allowance as error 4006.
    if (/\b4006\b|daily free allocation/i.test(String(error))) {
      return json({ error: 'The AI generator has used its allowance for today. It resets at 00:00 UTC; until then, start from a template.' }, 503);
    }
    return json({ error: 'The AI model is unavailable right now. Try again shortly, or start from a template.' }, 503);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
      if (url.pathname === '/api/translate') {
        return handleTranslate(request, env);
      }
      if (url.pathname === '/api/generate-contract') {
        return handleGenerateContract(request, env);
      }
      if (url.pathname === '/api/health') {
        return json({ ok: true });
      }
      return json({ error: `No API route at ${url.pathname}` }, 404);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
