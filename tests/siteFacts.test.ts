import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { contractTemplates } from '../src/utils/contractTemplates';
import { tutorials } from '../src/data/tutorials';

const root = path.resolve(__dirname, '..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

const templateCount = contractTemplates.length;
const solidityCount = contractTemplates.filter((t) => t.blockchain === 'ethereum').length;
const solanaCount = contractTemplates.filter((t) => t.blockchain === 'solana').length;
const tutorialCount = tutorials.length;

describe('published counts match the source', () => {
  it('splits the templates into Solidity and Solana', () => {
    expect(solidityCount + solanaCount).toBe(templateCount);
  });

  it.each(['index.html', 'README.md', 'public/llms.txt', 'public/llms-full.txt', 'public/ai.txt', 'public/.well-known/ai-plugin.json'])(
    '%s states the real template and tutorial counts',
    (file) => {
      const text = read(file);
      const claims = [...text.matchAll(/(\d+)\+?\s+(?:contract\s+)?templates?\b/gi)].map((m) => Number(m[1]));
      for (const n of claims) expect([templateCount, solidityCount, solanaCount]).toContain(n);
      const tutorialClaims = [...text.matchAll(/(\d+)\+?\s+(?:interactive\s+)?tutorials?\b/gi)].map((m) => Number(m[1]));
      for (const n of tutorialClaims) expect(n).toBe(tutorialCount);
    },
  );

  it('keeps the root llms files identical to the served copies', () => {
    expect(read('llms.txt')).toBe(read('public/llms.txt'));
    expect(read('llms-full.txt')).toBe(read('public/llms-full.txt'));
  });

  it('does not claim a rating or an open-source license in the page head', () => {
    const html = read('index.html');
    expect(html).not.toMatch(/aggregateRating/i);
    expect(html).not.toMatch(/\bMIT\b/);
  });
});

describe('sitemap', () => {
  it('lists only routes declared in the app', () => {
    const app = read('src/App.tsx');
    const sitemap = read('public/sitemap.xml');
    const paths = [...sitemap.matchAll(/<loc>https:\/\/[^/]+(\/[^<?]*)/g)].map((m) => m[1]);
    expect(paths.length).toBeGreaterThan(0);
    for (const p of paths) {
      if (p === '/') continue;
      expect(app, `route ${p}`).toContain(`path="${p}"`);
    }
  });
});
