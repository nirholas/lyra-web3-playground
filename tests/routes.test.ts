import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { tutorials } from '../src/data/tutorials';
import { readTutorialIds, renderTutorialIds } from '../scripts/generate-tutorial-ids.mjs';
import { TUTORIAL_IDS } from '../worker/tutorialIds';
import { ROUTES, SITE_URL, canonicalUrl, expandRoute, matchRoute, normalizePath, renderSitemap } from '../worker/routes';
import { readCatalogIds, readGuideIds, renderStudioIds } from '../scripts/generate-studio-ids.mjs';
import { CATALOG_IDS, GUIDE_IDS } from '../worker/studioIds';
import { catalog } from '../src/studio/catalog';
import { GUIDES } from '../src/studio/guides/data';

const root = path.resolve(__dirname, '..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('route table against src/App.tsx', () => {
  const appRoutes = [...read('src/App.tsx').matchAll(/<Route\s+path="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((p) => p !== '*');

  it('reads the routes out of App.tsx', () => {
    expect(appRoutes.length).toBeGreaterThan(20);
  });

  it.each([...new Set(appRoutes)])('has an entry for %s', (pattern) => {
    expect(ROUTES.map((r) => r.pattern)).toContain(pattern);
  });

  it('has no entry that App.tsx does not declare', () => {
    for (const route of ROUTES) expect(appRoutes, route.pattern).toContain(route.pattern);
  });

  it('lists each pattern once', () => {
    const patterns = ROUTES.map((r) => r.pattern);
    expect(new Set(patterns).size).toBe(patterns.length);
  });

  it('never lets a parameterized route shadow a literal one listed after it', () => {
    for (const route of ROUTES.filter((r) => !r.pattern.includes(':'))) {
      expect(matchRoute(route.pattern)?.pattern, route.pattern).toBe(route.pattern);
    }
  });
});

describe('matchRoute', () => {
  it('matches static routes, with or without a trailing slash', () => {
    expect(matchRoute('/')?.pattern).toBe('/');
    expect(matchRoute('/faq')?.pattern).toBe('/faq');
    expect(matchRoute('/faq/')?.pattern).toBe('/faq');
  });

  it('matches parameterized routes', () => {
    expect(matchRoute('/example/erc20-token')?.pattern).toBe('/example/:exampleId');
    expect(matchRoute('/docs/getting-started/first-contract')?.pattern).toBe('/docs/:categoryId/:articleId');
    expect(matchRoute('/shared/abc123')?.pattern).toBe('/shared/:token');
  });

  it('prefers the literal /docs/api over /docs/:categoryId', () => {
    expect(matchRoute('/docs/api')?.pattern).toBe('/docs/api');
  });

  it('returns null for paths that are not routes', () => {
    for (const p of ['/nonexistent-xyz', '/fullstack', '/api', '/faq/extra', '/example', '/example/', '/ide/x', '/docs/a/b/c']) {
      expect(matchRoute(p), p).toBeNull();
    }
  });

  it('is case sensitive for literal segments', () => {
    expect(matchRoute('/FAQ')).toBeNull();
  });

  it('normalizes trailing slashes', () => {
    expect(normalizePath('/about///')).toBe('/about');
    expect(normalizePath('/')).toBe('/');
  });
});

describe('canonicalUrl', () => {
  it('is absolute, without a trailing slash except for the home page', () => {
    expect(canonicalUrl('/')).toBe(`${SITE_URL}/`);
    expect(canonicalUrl('/about/')).toBe(`${SITE_URL}/about`);
  });
});

describe('sitemap', () => {
  it('public/sitemap.xml is exactly what the route table renders (run npm run sitemap)', () => {
    expect(read('public/sitemap.xml')).toBe(renderSitemap());
  });

  it('lists only static, indexable routes', () => {
    for (const route of ROUTES.filter((r) => r.sitemap)) {
      expect(route.pattern, route.pattern).not.toContain(':');
      expect(route.indexable, route.pattern).not.toBe(false);
    }
  });
});

describe('route copy matches the page that renders it', () => {
  const pagesDir = path.join(root, 'src/pages');
  const pages = readdirSync(pagesDir).filter((f) => f.endsWith('.tsx'));
  const unescape = (s: string) => s.replace(/\\'/g, "'");

  for (const file of pages) {
    const source = readFileSync(path.join(pagesDir, file), 'utf8');
    const seo = source.match(/useSEO\(\{([\s\S]*?)\}\);/);
    if (!seo) continue;
    const pathMatch = seo[1].match(/path:\s*'([^']+)'/);
    const titleMatch = seo[1].match(/title:\s*'((?:[^'\\]|\\.)*)'/);
    const descMatch = seo[1].match(/description:\s*'((?:[^'\\]|\\.)*)'/);
    if (!pathMatch || pathMatch[1] === '/') continue;

    it(`${file} agrees with the route table for ${pathMatch[1]}`, () => {
      const route = ROUTES.find((r) => r.pattern === pathMatch[1]);
      expect(route, `route ${pathMatch[1]}`).toBeDefined();
      if (titleMatch) expect(route!.title).toBe(unescape(titleMatch[1]));
      if (descMatch) expect(route!.description).toBe(unescape(descMatch[1]));
    });
  }

  it('gives every route except the home page a title and a description', () => {
    for (const route of ROUTES.filter((r) => r.pattern !== '/')) {
      expect(route.title, route.pattern).not.toBe('');
      expect(route.description.length, route.pattern).toBeGreaterThan(30);
    }
  });

  it('gives each static indexable route a distinct description', () => {
    const seen = new Set<string>();
    for (const route of ROUTES.filter((r) => r.sitemap && r.pattern !== '/')) {
      expect(seen.has(route.description), route.pattern).toBe(false);
      seen.add(route.description);
    }
  });
});

