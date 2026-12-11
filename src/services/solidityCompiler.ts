/**
 * ✨ built by nich
 * 🌐 GitHub: github.com/nirholas
 * 💫 Stay curious, keep creating 💡
 */

import { getErrorMessage } from '../utils/errors';
import {
  fetchSolcScript,
  loadSolcFromScript,
  type SolcWorkerRequest,
  type SolcWorkerResponse,
} from './solcRuntime';

/**
 * Browser Solidity Compiler Service
 * 
 * A lightweight wrapper around solc (Solidity Compiler) for browser-based compilation.
 * Uses official Ethereum Foundation solc binaries from CDN.
 * 
 * No external dependencies beyond solc itself - all compilation runs locally in the browser,
 * inside a Web Worker (see solc.worker.ts) so the page stays responsive.
 */

// CDN for official solc binaries
const SOLC_BIN_CDN = 'https://binaries.soliditylang.org/bin';
const SOLC_LIST_URL = `${SOLC_BIN_CDN}/list.json`;

const NPM_CDN = 'https://cdn.jsdelivr.net/npm';

/**
 * Packages that contracts may import by bare name, and the version used when
 * the import does not pin one. The templates target OpenZeppelin 4.9. Import
 * a pinned version to use another one, for example
 * `@openzeppelin/contracts@5.1.0/token/ERC20/ERC20.sol`.
 */
const IMPORT_PACKAGES: Record<string, string> = {
  '@openzeppelin/contracts': '4.9.6',
  '@openzeppelin/contracts-upgradeable': '4.9.6',
};

/** CDN URL for a package import, or null when the path is not a known package. */
export function packageImportUrl(path: string): string | null {
  for (const [pkg, defaultVersion] of Object.entries(IMPORT_PACKAGES)) {
    const pinned = path.match(new RegExp(`^${pkg.replace(/[/-]/g, '\\$&')}@([^/]+)(/.+)$`));
    if (pinned) return `${NPM_CDN}/${pkg}@${pinned[1]}${pinned[2]}`;
    if (path.startsWith(`${pkg}/`)) return `${NPM_CDN}/${pkg}@${defaultVersion}${path.slice(pkg.length)}`;
  }
  return null;
}

/**
 * Resolve an import the way solc names source units: paths starting with `.`
 * are relative to the importing file, anything else is used as written.
 */
export function resolveImportPath(fromUnit: string, importPath: string): string {
  if (!importPath.startsWith('.')) return importPath;
  const parts = fromUnit.split('/').slice(0, -1);
  for (const segment of importPath.split('/')) {
    if (segment === '..') parts.pop();
    else if (segment !== '.' && segment !== '') parts.push(segment);
  }
  return parts.join('/');
}

type VersionTuple = [number, number, number];

function parseVersion(text: string): VersionTuple | null {
  const m = text.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?$/);
  return m ? [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)] : null;
}

function compareVersions(a: VersionTuple, b: VersionTuple): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function satisfiesComparator(version: VersionTuple, comparator: string): boolean {
  const m = comparator.match(/^(\^|~|>=|<=|>|<|=)?(.+)$/);
  const bound = m && parseVersion(m[2]);
  if (!m || !bound) return false;
  const cmp = compareVersions(version, bound);
  switch (m[1]) {
    case '^': {
      const upper: VersionTuple = bound[0] > 0 ? [bound[0] + 1, 0, 0] : [0, bound[1] + 1, 0];
      return cmp >= 0 && compareVersions(version, upper) < 0;
    }
    case '~':
      return cmp >= 0 && compareVersions(version, [bound[0], bound[1] + 1, 0]) < 0;
    case '>=':
      return cmp >= 0;
    case '<=':
      return cmp <= 0;
    case '>':
      return cmp > 0;
    case '<':
      return cmp < 0;
    default:
      return cmp === 0;
  }
}

/** Whether a compiler version satisfies a `pragma solidity` range such as `>=0.7.0 <0.9.0`. */
export function satisfiesPragma(version: string, range: string): boolean {
  const parsed = parseVersion(version);
  if (!parsed) return false;
  return range.split('||').some((alternative) => {
    const comparators = alternative.replace(/(>=|<=|>|<|=|\^|~)\s+/g, '$1').trim().split(/\s+/).filter(Boolean);
    return comparators.length > 0 && comparators.every((c) => satisfiesComparator(parsed, c));
  });
}

/** The `pragma solidity` range of a source file, or null when it has none. */
export function pragmaRange(source: string): string | null {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  return withoutComments.match(/pragma\s+solidity\s+([^;]+);/)?.[1].trim() ?? null;
}

