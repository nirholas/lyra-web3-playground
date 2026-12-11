/**
 * Fetches every source a repository file needs, at the commit the catalog
 * pins, straight from raw.githubusercontent.com (which serves CORS), and
 * hands solc a complete standard-JSON source set plus the remappings that
 * name the units the same way.
 */

import {
  buildResolution,
  findImports,
  formatRemapping,
  locateUnit,
  resolveUnitName,
  type DependencyInfo,
  type ProjectSourceInfo,
} from './importResolver';

const contentCache = new Map<string, Promise<string>>();

/** Fetch a pinned file once per session. Commit-pinned URLs never change. */
export function fetchPinned(url: string): Promise<string> {
  let request = contentCache.get(url);
  if (!request) {
    request = fetch(url).then(async (response) => {
      if (!response.ok) {
        throw new Error(response.status === 404 ? 'not found at the pinned commit' : `GitHub returned ${response.status}`);
      }
      return response.text();
    });
    contentCache.set(url, request);
    request.catch(() => contentCache.delete(url));
  }
  return request;
}

export interface LoadedSources {
  sources: Record<string, { content: string }>;
  remappings: string[];
  failures: { unit: string; importer: string; message: string }[];
}

/**
 * Walk the import graph from `entries`. `overrides` holds files the user has
 * edited in the workspace; they win over the pinned copies.
 */
export async function loadProjectSources(
  project: ProjectSourceInfo,
  dependencies: Record<string, DependencyInfo>,
  entries: string[],
  overrides: Record<string, string> = {},
  onProgress?: (loaded: number, queued: number) => void
): Promise<LoadedSources> {
  const { mounts, remappings } = buildResolution(project, dependencies);
  const projectFiles = new Set(project.files.map((f) => f.path));
  const sources: Record<string, { content: string }> = {};
  const failures: LoadedSources['failures'] = [];
  const seen = new Set<string>();
  let queued = 0;
  let loaded = 0;

  const load = async (unit: string, importer: string): Promise<void> => {
    if (seen.has(unit)) return;
    seen.add(unit);
    queued += 1;
    let content = overrides[unit];
    if (content === undefined) {
      const url = locateUnit(unit, project, mounts, projectFiles);
      if (!url) {
        failures.push({ unit, importer, message: 'no mount, remapping or package provides it' });
        return;
      }
      try {
        content = await fetchPinned(url);
      } catch (error) {
        failures.push({ unit, importer, message: error instanceof Error ? error.message : String(error) });
        return;
      }
    }
    sources[unit] = { content };
    loaded += 1;
    onProgress?.(loaded, queued);
    await Promise.all(findImports(content).map((path) => load(resolveUnitName(unit, path, remappings), unit)));
  };

  await Promise.all(entries.map((entry) => load(entry, entry)));
  return { sources, remappings: remappings.map(formatRemapping), failures };
}