describe('studio ids', () => {
  it('lists exactly the catalog projects and guides the app ships', () => {
    expect([...CATALOG_IDS]).toEqual(catalog.projects.map((p) => p.id));
    expect([...GUIDE_IDS]).toEqual(GUIDES.map((g) => g.id));
  });

  it('matches what the generator writes (run npm run studio-ids)', () => {
    const expected = renderStudioIds(readCatalogIds(read('src/studio/data/catalog.json')), readGuideIds(read('src/studio/guides/data.ts')));
    expect(read('worker/studioIds.ts')).toBe(expected);
  });

  it.each(catalog.projects.map((p) => p.id))('serves /contracts/%s', (id) => {
    expect(matchRoute(`/contracts/${id}`)?.pattern).toBe('/contracts/:projectId');
  });

  it.each(GUIDES.map((g) => g.id))('serves /guides/%s', (id) => {
    expect(matchRoute(`/guides/${id}`)?.pattern).toBe('/guides/:guideId');
  });

  it('answers 404 for contracts and guides that do not exist', () => {
    expect(matchRoute('/contracts/no-such-repo')).toBeNull();
    expect(matchRoute('/guides/no-such-guide')).toBeNull();
  });

  it('serves any saved workspace id but keeps it out of search', () => {
    const route = matchRoute('/workspace/my-vault-x1y2z');
    expect(route?.pattern).toBe('/workspace/:projectId');
    expect(route?.indexable).toBe(false);
  });

  it('puts every contract and guide in the sitemap', () => {
    const sitemap = renderSitemap();
    for (const id of CATALOG_IDS) expect(sitemap).toContain(`<loc>${SITE_URL}/contracts/${id}</loc>`);
    for (const id of GUIDE_IDS) expect(sitemap).toContain(`<loc>${SITE_URL}/guides/${id}</loc>`);
  });

  it('refuses to expand a route without values for its parameter', () => {
    expect(() => expandRoute({ pattern: '/x/:id', title: 'X', description: 'x', sitemapEach: true })).toThrow(/paramValues/);
  });

  it('reads the id of each top-level guide and not the ids nested in it', () => {
    expect(readGuideIds("export const GUIDES: Guide[] = [{ id: 'a', steps: [{ id: 'nested' }] }, { id: 'b' }];")).toEqual(['a', 'b']);
  });
});

describe('tutorial ids', () => {
  it('lists exactly the ids of the tutorials the app ships', () => {
    expect([...TUTORIAL_IDS]).toEqual(tutorials.map((t) => t.id));
  });

  it('matches what the generator writes for src/data/tutorials.ts', () => {
    const ids = readTutorialIds(read('src/data/tutorials.ts'));
    expect(read('worker/tutorialIds.ts')).toBe(renderTutorialIds(ids));
  });

  it.each(tutorials.map((t) => t.id))('serves /tutorial/%s', (id) => {
    expect(matchRoute(`/tutorial/${id}`)?.pattern).toBe('/tutorial/:tutorialId');
    expect(matchRoute(`/tutorial/${id}/`)?.pattern).toBe('/tutorial/:tutorialId');
  });

  it.each(['no-such-tutorial', 'step-1', 'intro-web3x', 'INTRO-WEB3', 'solidity-intro%20'])(
    'does not match /tutorial/%s',
    (id) => {
      expect(matchRoute(`/tutorial/${id}`)).toBeNull();
    },
  );

  it('reads the id of each top-level tutorial and not the ids of its steps', () => {
    const text = "export const tutorials: Tutorial[] = [{ id: 'a', steps: [{ id: 'step-1' }] }, { id: 'b', steps: [] }];";
    expect(readTutorialIds(text)).toEqual(['a', 'b']);
  });

  it('refuses a tutorial entry without a literal id', () => {
    expect(() => readTutorialIds('export const tutorials = [{ title: "x" }];')).toThrow(/no string literal id/);
    expect(() => readTutorialIds('export const other = [];')).toThrow(/no longer declares/);
  });
});
