#!/usr/bin/env node
/**
 * Builds src/studio/data/catalog.json: every public, non-fork nirholas
 * repository that contains Solidity, pinned to the commit it was read at.
 *
 * For each repository it records the Foundry (or Hardhat) project root, the
 * contract, test and script files, the compiler settings from foundry.toml,
 * the import remappings, and every library mounted under lib/ (git submodules
 * are followed recursively to the commit each parent pins). The browser uses
 * this to fetch the real sources from raw.githubusercontent.com and compile
 * them with solc, so nothing here is copied or summarised by hand.
 *
 * Usage:
 *   GITHUB_TOKEN=$(gh auth token) node scripts/build-contract-catalog.mjs
 *   node scripts/build-contract-catalog.mjs --only circuit-breaker,marian
 */

import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OWNER = 'nirholas';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src/studio/data/catalog.json');
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const MAX_DEPTH = 4;

const args = process.argv.slice(2);
const onlyIdx = args.indexOf('--only');
const ONLY = onlyIdx >= 0 ? new Set(args[onlyIdx + 1].split(',')) : null;

async function gh(path) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'smart-contract-playground-catalog' };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`https://api.github.com/${path}`, { headers });
    if (res.ok) return res.json();
    if (res.status === 404 || res.status === 409) return null;
    if (res.status === 403 || res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      continue;
    }
    throw new Error(`GitHub ${res.status} for ${path}: ${await res.text()}`);
  }
  throw new Error(`GitHub kept failing for ${path}`);
}

async function raw(repo, sha, path) {
  const res = await fetch(`https://raw.githubusercontent.com/${repo}/${sha}/${path}`);
  return res.ok ? res.text() : null;
}

async function listRepos() {
  const repos = [];
  for (let page = 1; ; page++) {
    const batch = await gh(`users/${OWNER}/repos?type=owner&per_page=100&page=${page}`);
    if (!batch || batch.length === 0) break;
    repos.push(...batch);
  }
  return repos.filter((r) => !r.fork && !r.archived && !r.private);
}

/** Parses "[submodule ...] path = x url = y" blocks into a path -> url map. */
export function parseGitmodules(text) {
  const out = {};
  if (!text) return out;
  let path = null;
  let url = null;
  const flush = () => {
    if (path && url) out[path] = url;
    path = null;
    url = null;
  };
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*\[submodule/.test(line)) flush();
    const p = line.match(/^\s*path\s*=\s*(.+?)\s*$/);
    if (p) path = p[1];
    const u = line.match(/^\s*url\s*=\s*(.+?)\s*$/);
    if (u) url = u[1];
  }
  flush();
  return out;
}

