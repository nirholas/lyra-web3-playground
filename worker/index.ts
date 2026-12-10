/**
 * Cloudflare Worker for the Smart Contract Playground.
 *
 * Static files in dist/ are served by Workers Static Assets without invoking
 * this script (see wrangler.jsonc). Only requests under /api/ run here.
 */

import { parseTranslateRequest, translate, type TranslateEnv } from './translate';

interface Env extends TranslateEnv {
  ASSETS: Fetcher;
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

async function handleTranslate(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return json({ error: 'Use POST with a JSON body' }, 405);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Request body is not valid JSON' }, 400);
  }

  const parsed = parseTranslateRequest(body);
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
      if (url.pathname === '/api/health') {
        return json({ ok: true });
      }
      return json({ error: `No API route at ${url.pathname}` }, 404);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
