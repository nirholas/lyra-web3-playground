import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyPageMeta, resolvePage, type PageMeta } from '../worker/pageMeta';
import { SITE_URL } from '../worker/routes';

const shell = readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');

const tag = (html: string, pattern: RegExp) => html.match(pattern)?.[1];
const title = (html: string) => tag(html, /<title>([\s\S]*?)<\/title>/);
const canonical = (html: string) => tag(html, /<link rel="canonical" href="([^"]*)"/);
const meta = (html: string, attr: string, key: string) =>
  tag(html, new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`));

describe('resolvePage', () => {
  it('answers 200 with the route copy and a self canonical for a real route', () => {
    const page = resolvePage('/faq');
    expect(page.status).toBe(200);
    expect(page.title).toBe('FAQ - Frequently Asked Questions | Smart Contract Playground');
    expect(page.canonical).toBe(`${SITE_URL}/faq`);
    expect(page.noindex).toBe(false);
  });

  it('answers 404 with no canonical and noindex for an unknown path', () => {
    const page = resolvePage('/nonexistent-xyz');
    expect(page.status).toBe(404);
    expect(page.canonical).toBeNull();
    expect(page.noindex).toBe(true);
  });

  it('marks per-user pages noindex', () => {
    expect(resolvePage('/shared/abc').noindex).toBe(true);
    expect(resolvePage('/sandbox/abc').noindex).toBe(true);
  });

  it('uses the request path as the canonical of a parameterized route', () => {
    expect(resolvePage('/tutorial/intro-web3/').canonical).toBe(`${SITE_URL}/tutorial/intro-web3`);
  });
});

describe('applyPageMeta on the real index.html', () => {
  it('rewrites title, description, canonical and social tags for a route', () => {
    const out = applyPageMeta(shell, resolvePage('/tutorials'));
    const page = resolvePage('/tutorials');
    expect(title(out)).toBe(page.title);
    expect(meta(out, 'name', 'description')).toBe(page.description);
    expect(canonical(out)).toBe(`${SITE_URL}/tutorials`);
    expect(meta(out, 'property', 'og:url')).toBe(`${SITE_URL}/tutorials`);
    expect(meta(out, 'property', 'og:title')).toBe(page.title);
    expect(meta(out, 'property', 'og:description')).toBe(page.description);
    expect(meta(out, 'name', 'twitter:title')).toBe(page.title);
    expect(meta(out, 'name', 'twitter:description')).toBe(page.description);
    expect(meta(out, 'name', 'twitter:url')).toBe(`${SITE_URL}/tutorials`);
  });

  it('leaves the home page head exactly as written in index.html', () => {
    expect(applyPageMeta(shell, resolvePage('/'))).toBe(shell);
  });

  it('keeps everything outside the rewritten tags', () => {
    const out = applyPageMeta(shell, resolvePage('/about'));
    expect(out).toContain('<div id="root">');
    expect(out).toContain('application/ld+json');
    expect(meta(out, 'property', 'og:image')).toBe(`${SITE_URL}/og-image.png`);
  });

  it('drops the canonical and social urls and adds noindex for a 404 page', () => {
    const out = applyPageMeta(shell, resolvePage('/nope'));
    expect(canonical(out)).toBeUndefined();
    expect(meta(out, 'property', 'og:url')).toBeUndefined();
    expect(title(out)).toBe('Page not found | Smart Contract Playground');
    expect(out).toContain('<meta name="robots" content="noindex" />');
  });

  it('adds noindex to a shared project page but keeps its canonical', () => {
    const out = applyPageMeta(shell, resolvePage('/shared/abc'));
    expect(out).toContain('<meta name="robots" content="noindex" />');
    expect(canonical(out)).toBe(`${SITE_URL}/shared/abc`);
  });

  it('does not add a second robots tag', () => {
    const once = applyPageMeta(shell, resolvePage('/shared/abc'));
    expect(applyPageMeta(once, resolvePage('/shared/abc')).match(/name="robots"/g)).toHaveLength(1);
  });

  it('escapes quotes, ampersands and angle brackets in copy', () => {
    const page: PageMeta = {
      status: 200,
      title: 'A "quoted" <title> & more',
      description: 'He said "hi" & <left>',
      canonical: `${SITE_URL}/x`,
      noindex: false,
    };
    const out = applyPageMeta(shell, page);
    expect(title(out)).toBe('A "quoted" &lt;title&gt; &amp; more');
    expect(meta(out, 'name', 'description')).toBe('He said &quot;hi&quot; &amp; &lt;left&gt;');
  });

  it('does not treat $ sequences in copy as replacement patterns', () => {
    const page: PageMeta = { status: 200, title: 'Costs $& $1 $$', description: 'Pay $` now', canonical: `${SITE_URL}/x`, noindex: false };
    const out = applyPageMeta(shell, page);
    expect(title(out)).toBe('Costs $&amp; $1 $$');
    expect(meta(out, 'name', 'description')).toBe('Pay $` now');
  });

  it('leaves a shell that lacks a tag alone instead of inventing it', () => {
    const bare = '<html><head><title>x</title></head><body></body></html>';
    const out = applyPageMeta(bare, resolvePage('/faq'));
    expect(out).not.toContain('canonical');
    expect(title(out)).toBe(resolvePage('/faq').title);
  });
});
