/**
 * Runs solc off the main thread. Browsers refuse to compile a WebAssembly
 * module over 8 MB synchronously on the main thread, and every soljson build
 * since 0.8.x is larger than that, so the compiler has to live in a worker.
 * It also keeps the editor responsive while a large contract compiles.
 */

import {
  fetchSolcScript,
  loadSolcFromScript,
  type LoadedSolc,
  type SolcWorkerRequest,
  type SolcWorkerResponse,
} from './solcRuntime';

// One compiler at a time: each build holds tens of megabytes of memory.
let loaded: { url: string; solc: Promise<LoadedSolc> } | null = null;

function compilerFor(url: string): Promise<LoadedSolc> {
  if (loaded?.url !== url) {
    const solc = fetchSolcScript(url).then(loadSolcFromScript);
    loaded = { url, solc };
    solc.catch(() => {
      if (loaded?.solc === solc) loaded = null;
    });
  }
  return loaded.solc;
}

self.onmessage = async (event: MessageEvent<SolcWorkerRequest>) => {
  const request = event.data;
  let response: SolcWorkerResponse;
  try {
    const solc = await compilerFor(request.url);
    response = {
      id: request.id,
      ok: true,
      output: request.type === 'compile' ? solc.compile(request.input) : solc.version(),
    };
  } catch (error) {
    response = { id: request.id, ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response);
};
