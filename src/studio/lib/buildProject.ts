/**
 * One build of a workspace file: gather its import graph (pinned repository
 * sources, the user's edits, pinned libraries), pick the compiler its
 * pragmas accept, and compile with the project's foundry.toml settings.
 */

import { SolidityCompiler, pickVersionForSources, type CompileOutput } from '../../services/solidityCompiler';
import { loadProjectSources, type LoadedSources } from './repoSources';
import type { DependencyInfo, ProjectSourceInfo } from './importResolver';

export interface BuildSettings {
  solc?: string | null;
  evmVersion?: string | null;
  viaIR?: boolean | null;
  optimizer?: boolean | null;
  runs?: number | null;
}

export interface BuildRequest {
  project: ProjectSourceInfo;
  dependencies: Record<string, DependencyInfo>;
  settings: BuildSettings;
  /** Units to compile; their contracts are returned. */
  entries: string[];
  /** Files the user edited or created, by unit name. */
  overrides?: Record<string, string>;
  /** Overrides from the Settings page. */
  compilerOverride?: string | null;
  runsOverride?: number | null;
  onProgress?: (message: string) => void;
}

export interface BuildResult {
  output: CompileOutput;
  version: string;
  evmVersion?: string;
  viaIR: boolean;
  missing: LoadedSources['failures'];
  sourceCount: number;
}

let shared: SolidityCompiler | null = null;

/** The page-wide compiler, so a loaded solc version is reused between builds. */
export function sharedCompiler(): SolidityCompiler {
  shared ??= new SolidityCompiler();
  return shared;
}

function versionAtLeast(version: string, minimum: [number, number, number]): boolean {
  const parts = version.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((parts[i] ?? 0) !== minimum[i]) return (parts[i] ?? 0) > minimum[i];
  }
  return true;
}

export class BuildError extends Error {}

export async function buildProject(request: BuildRequest, compiler = sharedCompiler()): Promise<BuildResult> {
  const { project, dependencies, settings, entries, overrides = {}, onProgress } = request;
  onProgress?.('Resolving imports');
  const loaded = await loadProjectSources(project, dependencies, entries, overrides, (done, queued) =>
    onProgress?.(`Fetching sources ${done}/${queued}`)
  );
  const missingEntry = entries.find((e) => !loaded.sources[e]);
  if (missingEntry) {
    throw new BuildError(`${missingEntry} could not be loaded: ${loaded.failures.find((f) => f.unit === missingEntry)?.message ?? 'unknown error'}`);
  }

  onProgress?.('Choosing compiler');
  const releases = (await compiler.getVersions()).map((v) => v.version);
  const texts = Object.fromEntries(Object.entries(loaded.sources).map(([k, v]) => [k, v.content]));
  const preferred = request.compilerOverride || settings.solc || null;
  const version = pickVersionForSources(texts, releases, preferred);
  if (!version) {
    throw new BuildError('No single solc release satisfies every pragma in this import graph. Align the pragma lines and build again.');
  }

  // The in-browser EVM runs Cancun. Projects that do not pin an EVM version
  // target it whenever the compiler knows it (0.8.24 and later).
  const evmVersion = settings.evmVersion || (versionAtLeast(version, [0, 8, 24]) ? 'cancun' : undefined);
  const viaIR = Boolean(settings.viaIR);
  onProgress?.(`Compiling with solc ${version}${viaIR ? ' via IR' : ''}`);
  const output = await compiler.compileSources({
    sources: loaded.sources,
    version,
    optimize: settings.optimizer !== false,
    runs: request.runsOverride ?? settings.runs ?? 200,
    viaIR,
    evmVersion,
    remappings: loaded.remappings,
    targets: entries,
  });
  return { output, version, evmVersion, viaIR, missing: loaded.failures, sourceCount: Object.keys(loaded.sources).length };
}
