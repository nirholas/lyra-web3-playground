/**
 * Turn an official soljson build (binaries.soliditylang.org) into a compiler
 * with the standard JSON interface. Shared by the compiler Web Worker and by
 * environments that have no Worker (Node, tests).
 */

/** The solc Emscripten module surface that this module calls. */
interface SolcRuntime {
  cwrap: (
    name: string,
    returnType: string | null,
    argTypes: string[]
  ) => (...args: string[]) => string;
}

export interface LoadedSolc {
  compile: (input: string) => string;
  version: () => string;
}

/** Evaluate a soljson script and wrap its standard JSON entry points. */
export function loadSolcFromScript(script: string): LoadedSolc {
  const solcModule = new Function('module', 'exports', script + '\nreturn Module;');
  const module = { exports: {} };
  const runtime: SolcRuntime = solcModule(module, module.exports);
  const compile = runtime.cwrap('solidity_compile', 'string', ['string']);
  const version = runtime.cwrap('solidity_version', 'string', []);
  return {
    compile: (input: string) => compile(input),
    version: () => version(),
  };
}

export async function fetchSolcScript(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`the compiler download returned ${response.status} ${response.statusText}`.trim());
  }
  return response.text();
}

/** Messages between the page and the compiler worker. */
export type SolcWorkerRequest =
  | { id: number; type: 'load'; url: string }
  | { id: number; type: 'compile'; url: string; input: string };

export type SolcWorkerResponse =
  | { id: number; ok: true; output: string }
  | { id: number; ok: false; error: string };
