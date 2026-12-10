import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROUTES, SITE_URL, canonicalUrl, matchRoute, normalizePath, renderSitemap } from '../worker/routes';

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
