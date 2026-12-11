/**
 * A v4 hook needs a PoolManager to talk to. Hook repositories carry v4-core as
 * a submodule, so the PoolManager is compiled from that pinned copy with
 * v4-core's own foundry.toml settings and deployed to the in-browser chain
 * before the hook.
 */

import type { CompiledContract } from '../../services/solidityCompiler';
import { buildProject, type BuildSettings } from './buildProject';
import { buildResolution, type DependencyInfo, type ProjectSourceInfo } from './importResolver';

/** v4-core's foundry.toml: solc 0.8.26, via IR, 44,444,444 optimizer runs, Cancun. */
export const V4_CORE_SETTINGS: BuildSettings = { solc: '0.8.26', viaIR: true, optimizer: true, runs: 44_444_444, evmVersion: 'cancun' };

export interface V4CoreLocation {
  unit: string;
  repo: string;
  sha: string;
}

/** Where the project's v4-core lives, directly or inside v4-periphery. */
export function findV4Core(project: ProjectSourceInfo, dependencies: Record<string, DependencyInfo>): V4CoreLocation | null {
  const { mounts } = buildResolution(project, dependencies);
  const candidates = mounts.filter((m) => /(^|\/)v4-core$/.test(m.prefix)).sort((a, b) => a.prefix.length - b.prefix.length);
  const mount = candidates[0];
  if (!mount) return null;
  return { unit: `${mount.prefix}/src/PoolManager.sol`, repo: mount.repo, sha: mount.sha };
}

const CACHE_PREFIX = 'studio-poolmanager:';
const memory = new Map<string, CompiledContract>();

function readCache(sha: string): CompiledContract | null {
  const hit = memory.get(sha);
  if (hit) return hit;
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + sha);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CompiledContract;
    if (!parsed.bytecode || !Array.isArray(parsed.abi)) return null;
    memory.set(sha, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(sha: string, contract: CompiledContract) {
  memory.set(sha, contract);
  try {
    localStorage.setItem(CACHE_PREFIX + sha, JSON.stringify({ name: contract.name, abi: contract.abi, bytecode: contract.bytecode, deployedBytecode: contract.deployedBytecode, source: contract.source }));
  } catch {
    // Storage full or blocked: the in-memory copy still serves this visit.
  }
}

/** The compiled PoolManager for this v4-core commit, from cache or a fresh build. */
export async function compilePoolManager(
  project: ProjectSourceInfo,
  dependencies: Record<string, DependencyInfo>,
  location: V4CoreLocation,
  onProgress?: (message: string) => void
): Promise<CompiledContract> {
  const cached = readCache(location.sha);
  if (cached) return cached;
  const result = await buildProject({ project, dependencies, settings: V4_CORE_SETTINGS, entries: [location.unit], onProgress });
  const contract = result.output.contracts.find((c) => c.name === 'PoolManager');
  if (!result.output.success || !contract) {
    const first = result.output.errors[0];
    throw new Error(`PoolManager did not compile: ${first?.message ?? 'no PoolManager contract in the output'}`);
  }
  writeCache(location.sha, contract);
  return contract;
}
