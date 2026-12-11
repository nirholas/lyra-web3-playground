import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { contractTemplates } from '../src/utils/contractTemplates';
import { sandboxTemplates } from '../src/utils/sandboxTemplates';
import { tutorials } from '../src/data/tutorials';
import { languages } from '../src/stores/i18nStore';

const root = path.resolve(__dirname, '..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

/** Every file under `dir` (relative to the repo root) whose name ends in one of `exts`. */
function walk(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const name of readdirSync(path.join(root, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(path.join(root, rel)).isDirectory()) out.push(...walk(rel, exts));
    else if (exts.some((e) => name.endsWith(e))) out.push(rel);
  }
  return out;
}

const templateCount = contractTemplates.length;
const solidityCount = contractTemplates.filter((t) => t.blockchain === 'ethereum').length;
const solanaCount = contractTemplates.filter((t) => t.blockchain === 'solana').length;
const tutorialCount = tutorials.length;
const beginnerCount = tutorials.filter((t) => t.difficulty === 'beginner').length;
const intermediateCount = tutorials.filter((t) => t.difficulty === 'intermediate').length;
const languageCount = languages.length;
const exampleCount = (read('src/pages/ExamplesPage.tsx').match(/^ {4}id: '/gm) ?? []).length;

/** Files that state a count to a reader: the page head, docs, AI files, and all page and component copy. */
const factFiles = [
  'index.html',
  'README.md',
  'AGENTS.md',
  'public/llms.txt',
  'public/llms-full.txt',
  'public/ai.txt',
  'public/.well-known/ai-plugin.json',
  'src/stores/i18nStore.ts',
  'worker/routes.ts',
  ...walk('docs', ['.md']),
  ...walk('src/pages', ['.tsx']),
  ...walk('src/components', ['.tsx']),
];

const claims = (text: string, re: RegExp) => [...text.matchAll(re)].map((m) => Number(m[1]));

describe('published counts match the source', () => {
  it('splits the templates into Solidity and Solana', () => {
    expect(solidityCount + solanaCount).toBe(templateCount);
  });

  it('splits the tutorials by difficulty', () => {
    expect(beginnerCount + intermediateCount).toBe(tutorialCount);
  });

  it('finds every file it is meant to check', () => {
    expect(factFiles.length).toBeGreaterThan(40);
    expect(exampleCount).toBeGreaterThan(0);
  });

  it.each(factFiles)('%s states only counts the catalog backs', (file) => {
    const text = read(file);

    for (const n of claims(text, /(?<!\w)(\d+)\+?\s+(?:contract\s+|smart contract\s+)?templates?\b/gi)) {
      expect([templateCount, solidityCount, solanaCount, sandboxTemplates.length + templateCount]).toContain(n);
    }
    for (const n of claims(text, /(?<!\w)(\d+)\+?\s+(?:interactive\s+|step-by-step\s+)?tutorials?\b/gi)) {
      expect([tutorialCount, beginnerCount, intermediateCount]).toContain(n);
    }
    for (const n of claims(text, /(?<!\w)(\d+)\+?\s+(?:interface\s+|supported\s+)?languages\b/gi)) {
      expect(n).toBe(languageCount);
    }
    for (const n of claims(text, /(?<!\w)(\d+)\+?\s+(?:[A-Za-z0-9-]+\s+){0,2}examples\b/gi)) {
      expect(n).toBe(exampleCount);
    }
  });

  it('lists as many interface languages in the page head as the i18n store has', () => {
    const html = read('index.html');
    for (const lang of languages) expect(html).toContain(lang.name);
  });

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

describe('innovation copy stays honest about what the code does', () => {
  const copyFiles = [
    'README.md',
    'index.html',
    'public/llms.txt',
    'public/llms-full.txt',
    'public/ai.txt',
    'worker/routes.ts',
    'docs/INNOVATION_LAB.md',
    'docs/IDE_GUIDE.md',
    'src/studio/pages/StudioHome.tsx',
    'src/pages/InnovationShowcase.tsx',
    'src/stores/i18nStore.ts',
    ...walk('src/pages/innovation', ['.tsx']),
    ...walk('src/components/Innovation', ['.tsx']),
  ];

  const banned: [string, RegExp][] = [
    ['the old Neural Gas Oracle name', /Neural Gas/i],
    ['an accuracy percentage', /\b9[0-9]%\s+accura/i],
    ['a contract-corpus size', /\b\d+k\+\s+contracts/i],
    ['a bounty or savings figure', /\$2\.5M|70%\s+(?:gas\s+)?savings/i],
    ['named ML models', /\bLSTM\b|Transformer Models/i],
    ['a named LLM the code never calls', /GPT-4/i],
    ['marketing superlatives', /revolutionary|world-class|production-grade|thousands of developers/i],
    ['claims of real exploits or earnings', /real exploits|earn bounties/i],
  ];

  it.each(copyFiles)('%s makes none of the removed claims', (file) => {
    const text = read(file);
    for (const [label, re] of banned) {
      expect(text, `${file} contains ${label}`).not.toMatch(re);
    }
  });
});