/** The newest release that satisfies the range, or null when none does. */
export function pickCompilerVersion(range: string, releases: string[]): string | null {
  const sorted = releases
    .map((v) => ({ v, parsed: parseVersion(v) }))
    .filter((x): x is { v: string; parsed: VersionTuple } => x.parsed !== null)
    .sort((a, b) => compareVersions(b.parsed, a.parsed));
  return sorted.find((x) => satisfiesPragma(x.v, range))?.v ?? null;
}

/**
 * The compiler version for a set of sources: the configured one when every
 * pragma accepts it, otherwise the newest release they all accept. Null when
 * no single release satisfies them all.
 */
export function pickVersionForSources(
  sources: Record<string, string>,
  releases: string[],
  preferred: string | null | undefined
): string | null {
  const ranges = Object.values(sources)
    .map(pragmaRange)
    .filter((r): r is string => r !== null);
  const fits = (v: string) => ranges.every((r) => satisfiesPragma(v, r));
  if (preferred && fits(preferred)) return preferred;
  return pickCompilerVersion('>=0.0.0', releases.filter(fits));
}

export interface CompileInput {
  source: string;
  filename?: string;
  version?: string;
  optimize?: boolean;
  runs?: number;
  /** Other files in the workspace, by name, that the source may import. */
  files?: Record<string, string>;
}

export interface CompileOutput {
  success: boolean;
  contracts: CompiledContract[];
  errors: CompileError[];
  warnings: CompileError[];
  /** The solc release that compiled the source. */
  compilerVersion: string;
}

export interface AbiParameter {
  name: string;
  type: string;
  internalType?: string;
  indexed?: boolean;
  components?: AbiParameter[];
}

export type StateMutability = 'pure' | 'view' | 'nonpayable' | 'payable';

export function isStateMutability(value: unknown): value is StateMutability {
  return value === 'pure' || value === 'view' || value === 'nonpayable' || value === 'payable';
}

export interface AbiItem {
  type: 'function' | 'constructor' | 'event' | 'error' | 'fallback' | 'receive';
  name?: string;
  inputs?: AbiParameter[];
  outputs?: AbiParameter[];
  stateMutability?: StateMutability;
  anonymous?: boolean;
}

export interface GasCost {
  codeDepositCost: string;
  executionCost: string;
  totalCost: string;
}

/** A named ABI function entry. */
export type AbiFunction = AbiItem & { type: 'function'; name: string };

export function isAbiFunction(item: AbiItem): item is AbiFunction {
  return item.type === 'function' && typeof item.name === 'string';
}

export interface CompiledContract {
  name: string;
  /** Source unit that defines the contract, set by compileSources. */
  source?: string;
  abi: AbiItem[];
  bytecode: string;
  deployedBytecode: string;
  gasEstimates?: {
    creation: GasCost;
  };
}

export interface CompileError {
  type: 'error' | 'warning';
  message: string;
  severity: string;
  sourceLocation?: {
    file: string;
    start: number;
    end: number;
  };
  formattedMessage?: string;
}

/** A complete standard-JSON compile: every source supplied, settings as the project's foundry.toml sets them. */
export interface SourcesCompileInput {
  sources: Record<string, { content: string }>;
  version: string;
  optimize: boolean;
  runs: number;
  viaIR?: boolean;
  evmVersion?: string;
  remappings?: string[];
  /** Units whose contracts are returned. Every unit when omitted. */
  targets?: string[];
}

export interface SolcVersion {
  version: string;
  longVersion: string;
  path: string;
  keccak256?: string;
}

/** Standard JSON interface exposed by a loaded compiler. */
interface SolcCompiler {
  compile: (input: string) => Promise<string>;
}

/** The parts of solc's standard JSON output that this service reads. */
interface SolcOutput {
  errors?: Array<{
    severity: string;
    message: string;
    formattedMessage?: string;
    sourceLocation?: CompileError['sourceLocation'];
  }>;
  contracts?: Record<
    string,
    Record<
      string,
      {
        abi?: AbiItem[];
        evm?: {
          bytecode?: { object?: string };
          deployedBytecode?: { object?: string };
          gasEstimates?: { creation?: GasCost };
        };
      }
    >
  >;
}

// Cache for loaded compiler instances
const compilerCache: Map<string, SolcCompiler> = new Map();
const importCache: Map<string, string> = new Map();
let releasesRequest: Promise<SolcVersion[]> | null = null;

let worker: Worker | null = null;
let nextRequestId = 1;
const pending = new Map<number, { resolve: (output: string) => void; reject: (error: Error) => void }>();

