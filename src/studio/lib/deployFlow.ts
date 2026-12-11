/**
 * Deploying to the in-browser chain: plain contracts with CREATE, and v4
 * hooks with CREATE2 through the deterministic deployer at an address mined
 * for the callbacks the hook declares.
 */

import { Interface, concat, type InterfaceAbi } from 'ethers';
import type { BrowserEvm, VmTxResult } from '../../services/browserEvm';
import type { AbiItem, CompiledContract } from '../../services/solidityCompiler';
import { CREATE2_DEPLOYER, flagsToPermissionNames, mineHookSalt, permissionsToFlags } from './hookDeploy';

/** Enough gas for any contract under the 24 KiB limit, constructor included. */
export const DEPLOY_GAS = 30_000_000n;

export class DeployError extends Error {
  constructor(
    message: string,
    readonly tx?: VmTxResult
  ) {
    super(message);
  }
}

export function constructorOf(abi: AbiItem[]): AbiItem | undefined {
  return abi.find((item) => item.type === 'constructor');
}

/** Parameters typed as the PoolManager interface, which the workspace fills in. */
export function isPoolManagerParam(param: { type: string; internalType?: string; name: string }): boolean {
  return param.type === 'address' && /\bIPoolManager\b/.test(param.internalType ?? '');
}

export async function deployPlain(
  evm: BrowserEvm,
  from: string,
  contract: CompiledContract,
  args: unknown[],
  value: bigint
): Promise<{ address: string; tx: VmTxResult }> {
  const tx = await evm.deploy({ from, abi: contract.abi as InterfaceAbi, bytecode: contract.bytecode, args, value, gasLimit: DEPLOY_GAS });
  if (!tx.success || !tx.contractAddress) throw new DeployError(tx.error ?? 'The deployment reverted.', tx);
  return { address: tx.contractAddress, tx };
}

/** The flag bits a hook's getHookPermissions() returns, read from its runtime code without deploying it. */
export async function readHookFlags(evm: BrowserEvm, contract: CompiledContract): Promise<number> {
  const iface = new Interface(contract.abi as InterfaceAbi);
  const call = await evm.callCode({ code: contract.deployedBytecode, data: iface.encodeFunctionData('getHookPermissions') });
  if (!call.success) throw new DeployError(`getHookPermissions() reverted: ${call.error ?? 'no reason given'}`);
  const [perms] = iface.decodeFunctionResult('getHookPermissions', call.returnData);
  return permissionsToFlags(Array.from(perms as ArrayLike<boolean>, Boolean));
}

export interface HookDeployment {
  address: string;
  tx: VmTxResult;
  flags: number;
  permissions: string[];
  attempts: number;
}

export async function deployHook(
  evm: BrowserEvm,
  from: string,
  contract: CompiledContract,
  args: unknown[],
  onProgress?: (message: string) => void
): Promise<HookDeployment> {
  onProgress?.('Reading getHookPermissions()');
  const flags = await readHookFlags(evm, contract);
  const permissions = flagsToPermissionNames(flags);
  const iface = new Interface(contract.abi as InterfaceAbi);
  const initCode = concat([contract.bytecode, iface.encodeDeploy(args)]);
  onProgress?.(`Mining a salt for ${permissions.length} callback flag${permissions.length === 1 ? '' : 's'}`);
  const mined = await mineHookSalt(CREATE2_DEPLOYER, initCode, flags, {
    onProgress: (attempts) => onProgress?.(`Mining a salt: ${attempts.toLocaleString()} addresses tried`),
  });
  onProgress?.(`Deploying at ${mined.address}`);
  const tx = await evm.sendTransaction({ from, to: CREATE2_DEPLOYER, data: concat([mined.salt, initCode]), gasLimit: DEPLOY_GAS, abi: contract.abi as InterfaceAbi });
  if (!tx.success) {
    const replay = await evm.simulateCreate2({ deployer: CREATE2_DEPLOYER, salt: mined.salt, initCode, abi: contract.abi as InterfaceAbi });
    const reason = !replay.success && replay.error ? replay.error : tx.error;
    throw new DeployError(`The ${contract.name} constructor reverted: ${reason ?? 'no reason given'}`, tx);
  }
  if (tx.returnData.toLowerCase() !== mined.address.toLowerCase() || (await evm.getCode(mined.address)) === '0x') {
    throw new DeployError('The deterministic deployer did not create the hook at the mined address.', tx);
  }
  return { address: mined.address, tx, flags, permissions, attempts: mined.attempts };
}
