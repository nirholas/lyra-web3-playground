/**
 * Uniswap v4 hook deployment helpers. A v4 hook's address encodes which
 * callbacks it implements in its lowest 14 bits, and the hook's constructor
 * reverts unless the address matches, so a hook has to be deployed with
 * CREATE2 at a salt mined for those bits. This is what HookMiner does in a
 * Foundry script; here it runs in the browser against the in-browser EVM.
 */

import { getBytes, keccak256, concat, zeroPadValue, toBeHex, getAddress } from 'ethers';

/** The deterministic deployment proxy Foundry scripts deploy through. */
export const CREATE2_DEPLOYER = '0x4e59b44847b379578588920cA78FbF26c0B4956C';
/** Its runtime code: calldata is salt (32 bytes) followed by init code; returns the created address. */
export const CREATE2_DEPLOYER_CODE =
  '0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3';

/** Hooks.Permissions field order, matched to the flag bit each one sets (Hooks.sol). */
export const PERMISSION_NAMES = [
  'beforeInitialize',
  'afterInitialize',
  'beforeAddLiquidity',
  'afterAddLiquidity',
  'beforeRemoveLiquidity',
  'afterRemoveLiquidity',
  'beforeSwap',
  'afterSwap',
  'beforeDonate',
  'afterDonate',
  'beforeSwapReturnDelta',
  'afterSwapReturnDelta',
  'afterAddLiquidityReturnDelta',
  'afterRemoveLiquidityReturnDelta',
] as const;

export const ALL_HOOK_MASK = (1 << 14) - 1;

/** Flag bits for a Hooks.Permissions struct given as 14 booleans in field order. */
export function permissionsToFlags(perms: readonly boolean[]): number {
  if (perms.length !== PERMISSION_NAMES.length) {
    throw new Error(`Expected ${PERMISSION_NAMES.length} permission booleans, got ${perms.length}`);
  }
  return perms.reduce((flags, on, i) => (on ? flags | (1 << (13 - i)) : flags), 0);
}

export function flagsToPermissionNames(flags: number): string[] {
  return PERMISSION_NAMES.filter((_, i) => (flags & (1 << (13 - i))) !== 0);
}

/** The address CREATE2 gives `initCodeHash` deployed by `deployer` with `salt`. */
export function create2Address(deployer: string, salt: string, initCodeHash: string): string {
  const hash = keccak256(concat(['0xff', deployer, zeroPadValue(salt, 32), initCodeHash]));
  return getAddress(`0x${hash.slice(26)}`);
}

export interface MinedSalt {
  salt: string;
  address: string;
  attempts: number;
}

/**
 * Find a salt whose CREATE2 address has exactly `flags` in its low 14 bits.
 * Expected attempts are 2^14; the loop yields to the page every few thousand
 * so the UI stays responsive.
 */
export async function mineHookSalt(
  deployer: string,
  initCode: string,
  flags: number,
  options: { maxAttempts?: number; onProgress?: (attempts: number) => void; startAt?: number } = {}
): Promise<MinedSalt> {
  const maxAttempts = options.maxAttempts ?? 400_000;
  const initCodeHash = keccak256(initCode);
  const prefix = getBytes(concat(['0xff', deployer]));
  const hashBytes = getBytes(initCodeHash);
  const buffer = new Uint8Array(85);
  buffer.set(prefix, 0);
  buffer.set(hashBytes, 53);
  const start = options.startAt ?? 0;
  for (let i = start; i < start + maxAttempts; i++) {
    const saltBytes = getBytes(zeroPadValue(toBeHex(i), 32));
    buffer.set(saltBytes, 21);
    const hash = keccak256(buffer);
    const low = parseInt(hash.slice(-4), 16) & ALL_HOOK_MASK;
    if (low === flags) {
      return { salt: zeroPadValue(toBeHex(i), 32), address: getAddress(`0x${hash.slice(26)}`), attempts: i - start + 1 };
    }
    if ((i - start) % 4096 === 4095) {
      options.onProgress?.(i - start + 1);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  throw new Error(`No salt matched the hook flags in ${maxAttempts.toLocaleString()} attempts`);
}

/** True when an ABI is a v4 hook's: it exposes getHookPermissions(). */
export function isHookAbi(abi: readonly { type: string; name?: string }[]): boolean {
  return abi.some((item) => item.type === 'function' && item.name === 'getHookPermissions');
}