/** "https://github.com/Uniswap/v4-core(.git)" or "git@github.com:a/b" -> "Uniswap/v4-core". */
export function githubSlug(url) {
  const m = url.match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

/** Reads remappings from remappings.txt lines or a foundry.toml remappings array. */
export function parseRemappings(remappingsTxt, foundryToml) {
  const lines = [];
  if (remappingsTxt) lines.push(...remappingsTxt.split(/\r?\n/));
  if (foundryToml) {
    const m = foundryToml.match(/^\s*remappings\s*=\s*\[([\s\S]*?)\]/m);
    if (m) lines.push(...[...m[1].matchAll(/["']([^"']+)["']/g)].map((x) => x[1]));
  }
  const seen = new Set();
  const out = [];
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.startsWith('#') || !t.includes('=')) continue;
    if (seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

/** Pulls the compiler settings Foundry would use from [profile.default]. */
export function parseFoundrySettings(toml) {
  if (!toml) return {};
  const section = toml.split(/^\s*\[(?!profile\.default\])/m)[0];
  const profile = toml.match(/\[profile\.default\]([\s\S]*?)(?=^\s*\[|$(?![\s\S]))/m)?.[1] ?? section;
  const str = (key) => profile.match(new RegExp(`^\\s*${key}\\s*=\\s*['"]([^'"]+)['"]`, 'm'))?.[1];
  const bool = (key) => {
    const v = profile.match(new RegExp(`^\\s*${key}\\s*=\\s*(true|false)`, 'm'))?.[1];
    return v === undefined ? undefined : v === 'true';
  };
  const num = (key) => {
    const v = profile.match(new RegExp(`^\\s*${key}\\s*=\\s*([0-9_]+)`, 'm'))?.[1];
    return v === undefined ? undefined : Number(v.replace(/_/g, ''));
  };
  const settings = {};
  const solc = str('solc') ?? str('solc_version');
  if (solc) settings.solc = solc.replace(/^v/, '');
  const evm = str('evm_version');
  if (evm) settings.evmVersion = evm;
  const viaIR = bool('via_ir');
  if (viaIR !== undefined) settings.viaIR = viaIR;
  const optimizer = bool('optimizer');
  if (optimizer !== undefined) settings.optimizer = optimizer;
  const runs = num('optimizer_runs');
  if (runs !== undefined) settings.runs = runs;
  const src = str('src');
  if (src) settings.src = src;
  return settings;
}

function kindOf(path, root) {
  const rel = root ? path.slice(root.length + 1) : path;
  if (/\.t\.sol$/.test(rel) || /^tests?\//.test(rel)) return 'test';
  if (/\.s\.sol$/.test(rel) || /^script\//.test(rel)) return 'script';
  return 'src';
}

function pickRoot(tree) {
  const tomls = tree
    .filter((e) => e.type === 'blob' && /(^|\/)foundry\.toml$/.test(e.path))
    .map((e) => e.path.replace(/\/?foundry\.toml$/, ''))
    .filter((dir) => !/(^|\/)(lib|node_modules|vendor)(\/|$)/.test(dir));
  if (tomls.length) return { root: tomls.sort((a, b) => a.length - b.length)[0], tool: 'foundry' };
  const hardhat = tree
    .filter((e) => e.type === 'blob' && /(^|\/)hardhat\.config\.(js|ts|cjs|mjs)$/.test(e.path))
    .map((e) => e.path.replace(/\/?hardhat\.config\.[a-z]+$/, ''))
    .filter((dir) => !/node_modules/.test(dir));
  if (hardhat.length) return { root: hardhat.sort((a, b) => a.length - b.length)[0], tool: 'hardhat' };
  const counts = {};
  for (const e of tree) {
    if (e.type !== 'blob' || !e.path.endsWith('.sol') || /(^|\/)(lib|node_modules)\//.test(e.path)) continue;
    const top = e.path.includes('/') ? e.path.split('/')[0] : '';
    counts[top] = (counts[top] || 0) + 1;
  }
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return best ? { root: best[0] === '' || best[1] === 0 ? '' : best[0], tool: 'solidity' } : null;
}

const depCache = new Map();

/**
 * Describes a library repository at a commit: its own remappings and the
 * submodules it pins, recursively. Keyed "owner/repo@sha".
 */
async function describeDependency(slug, sha, depth, deps) {
  const key = `${slug}@${sha}`;
  if (deps[key] || depCache.has(key)) return key;
  depCache.set(key, true);
  const entry = { repo: slug, sha, remappings: [], mounts: {} };
  deps[key] = entry;
  if (depth >= MAX_DEPTH) return key;
  const [gitmodules, remappingsTxt, foundryToml, tree] = await Promise.all([
    raw(slug, sha, '.gitmodules'),
    raw(slug, sha, 'remappings.txt'),
    raw(slug, sha, 'foundry.toml'),
    gh(`repos/${slug}/git/trees/${sha}?recursive=1`),
  ]);
  entry.remappings = parseRemappings(remappingsTxt, foundryToml);
  const urls = parseGitmodules(gitmodules);
  for (const node of tree?.tree ?? []) {
    if (node.type !== 'commit') continue;
    const url = urls[node.path];
    const sub = url && githubSlug(url);
    if (!sub) continue;
    entry.mounts[node.path] = await describeDependency(sub, node.sha, depth + 1, deps);
  }
  return key;
}

function titleFromName(name) {
  return name
    .split(/[-_.]/)
    .filter(Boolean)
    .map((w) => (/^(v\d|x\d+|il|lmsr|dca|cdp|erc\d+|mcp|sdk)$/i.test(w) ? w.toUpperCase().replace(/^V(\d)/, 'v$1') : w[0].toUpperCase() + w.slice(1)))
    .join(' ');
}

function categoryOf(repo, files) {
  const text = `${repo.description ?? ''} ${(repo.topics ?? []).join(' ')}`.toLowerCase();
  const hasHook = files.some((f) => /hooks?\//i.test(f.path) || /Hook\.sol$/.test(f.path));
  if (repo.name === 'hookforge') return 'hook-collections';
  if (hasHook && /v4 (custom-curve |dynamic-fee )?hook|uniswap-v4|v4-hook|\bhook\b/.test(text)) return 'v4-hooks';
  if (/robinhood chain|tokenized (equit|stock)|stock token/.test(text)) return 'robinhood-chain';
  if (/x402|payment|facilitator|escrow/.test(text)) return 'payments';
  return 'toolkits';
}

function mainFile(repoName, files) {
  const src = files.filter((f) => f.kind === 'src');
  if (src.length === 0) return files[0]?.path ?? null;
  const pascal = repoName.split(/[-_]/).map((w) => w[0].toUpperCase() + w.slice(1)).join('').toLowerCase();
  const byName = src.find((f) => {
    const base = f.path.split('/').pop().replace(/\.sol$/, '').toLowerCase();
    return base === pascal || base === `${pascal}hook`;
  });
  if (byName) return byName.path;
  const loose = src.find((f) => f.path.split('/').pop().toLowerCase().replace(/\.sol$/, '').startsWith(pascal.slice(0, 6)));
  if (loose && !/interfaces?\//.test(loose.path)) return loose.path;
  const candidates = src.filter((f) => !/(interfaces?|libraries|lib|base|demo|mocks?|utils)\//i.test(f.path) && !/^I[A-Z]/.test(f.path.split('/').pop()));
  const pool = candidates.length ? candidates : src;
  return pool.sort((a, b) => b.size - a.size)[0].path;
}

async function describeRepo(repo, deps) {
  const branch = repo.default_branch;
  const commit = await gh(`repos/${OWNER}/${repo.name}/commits/${branch}`);
  if (!commit) return null;
  const sha = commit.sha;
  const treeRes = await gh(`repos/${OWNER}/${repo.name}/git/trees/${sha}?recursive=1`);
  const tree = treeRes?.tree ?? [];
  const picked = pickRoot(tree);
  if (!picked) return null;
  const { root, tool } = picked;
  const prefix = root ? `${root}/` : '';
  const libPrefix = `${prefix}lib/`;
  const slug = `${OWNER}/${repo.name}`;

  const files = tree
    .filter((e) => e.type === 'blob' && e.path.endsWith('.sol') && e.path.startsWith(prefix))
    .filter((e) => !e.path.startsWith(libPrefix) && !/(^|\/)(node_modules|lib|out|cache|broadcast)\//.test(e.path.slice(prefix.length)))
    .map((e) => ({ path: e.path.slice(prefix.length), size: e.size, kind: kindOf(e.path, root) }))
    .sort((a, b) => a.path.localeCompare(b.path));
  if (files.filter((f) => f.kind === 'src').length === 0) return null;

  const [gitmodules, remappingsTxt, foundryToml] = await Promise.all([
    raw(slug, sha, '.gitmodules'),
    raw(slug, sha, `${prefix}remappings.txt`),
    tool === 'foundry' ? raw(slug, sha, `${prefix}foundry.toml`) : Promise.resolve(null),
  ]);
  const urls = parseGitmodules(gitmodules);

  // Libraries under <root>/lib: submodules point at another repo and commit;
  // vendored folders are served from this repo itself.
  const mounts = {};
  for (const e of tree) {
    if (!e.path.startsWith(libPrefix)) continue;
    const name = e.path.slice(libPrefix.length).split('/')[0];
    const mountPath = `lib/${name}`;
    if (mounts[mountPath]) continue;
    if (e.type === 'commit' && e.path === `${libPrefix}${name}`) {
      const sub = urls[e.path] && githubSlug(urls[e.path]);
      if (sub) mounts[mountPath] = await describeDependency(sub, e.sha, 1, deps);
    } else if (e.type === 'blob' || e.type === 'tree') {
      mounts[mountPath] = `self:${prefix}lib/${name}`;
    }
  }

  // Hardhat and plain projects import packages from node_modules: map the
  // ones solc needs to npm through the playground's package resolver.
  const remappings = parseRemappings(remappingsTxt, foundryToml);
  const settings = parseFoundrySettings(foundryToml);
  const srcCount = files.filter((f) => f.kind === 'src').length;
  const main = mainFile(repo.name, files);

  return {
    id: repo.name,
    title: titleFromName(repo.name),
    description: repo.description ?? '',
    repo: slug,
    url: repo.html_url,
    homepage: repo.homepage || null,
    branch,
    sha,
    committedAt: commit.commit?.committer?.date ?? null,
    stars: repo.stargazers_count,
    topics: repo.topics ?? [],
    category: categoryOf(repo, files),
    tool,
    root,
    main,
    settings,
    remappings,
    mounts,
    counts: { src: srcCount, test: files.filter((f) => f.kind === 'test').length, script: files.filter((f) => f.kind === 'script').length },
    files,
  };
}

async function main() {
  const repos = await listRepos();
  const withSolidity = [];
  for (const repo of repos) {
    if (ONLY && !ONLY.has(repo.name)) continue;
    const langs = await gh(`repos/${OWNER}/${repo.name}/languages`);
    if (langs && langs.Solidity) withSolidity.push({ repo, solidityBytes: langs.Solidity, primary: repo.language });
  }

  let previous = { projects: [], dependencies: {} };
  if (ONLY) {
    try {
      previous = JSON.parse(await readFile(OUT, 'utf8'));
    } catch {
      previous = { projects: [], dependencies: {} };
    }
  }
  const deps = { ...previous.dependencies };
  const projects = ONLY ? previous.projects.filter((p) => !ONLY.has(p.id)) : [];

  for (const { repo, solidityBytes, primary } of withSolidity) {
    process.stdout.write(`${repo.name} ... `);
    const project = await describeRepo(repo, deps);
    if (!project) {
      console.log('skipped (no contract sources outside lib/)');
      continue;
    }
    project.language = primary;
    project.solidityBytes = solidityBytes;
    projects.push(project);
    console.log(`${project.counts.src} contracts, ${Object.keys(project.mounts).length} libraries`);
  }

  const order = { 'v4-hooks': 1, 'hook-collections': 0, 'robinhood-chain': 2, payments: 3, toolkits: 4 };
  projects.sort((a, b) => (order[a.category] - order[b.category]) || b.stars - a.stars || a.id.localeCompare(b.id));

  // Keep only dependencies some project can reach.
  const reachable = {};
  const walk = (key) => {
    if (!key || key.startsWith('self:') || reachable[key] || !deps[key]) return;
    reachable[key] = deps[key];
    for (const child of Object.values(deps[key].mounts)) walk(child);
  };
  for (const p of projects) for (const key of Object.values(p.mounts)) walk(key);

  await mkdir(dirname(OUT), { recursive: true });
  const payload = { generatedAt: new Date().toISOString(), owner: OWNER, projects, dependencies: reachable };
  await writeFile(OUT, `${JSON.stringify(payload, null, 1)}\n`);
  console.log(`\nWrote ${projects.length} projects and ${Object.keys(reachable).length} pinned libraries to ${OUT}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
