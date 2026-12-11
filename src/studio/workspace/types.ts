import type { AbiItem, CompileError, CompileOutput } from '../../services/solidityCompiler';

export type Stage = 'write' | 'build' | 'deploy' | 'interact';

export interface LogEntry {
  id: number;
  level: 'info' | 'ok' | 'warn' | 'err';
  text: string;
  detail?: string;
  at: number;
}

export interface DeployedContract {
  address: string;
  name: string;
  abi: AbiItem[];
  source?: string;
  txHash: string;
  gasUsed: bigint;
  at: number;
  role: 'contract' | 'hook' | 'pool-manager';
  /** For hooks: the callbacks the address encodes. */
  hookPermissions?: string[];
}

export interface BuildState {
  status: 'idle' | 'loading' | 'compiling' | 'done' | 'failed';
  progress?: string;
  output?: CompileOutput;
  /** Imports that could not be fetched; reported as build errors. */
  missing: { unit: string; importer: string; message: string }[];
  startedAt?: number;
  finishedAt?: number;
  target?: string;
}

/** Errors as plain text, for the console and the assistant. */
export function errorsAsText(errors: CompileError[], missing: BuildState['missing']): string {
  const lines = missing.map((m) => `Import ${m.unit} (from ${m.importer}): ${m.message}`);
  for (const e of errors) lines.push(e.formattedMessage?.trim() || e.message);
  return lines.join('\n\n');
}
