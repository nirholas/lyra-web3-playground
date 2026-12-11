/**
 * Cloudflare Worker for the Smart Contract Playground.
 *
 * Static files in dist/ come from Workers Static Assets. Requests under /api/
 * and every page navigation run here (see run_worker_first in wrangler.jsonc;
 * only the hashed bundles under /assets/ skip the Worker) so that:
 *  - a path that matches no route in worker/routes.ts answers 404 with the app
 *    shell, which renders the in-app "page not found" screen, and
 *  - each real route gets its own title, description and canonical in the HTML.
 */

import { parseTranslateRequest, translate, type TranslateEnv } from './translate';
import { generateContract, parseGenerateRequest, type GenerateEnv } from './generateContract';
import { parseAssistantRequest, runAssistant, ASSISTANT_MODEL, type AssistantEnv } from './assistant';
import { applyPageMeta, resolvePage } from './pageMeta';
import { matchRoute } from './routes';

interface Env extends TranslateEnv, GenerateEnv, AssistantEnv {
  ASSETS: Fetcher;
  /** Per-visitor limit on contract generation, configured in wrangler.jsonc. */
  GENERATE_LIMITER: RateLimit;
  /** Per-visitor limit on workspace assistant questions, configured in wrangler.jsonc. */
  ASSISTANT_LIMITER: RateLimit;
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

async function handleAssistant(request: Request, env: Env): Promise<Response> {
  const read = await readJsonBody(request);
  if (!read.ok) return read.response;
  const parsed = parseAssistantRequest(read.body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const visitor = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const { success } = await env.ASSISTANT_LIMITER.limit({ key: visitor });
  if (!success) {
    return json({ error: 'Too many questions in the last minute. Wait a moment and ask again.' }, 429);
  }

  try {
    const stream = await runAssistant(env, parsed.value);
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Assistant-Model': ASSISTANT_MODEL,
        ...CORS_HEADERS,
      },
    });
  } catch (error) {
    console.error('assistant failed', error);
    if (/\b4006\b|daily free allocation/i.test(String(error))) {
      return json({ error: 'The assistant has used its allowance for today. It resets at 00:00 UTC.' }, 503);
    }
    return json({ error: 'The AI model is unavailable right now. Try again shortly.' }, 503);
  }
}

/** Serve the app shell (the built index.html) with the head written for this path. */
async function serveShell(request: Request, env: Env, url: URL): Promise<Response> {
  const shell = await env.ASSETS.fetch(new Request(new URL('/', url), { method: 'GET' }));
  if (!shell.ok) return shell;

  const page = resolvePage(url.pathname);
  const html = applyPageMeta(await shell.text(), page);
  // Keep the security headers that public/_headers puts on the shell, drop the ones
  // that describe the unmodified body.
  const headers = new Headers(shell.headers);
  for (const name of ['Content-Length', 'Content-Encoding', 'ETag']) headers.delete(name);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
  if (page.noindex) headers.set('X-Robots-Tag', 'noindex');
  return new Response(request.method === 'HEAD' ? null : html, { status: page.status, headers });
}

/** A path whose last segment has a file extension is a file request, not a page. */
function looksLikeFile(pathname: string): boolean {
  return /\.[A-Za-z0-9]{1,8}$/.test(pathname);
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
      if (url.pathname === '/api/assistant') {
        return handleAssistant(request, env);
      }
      if (url.pathname === '/api/health') {
        return json({ ok: true, ai: typeof env.AI?.run === 'function', model: ASSISTANT_MODEL });
      }
      return json({ error: `No API route at ${url.pathname}` }, 404);
    }

    const isRead = request.method === 'GET' || request.method === 'HEAD';
    if (isRead && matchRoute(url.pathname)) {
      return serveShell(request, env, url);
    }

    const asset = await env.ASSETS.fetch(request);
    if (isRead && asset.status === 404 && !looksLikeFile(url.pathname)) {
      return serveShell(request, env, url);
    }
    return asset;
  },
} satisfies ExportedHandler<Env>;
