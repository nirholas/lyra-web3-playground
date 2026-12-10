// Rewrites public/sitemap.xml from the route table in worker/routes.ts.
// Usage: node scripts/generate-sitemap.mjs   (Node 22.18+ strips the types itself)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderSitemap } from '../worker/routes.ts';

const target = fileURLToPath(new URL('../public/sitemap.xml', import.meta.url));
writeFileSync(target, renderSitemap());
console.log(`wrote ${target}`);