/** The shared compiler worker, started on first use. */
function solcWorker(): Worker {
  if (worker) return worker;
  const created = new Worker(new URL('./solc.worker.ts', import.meta.url));
  created.onmessage = (event: MessageEvent<SolcWorkerResponse>) => {
    const response = event.data;
    const request = pending.get(response.id);
    if (!request) return;
    pending.delete(response.id);
    if (response.ok) request.resolve(response.output);
    else request.reject(new Error(response.error));
  };
  created.onerror = (event) => {
    // A crashed worker (for example out of memory) fails everything in flight
    // and is replaced on the next request.
    const error = new Error(event.message || 'the compiler worker stopped unexpectedly');
    for (const request of pending.values()) request.reject(error);
    pending.clear();
    created.terminate();
    if (worker === created) worker = null;
  };
  worker = created;
  return created;
}

type WorkerJob = SolcWorkerRequest extends infer R ? (R extends SolcWorkerRequest ? Omit<R, 'id'> : never) : never;

function askWorker(request: WorkerJob): Promise<string> {
  const id = nextRequestId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const message: SolcWorkerRequest = { ...request, id };
    solcWorker().postMessage(message);
  });
}

/**
 * Load a compiler build. In a browser it runs in the shared worker; where
 * there is no Worker (Node, tests) it runs in-process, which is allowed there.
 */
async function loadCompiler(url: string): Promise<SolcCompiler> {
  if (typeof Worker !== 'undefined' && typeof window !== 'undefined') {
    await askWorker({ type: 'load', url });
    return { compile: (input) => askWorker({ type: 'compile', url, input }) };
  }
  const solc = loadSolcFromScript(await fetchSolcScript(url));
  return { compile: async (input) => solc.compile(input) };
}

/**
 * SolidityCompiler - Browser-based Solidity compilation
 */
export class SolidityCompiler {
  private currentVersion: string | null = null;
  private solc: SolcCompiler | null = null;
  private onProgress?: (message: string) => void;

  constructor(options?: { onProgress?: (message: string) => void }) {
    this.onProgress = options?.onProgress;
  }

  private log(message: string) {
    this.onProgress?.(message);
  }

  /**
   * Get list of available Solidity versions
   */
  async getVersions(): Promise<SolcVersion[]> {
    try {
      releasesRequest ??= fetch(SOLC_LIST_URL).then(async (response) => {
        if (!response.ok) throw new Error(`list.json returned ${response.status}`);
        const data: { releases?: Record<string, string> } = await response.json();
        return Object.entries(data.releases ?? {}).map(([version, path]) => ({
          version,
          longVersion: version,
          path,
        }));
      });
      return await releasesRequest;
    } catch (error) {
      releasesRequest = null;
      console.error('Failed to fetch solc versions:', error);
      // Return common fallback versions
      return [
        { version: '0.8.20', longVersion: '0.8.20', path: 'soljson-v0.8.20+commit.a1b79de6.js' },
        { version: '0.8.19', longVersion: '0.8.19', path: 'soljson-v0.8.19+commit.7dd6d404.js' },
        { version: '0.8.17', longVersion: '0.8.17', path: 'soljson-v0.8.17+commit.8df45f5f.js' },
      ];
    }
  }

  /**
   * Load a specific version of the Solidity compiler
   */
  async loadVersion(version: string): Promise<void> {
    // Check cache first
    const cached = compilerCache.get(version);
    if (cached) {
      this.solc = cached;
      this.currentVersion = version;
      this.log(`Using cached compiler v${version}`);
      return;
    }

    this.log(`Loading Solidity compiler v${version}...`);

    try {
      // Get the full path for this version
      const versions = await this.getVersions();
      const versionInfo = versions.find(v => v.version === version);
      
      if (!versionInfo) {
        throw new Error(`Version ${version} not found`);
      }

      this.solc = await loadCompiler(`${SOLC_BIN_CDN}/${versionInfo.path}`);

      // Cache the compiler
      compilerCache.set(version, this.solc);
      this.currentVersion = version;
      
      this.log(`Compiler v${version} loaded successfully`);
    } catch (error) {
      this.log(`Failed to load compiler: ${getErrorMessage(error)}`);
      throw error;
    }
  }

  /**
   * Detect Solidity version from pragma statement
   */
  detectVersion(source: string): string {
    const pragmaMatch = source.match(/pragma\s+solidity\s+[\^~>=<]*(\d+\.\d+\.\d+)/);
    if (pragmaMatch) {
      return pragmaMatch[1];
    }
    return '0.8.20'; // Default to latest stable
  }

