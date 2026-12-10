/**
 * Plain-text helpers for Solidity source, shared by the browser and the
 * Worker (worker/generateContract.ts). No compiler involved.
 */

/** Remove comments so declarations inside them are not mistaken for code. */
export function stripSolidityComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

/** The last non-abstract contract declared in `code`: the main one by convention. */
export function mainContractName(code: string): string | null {
  const names = [...stripSolidityComments(code).matchAll(/(^|[\s;}])(abstract\s+)?contract\s+([A-Za-z_]\w*)/g)]
    .filter((match) => !match[2])
    .map((match) => match[3]);
  return names.length > 0 ? names[names.length - 1] : null;
}
