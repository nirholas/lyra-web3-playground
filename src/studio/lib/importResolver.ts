/**
 * Resolves Solidity imports for a GitHub repository the way Foundry and solc
 * do, so a whole repository compiles in the browser exactly as it does with
 * `forge build`: relative paths first, then remappings (context-aware,
 * longest context then longest prefix, as solc picks them), then the mount
 * table that maps `lib/<name>` submodules to the pinned commit they point at.
 */

import { packageImportUrl, resolveImportPath } from '../../services/solidityCompiler';

export interface Remapping {
  context: string;
  prefix: string;
  target: string;
}

/** A pinned dependency, as the catalog describes it. */
export interface DependencyInfo {
  repo: string;
  sha: string;
  remappings: string[];
  mounts: Record<string, string>;
}

/** The parts of a catalog project the resolver needs. */
export interface ProjectSourceInfo {
  repo: string;
  sha: string;
  root: string;
  remappings: string[];
  mounts: Record<string, string>;
  files: { path: string }[];
}

/** Where a mounted path prefix is fetched from. */
export interface Mount {
  prefix: string;
  repo: string;
  sha: string;
  /** Path inside the repo that the prefix maps to ('' for the repo root). */
  base: string;
}

const RAW_BASE = 'https://raw.githubusercontent.com';
const NPM_BASE = 'https://cdn.jsdelivr.net/npm';

/** Parse `context:prefix=target`, the solc remapping syntax. */
export function parseRemapping(text: string): Remapping | null {
  const eq = text.indexOf('=');
  if (eq <= 0) return null;
  const left = text.slice(0, eq).trim();
  const target = text.slice(eq + 1).trim();
  const colon = left.indexOf(':');
  const context = colon >= 0 ? left.slice(0, colon) : '';
  const prefix = colon >= 0 ? left.slice(colon + 1) : left;
  if (!prefix) return null;
  return { context, prefix, target };
}

export function formatRemapping(r: Remapping): string {
  return `${r.context ? `${r.context}:` : ''}${r.prefix}=${r.target}`;
}

/**
 * Apply remappings to an import path written in `importer`. solc chooses the
 * remapping with the longest matching context, then the longest prefix.
 */
export function applyRemappings(importer: string, path: string, remappings: Remapping[]): string {
  let best: Remapping | null = null;
  for (const r of remappings) {
    if (r.context && !importer.startsWith(r.context)) continue;
    if (!path.startsWith(r.prefix)) continue;
    if (
      !best ||
      r.context.length > best.context.length ||
      (r.context.length === best.context.length && r.prefix.length > best.prefix.length)
    ) {
      best = r;
    }
  }
  return best ? best.target + path.slice(best.prefix.length) : path;
}

/** The source unit name solc gives an import written in `importer`. */
export function resolveUnitName(importer: string, importPath: string, remappings: Remapping[]): string {
  const relative = resolveImportPath(importer, importPath);
  return applyRemappings(importer, relative, remappings);
}

function joinPath(...parts: string[]): string {
  return parts.filter(Boolean).join('/').replace(/\/+/g, '/');
}

/**
 * Flatten the project's mounts and every nested dependency's mounts into one
 * list of path prefixes, and add the dependencies' own remappings as
 * context-specific remappings where the project does not already remap that
 * prefix (Foundry's project remappings apply everywhere and win).
 */
export function buildResolution(
  project: ProjectSourceInfo,
  dependencies: Record<string, DependencyInfo>,
  maxDepth = 4
): { mounts: Mount[]; remappings: Remapping[] } {
  const remappings = project.remappings.map(parseRemapping).filter((r): r is Remapping => r !== null);
  const globalPrefixes = new Set(remappings.filter((r) => !r.context).map((r) => r.prefix));
  const mounts: Mount[] = [];

  const visit = (owner: { repo: string; sha: string; root: string }, at: string, table: Record<string, string>, depth: number) => {
    for (const [libPath, ref] of Object.entries(table)) {
      const prefix = joinPath(at, libPath);
      if (ref.startsWith('self:')) {
        mounts.push({ prefix, repo: owner.repo, sha: owner.sha, base: ref.slice(5) });
        continue;
      }
      const dep = dependencies[ref];
      if (!dep) continue;
      mounts.push({ prefix, repo: dep.repo, sha: dep.sha, base: '' });
      for (const text of dep.remappings) {
        const r = parseRemapping(text);
        if (!r || r.context || globalPrefixes.has(r.prefix)) continue;
        remappings.push({ context: `${prefix}/`, prefix: r.prefix, target: `${prefix}/${r.target}`.replace(/\/+/g, '/') });
      }
      if (depth < maxDepth) visit({ repo: dep.repo, sha: dep.sha, root: '' }, prefix, dep.mounts, depth + 1);
    }
  };
  visit({ repo: project.repo, sha: project.sha, root: project.root }, '', project.mounts, 1);
  mounts.sort((a, b) => b.prefix.length - a.prefix.length);
  return { mounts, remappings };
}

/** The raw URL a unit name is fetched from, or null when nothing provides it. */
export function locateUnit(unit: string, project: ProjectSourceInfo, mounts: Mount[], projectFiles: Set<string>): string | null {
  for (const m of mounts) {
    if (unit.startsWith(`${m.prefix}/`)) {
      return `${RAW_BASE}/${m.repo}/${m.sha}/${joinPath(m.base, unit.slice(m.prefix.length + 1))}`;
    }
  }
  if (projectFiles.has(unit)) return `${RAW_BASE}/${project.repo}/${project.sha}/${joinPath(project.root, unit)}`;
  const soldeer = soldeerUrl(unit);
  if (soldeer) return soldeer;
  const pkg = packageImportUrl(unit.replace(/^node_modules\//, ''));
  if (pkg) return pkg;
  if (unit.startsWith('.') || unit.includes('://') || !project.repo) return null;
  // Not in the catalog's file list (for example a non-Solidity-tree file such
  // as a vendored interface); the repository itself is the last place to look.
  return `${RAW_BASE}/${project.repo}/${project.sha}/${joinPath(project.root, unit)}`;
}

/**
 * Soldeer installs packages as dependencies/<name>-<version>/ and never
 * commits them, so the published copy at that version stands in. The
 * OpenZeppelin soldeer archives have the npm layout; forge-std is its tag.
 */
export function soldeerUrl(unit: string): string | null {
  const m = unit.match(/^dependencies\/(.+?)-(\d+\.\d+\.\d+(?:-[\w.]+)?)\/(.+)$/);
  if (!m) return null;
  const [, name, version, rest] = m;
  if (name === '@openzeppelin-contracts') return `${NPM_BASE}/@openzeppelin/contracts@${version}/${rest}`;
  if (name === '@openzeppelin-contracts-upgradeable') return `${NPM_BASE}/@openzeppelin/contracts-upgradeable@${version}/${rest}`;
  if (name === 'forge-std') return `${RAW_BASE}/foundry-rs/forge-std/v${version}/${rest}`;
  return null;
}

/** Import paths written in a Solidity source, comments ignored. */
export function findImports(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const out: string[] = [];
  const re = /\bimport\s+(?:[^;'"]*?\bfrom\s+)?["']([^"']+)["']\s*(?:as\s+\w+\s*)?;/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) out.push(m[1]);
  return out;
}