  /** The newest released compiler that satisfies the source's pragma. */
  async autoVersion(source: string): Promise<string> {
    const releases = (await this.getVersions()).map((v) => v.version);
    const range = pragmaRange(source);
    const picked = range
      ? pickCompilerVersion(range, releases)
      : pickCompilerVersion('>=0.0.0', releases);
    return picked ?? this.detectVersion(source);
  }

  /**
   * Resolve import paths (OpenZeppelin, etc.)
   */
  private async resolveImport(path: string): Promise<string> {
    // Check cache
    const cached = importCache.get(path);
    if (cached !== undefined) {
      return cached;
    }

    this.log(`Resolving import: ${path}`);

    const packageUrl = packageImportUrl(path);
    if (packageUrl) {
      const response = await fetch(packageUrl);
      if (!response.ok) {
        throw new Error(
          response.status === 404 ? `${path} does not exist in that package version` : `the CDN returned ${response.status}`
        );
      }
      const content = await response.text();
      importCache.set(path, content);
      return content;
    }

    // Handle GitHub raw imports
    if (path.startsWith('https://')) {
      const response = await fetch(path);
      if (!response.ok) {
        throw new Error(`Failed to fetch ${path}: ${response.statusText}`);
      }
      const content = await response.text();
      importCache.set(path, content);
      return content;
    }

    throw new Error(
      'only files open in the editor, @openzeppelin/contracts and https:// URLs can be imported'
    );
  }

  /**
   * Find all imports in source code
   */
  private findImports(source: string): string[] {
    const importRegex = /import\s+(?:{[^}]+}\s+from\s+)?["']([^"']+)["']/g;
    const imports: string[] = [];
    let match;
    
    while ((match = importRegex.exec(source)) !== null) {
      imports.push(match[1]);
    }
    
