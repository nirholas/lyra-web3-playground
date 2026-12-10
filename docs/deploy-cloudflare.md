# Deploying to Cloudflare Workers

https://smart-contract-playground.nirholas.workers.dev runs on Cloudflare Workers with Static Assets.

| | |
|---|---|
| Live site | https://smart-contract-playground.nirholas.workers.dev |
| Worker name | `smart-contract-playground` |
| Configuration | [`wrangler.jsonc`](../wrangler.jsonc) |
| Static files | `dist/` (built by Vite) |
| Worker code | [`worker/`](../worker/), runs for `/api/*` and every page navigation (not for `/assets/*`) |
| Deploy command | `npm run deploy:cloudflare` |

## How requests are served

- **Hashed bundles.** Requests under `/assets/` are served straight from `dist/` by Workers Static Assets and never reach the Worker.
- **Pages.** `run_worker_first: ["/*", "!/assets/*"]` sends every other request to [`worker/index.ts`](../worker/index.ts). A path that matches a route in [`worker/routes.ts`](../worker/routes.ts) (the table mirrors the `<Route>` list in `src/App.tsx`) gets `index.html` with that route's own title, description and canonical written into the head ([`worker/pageMeta.ts`](../worker/pageMeta.ts)). A path that matches no route and no file answers HTTP 404 with the same shell, marked `noindex`, and React renders the in-app "Page not found" screen. Other files (`robots.txt`, `llms.txt`, images) come from `dist/` unchanged. `not_found_handling` is `none`, so a missing file is a real 404.
- **Adding a page.** Add the `<Route>` in `src/App.tsx`, the matching entry in `worker/routes.ts`, and run `npm run sitemap`. `tests/routes.test.ts` fails if the three disagree. `/tutorial/<id>` only matches ids in the tutorial catalog: `worker/tutorialIds.ts` is generated from `src/data/tutorials.ts` by `npm run tutorial-ids` (also the first step of `npm run build`), and the same test fails when the committed list drifts from the catalog.
- **Headers.** [`public/_headers`](../public/_headers) adds security headers to every response and a one-year immutable cache to the hashed files in `/assets/`.
- **API.** `/api/*` requests are handled by the same Worker:

| Route | Method | Purpose |
|---|---|---|
| `/api/translate` | POST | Translate UI strings. Body: `{ "texts": { "key": "English text" }, "targetLanguage": "es" }`. Returns `{ "translations": {...}, "cached": true/false }` |
| `/api/generate-contract` | POST | Write Solidity from a description. Body: `{ "prompt": "..." }`, or `{ "prompt": "...", "repair": { "code": "...", "errors": "..." } }` to fix a file that failed to compile. Returns `{ "code", "contractName", "model" }` |
| `/api/health` | GET | Returns `{ "ok": true }` |

Translation uses the `@cf/meta/llama-3.3-70b-instruct-fp8-fast` model on Workers AI (binding `AI`). Each translated batch is stored in Workers KV (binding `TRANSLATIONS`) for 30 days, so a batch is translated once for all visitors. If the model returns an answer that is missing a key, the Worker retries once and then responds with 502. The browser keeps the English text and does not cache the failed result.

Contract generation uses `@cf/qwen/qwen2.5-coder-32b-instruct` on the same `AI` binding (see [`worker/generateContract.ts`](../worker/generateContract.ts)). It was picked over `gpt-oss-120b` and `qwen3.8-27b` in a compile test: most answers compile on the first try and the rest after one repair pass, in 10 to 25 seconds. A rate limiting binding (`GENERATE_LIMITER`) allows 6 generations per minute per IP and answers 429 above that. When the daily free neuron allowance runs out (error 4006), the endpoint answers 503 with a message that says when it resets.

## Free plan fit

| Limit (free plan) | This site |
|---|---|
| 100,000 Worker requests per day | `/api/*` calls and page navigations count (page views, `robots.txt`, `llms.txt`, images). Hashed bundles under `/assets/` do not |
| 10 ms CPU per request | The Worker waits on Workers AI and KV, which is not CPU time |
| 20,000 static files, 25 MiB each | About 620 files, the largest under 10 MiB |
| Workers AI: 10,000 neurons per day | Translation runs once per batch and language, then is served from KV. A contract generation costs 60 to 120 neurons, so about 100 a day |
| Rate limiting bindings | Included in the free plan; one namespace (`1001`) for generation |
| KV: 100,000 reads and 1,000 writes per day | One read per translation request, one write per new batch |

No paid plan and no secrets are needed.

## First deploy on a new account

1. Log in, or export an API token that can edit Workers scripts, Workers KV and Workers AI:

   ```bash
   npx wrangler login
   # or
   export CLOUDFLARE_API_TOKEN=...   # do not commit this
   export CLOUDFLARE_ACCOUNT_ID=...
   ```

2. Create the KV namespace and put the returned `id` in `wrangler.jsonc` under `kv_namespaces`:

   ```bash
   npx wrangler kv namespace create TRANSLATIONS
   ```

3. Build and deploy:

   ```bash
   npm ci
   npm run deploy:cloudflare
   ```

The site is served at `https://smart-contract-playground.<your-subdomain>.workers.dev`.

## Every later deploy

```bash
npm run deploy:cloudflare
```

This runs `npm run build` (type-checks the app and the Worker, then builds `dist/`) and then `wrangler deploy`.

## Test locally before deploying

```bash
npm run preview:cloudflare
```

This serves the built site and the Worker at http://localhost:8787 through `wrangler dev`. The `AI` binding always calls the real Workers AI service, so translation works locally once you are logged in.

## Custom domain

To serve the site on your own domain, add the zone to Cloudflare, then add a route in `wrangler.jsonc`:

```jsonc
"routes": [{ "pattern": "playground.example.com", "custom_domain": true }]
```

Run `npm run deploy:cloudflare` again. Cloudflare creates the DNS record and issues the certificate.

## Rollback

```bash
npx wrangler deployments list
npx wrangler rollback <version-id>
```

You can also open **Workers & Pages → smart-contract-playground → Deployments** in the dashboard and roll back to an earlier version.

## Logs

```bash
npx wrangler tail smart-contract-playground
```

Observability is enabled in `wrangler.jsonc`, so logs also appear under **Workers & Pages → smart-contract-playground → Logs**.
