/**
 * Typed access to the contract catalog: every public nirholas repository that
 * contains Solidity, pinned to a commit, with its Foundry settings,
 * remappings and submodule mounts. Regenerate with `npm run catalog`
 * (scripts/build-contract-catalog.mjs).
 */

import raw from './data/catalog.json';
import type { DependencyInfo, ProjectSourceInfo } from './lib/importResolver';

export type CatalogCategory = 'hook-collections' | 'v4-hooks' | 'robinhood-chain' | 'payments' | 'toolkits';

export interface CatalogFile {
  path: string;
  size: number;
  kind: 'src' | 'test' | 'script';
}

export interface CatalogProject extends ProjectSourceInfo {
  id: string;
  title: string;
  description: string;
  url: string;
  homepage: string | null;
  branch: string;
  committedAt: string;
  stars: number;
  topics: string[];
  category: CatalogCategory;
  tool: 'foundry' | 'hardhat' | 'solidity';
  main: string;
  settings: { solc: string | null; evmVersion: string | null; viaIR: boolean; optimizer: boolean; runs: number | null; src: string | null };
  counts: { src: number; test: number; script: number };
  files: CatalogFile[];
  language: string;
  solidityBytes: number;
}

interface Catalog {
  generatedAt: string;
  owner: string;
  projects: CatalogProject[];
  dependencies: Record<string, DependencyInfo>;
}

export const catalog = raw as unknown as Catalog;

export const CATEGORY_LABELS: Record<CatalogCategory, string> = {
  'hook-collections': 'Hook collection',
  'v4-hooks': 'Uniswap v4 hooks',
  'robinhood-chain': 'Robinhood Chain',
  payments: 'Payments and agents',
  toolkits: 'Toolkits',
};

export const CATEGORY_ORDER: CatalogCategory[] = ['hook-collections', 'v4-hooks', 'robinhood-chain', 'payments', 'toolkits'];

export function getProject(id: string): CatalogProject | undefined {
  return catalog.projects.find((p) => p.id === id);
}

/** A file's display name without folders. */
export function baseName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

export function isHookProject(p: CatalogProject): boolean {
  return p.category === 'v4-hooks' || p.category === 'hook-collections';
}