    return imports;
  }

  /**
   * Recursively resolve all imports
   */
  private async resolveAllImports(
    unitName: string,
    source: string,
    sources: Record<string, { content: string }>,
    files: Record<string, string>,
    failures: CompileError[]
  ): Promise<void> {
    for (const importPath of this.findImports(source)) {
      const resolvedPath = resolveImportPath(unitName, importPath);
      if (sources[resolvedPath]) continue;

      try {
        const content = files[resolvedPath] ?? (await this.resolveImport(resolvedPath));
        sources[resolvedPath] = { content };
        await this.resolveAllImports(resolvedPath, content, sources, files, failures);
      } catch (error) {
        failures.push({
          type: 'error',
          severity: 'error',
          message: `Could not load import "${importPath}" in ${unitName}: ${getErrorMessage(error)}`,
        });
      }
    }
  }

  /**
   * Compile Solidity source code
   */
  async compile(input: CompileInput): Promise<CompileOutput> {
    const {
      source,
      filename = 'Contract.sol',
      version,
      optimize = true,
      runs = 200,
      files = {},
    } = input;

    const targetVersion = version || (await this.autoVersion(source));
    
    // Load compiler if needed
    if (!this.solc || this.currentVersion !== targetVersion) {
      await this.loadVersion(targetVersion);
    }

    this.log('Resolving imports...');

    // Build sources object with resolved imports
    const sources: Record<string, { content: string }> = {
      [filename]: { content: source },
    };
    
    const importFailures: CompileError[] = [];
    await this.resolveAllImports(filename, source, sources, files, importFailures);

    this.log(`Compiling with solc v${targetVersion}...`);

    // Build standard JSON input
    const compilerInput = {
      language: 'Solidity',
      sources,
      settings: {
        optimizer: {
          enabled: optimize,
          runs,
        },
        outputSelection: {
          '*': {
            '*': [
              'abi',
              'evm.bytecode.object',
              'evm.deployedBytecode.object',
              'evm.gasEstimates',
            ],
          },
        },
      },
    };

    // Compile
    if (!this.solc) {
      throw new Error(`Compiler v${targetVersion} is not loaded`);
    }
    const outputJson = await this.solc.compile(JSON.stringify(compilerInput));
    const output: SolcOutput = JSON.parse(outputJson);

    // Parse errors and warnings
    const errors: CompileError[] = [...importFailures];
    const warnings: CompileError[] = [];

    if (output.errors) {
      for (const err of output.errors) {
        const compileError: CompileError = {
          type: err.severity === 'error' ? 'error' : 'warning',
          message: err.message,
          severity: err.severity,
          sourceLocation: err.sourceLocation,
          formattedMessage: err.formattedMessage,
        };

        if (err.severity === 'error') {
          errors.push(compileError);
        } else {
          warnings.push(compileError);
        }
      }
    }

    // Extract compiled contracts
    const contracts: CompiledContract[] = [];

    if (output.contracts && output.contracts[filename]) {
      for (const [name, contract] of Object.entries(output.contracts[filename])) {
        const c = contract;
        contracts.push({
          name,
          abi: c.abi || [],
          bytecode: c.evm?.bytecode?.object ? `0x${c.evm.bytecode.object}` : '',
          deployedBytecode: c.evm?.deployedBytecode?.object ? `0x${c.evm.deployedBytecode.object}` : '',
          gasEstimates: c.evm?.gasEstimates?.creation
            ? { creation: c.evm.gasEstimates.creation }
            : undefined,
        });
      }
    }

    const success = errors.length === 0 && contracts.length > 0;

    this.log(success 
      ? `✓ Compiled ${contracts.length} contract(s) successfully` 
      : `✗ Compilation failed with ${errors.length} error(s)`
    );

    return {
      success,
      contracts,
      errors,
      warnings,
      compilerVersion: targetVersion,
    };
  }

  /**
   * Compile a full source set (a repository and its pinned dependencies) with
   * the project's own optimizer, viaIR, EVM version and remappings.
   */
  async compileSources(input: SourcesCompileInput): Promise<CompileOutput> {
    if (!this.solc || this.currentVersion !== input.version) {
      await this.loadVersion(input.version);
    }
    if (!this.solc) throw new Error(`Compiler v${input.version} is not loaded`);
    const settings: Record<string, unknown> = {
      optimizer: { enabled: input.optimize, runs: input.runs },
      remappings: input.remappings ?? [],
      outputSelection: {
        '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object', 'evm.gasEstimates'] },
      },
    };
    if (input.viaIR) settings.viaIR = true;
    if (input.evmVersion) settings.evmVersion = input.evmVersion;
    this.log(`Compiling ${Object.keys(input.sources).length} sources with solc v${input.version}${input.viaIR ? ' (via IR)' : ''}...`);
    const output: SolcOutput = JSON.parse(
      await this.solc.compile(JSON.stringify({ language: 'Solidity', sources: input.sources, settings }))
    );
    const errors: CompileError[] = [];
    const warnings: CompileError[] = [];
    for (const err of output.errors ?? []) {
      const entry: CompileError = {
        type: err.severity === 'error' ? 'error' : 'warning',
        message: err.message,
        severity: err.severity,
        sourceLocation: err.sourceLocation,
        formattedMessage: err.formattedMessage,
      };
      (err.severity === 'error' ? errors : warnings).push(entry);
    }
    const wanted = input.targets ? new Set(input.targets) : null;
    const contracts: CompiledContract[] = [];
    for (const [unit, byName] of Object.entries(output.contracts ?? {})) {
      if (wanted && !wanted.has(unit)) continue;
      for (const [name, c] of Object.entries(byName)) {
        contracts.push({
          name,
          source: unit,
          abi: c.abi || [],
          bytecode: c.evm?.bytecode?.object ? `0x${c.evm.bytecode.object}` : '',
          deployedBytecode: c.evm?.deployedBytecode?.object ? `0x${c.evm.deployedBytecode.object}` : '',
          gasEstimates: c.evm?.gasEstimates?.creation ? { creation: c.evm.gasEstimates.creation } : undefined,
        });
      }
    }
    return { success: errors.length === 0, contracts, errors, warnings, compilerVersion: input.version };
  }

  /**
   * Quick compile check - validates syntax without full compilation
   */
  async quickCheck(source: string): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];

    // Check for pragma
    if (!source.includes('pragma solidity')) {
      errors.push('Missing pragma solidity statement');
    }

    // Check for contract/interface/library definition
    if (!source.match(/\b(contract|interface|library)\s+\w+/)) {
      errors.push('No contract, interface, or library definition found');
    }

    // Check for balanced braces
    const openBraces = (source.match(/{/g) || []).length;
    const closeBraces = (source.match(/}/g) || []).length;
    if (openBraces !== closeBraces) {
      errors.push(`Unbalanced braces: ${openBraces} open, ${closeBraces} close`);
    }

    // Check for common syntax errors
    if (source.includes('function ()')) {
      errors.push('Empty function name - use "receive()" or "fallback()" for fallback functions');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Get current loaded compiler version
   */
  getLoadedVersion(): string | null {
    return this.currentVersion;
  }

  /**
   * Clear the compiler cache
   */
  static clearCache(): void {
    compilerCache.clear();
    importCache.clear();
  }
}

// Export singleton instance for convenience
export const solidityCompiler = new SolidityCompiler();

// Export helper function for simple usage
export async function compileCode(source: string, options?: Partial<CompileInput>): Promise<CompileOutput> {
  return solidityCompiler.compile({ source, ...options });
}
