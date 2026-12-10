# Smart Contract Playground: agent guide

Smart Contract Playground is a browser-based Solidity IDE (React 19, TypeScript, Vite, Monaco). solc runs in a Web Worker, contracts deploy to an in-browser EVM (ethereumjs) or through an injected wallet. A Cloudflare Worker in `worker/` serves `/api/*` (contract generation and translation with Workers AI). The license is all rights reserved (see `LICENSE`).

## Commands

Requires Node.js 22.20+ or 24.5+ (`engines` in `package.json`).

| Task | Command |
|---|---|
| Install | `npm install` |
| Dev server (port 3000) | `npm run dev` |
| Type-check app and Worker, then build `dist/` | `npm run build` |
| Tests (Vitest) | `npm test` (use `npx vitest run` for a single non-watch pass) |
| Rewrite `public/sitemap.xml` from `worker/routes.ts` | `npm run sitemap` |
| Lint (fails above 20 warnings) | `npm run lint` |
| Serve site and Worker locally (port 8787) | `npm run preview:cloudflare` |
| Deploy to Cloudflare Workers (owner only) | `npm run deploy:cloudflare` |

The optional Express backend in `server/` is self-hosted and has its own `package.json`. The hosted site does not use it.

## Layout

- `src/pages/`: route pages; routes are declared in `src/App.tsx`
- `src/utils/contractTemplates.ts`: the contract template library (41 entries)
- `src/data/tutorials.ts`: the tutorials (14 entries)
- `src/services/`: browser services (compiler, translation, contract generator, market data)
- `worker/`: Cloudflare Worker (`index.ts`, `routes.ts` route table, `pageMeta.ts` per-route head, `generateContract.ts`, `translate.ts`)
- `public/`: files served as-is, including `robots.txt`, `sitemap.xml`, `llms.txt`, `llms-full.txt`, `openapi.json`, `.well-known/`
- `tests/`: Vitest tests, one file per module
- `wrangler.jsonc`: Worker, static assets, AI, KV and rate limit bindings

## Rules for changes

- When a template or tutorial is added or removed, update the counts in `README.md`, `index.html`, `public/llms.txt`, `public/llms-full.txt`, `public/ai.txt`, the root `llms.txt` and `llms-full.txt` (copies of the `public/` files), and `public/.well-known/ai-plugin.json`.
- A new page needs the `<Route>` in `src/App.tsx`, an entry in `worker/routes.ts` (title, description, `sitemap: true` if indexable) and `npm run sitemap`. Without the entry the Worker answers 404 for it. `tests/routes.test.ts` enforces this. `/tutorial/:id` only matches ids in `worker/tutorialIds.ts`, generated from `src/data/tutorials.ts` by `npm run tutorial-ids` (part of `npm run build`); adding or renaming a tutorial means regenerating it.
- Do not claim "open source" or the MIT license in new copy: the repository license is all rights reserved.
- Follow the existing code style and add a test beside the existing ones for any bug fix.
- See `CONTRIBUTING.md` for the pull request workflow.

## Terminals

- Run commands in a background terminal so a terminal ID is returned, and close it when the command finishes, whether it succeeds or fails.
- Do not reuse foreground shell sessions: stale sessions block later terminal operations in Codespaces.
- Agent-spawned terminals may be hidden in Codespaces but still work. If one is unresponsive, close it and open a new one.
