// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { AbiCoder, Interface, concat, keccak256 } from 'ethers';
import { BrowserEvm } from '../src/services/browserEvm';
import {
  ALL_HOOK_MASK,
  CREATE2_DEPLOYER,
  create2Address,
  flagsToPermissionNames,
  isHookAbi,
  mineHookSalt,
  permissionsToFlags,
} from '../src/studio/lib/hookDeploy';
import counter from './fixtures/Counter.json';

describe('hook flags', () => {
  it('maps Hooks.Permissions order onto the v4 flag bits', () => {
    const perms = Array(14).fill(false);
    perms[0] = true; // beforeInitialize, 1 << 13
    perms[6] = true; // beforeSwap, 1 << 7
    perms[13] = true; // afterRemoveLiquidityReturnDelta, 1 << 0
    const flags = permissionsToFlags(perms);
    expect(flags).toBe((1 << 13) | (1 << 7) | 1);
    expect(flagsToPermissionNames(flags)).toEqual(['beforeInitialize', 'beforeSwap', 'afterRemoveLiquidityReturnDelta']);
    expect(() => permissionsToFlags([true])).toThrow();
  });

  it('recognises a hook ABI', () => {
    expect(isHookAbi([{ type: 'function', name: 'getHookPermissions' }])).toBe(true);
    expect(isHookAbi(counter.abi)).toBe(false);
  });
});

describe('CREATE2 deployment through the deterministic deployer', () => {
  it('mines a salt for the flags and deploys at exactly that address', async () => {
    const evm = new BrowserEvm(1);
    const [alice] = evm.accounts;
    expect(await evm.getCode(CREATE2_DEPLOYER)).not.toBe('0x');

    const initCode = concat([counter.bytecode, AbiCoder.defaultAbiCoder().encode(['uint256'], [5])]);
    const flags = (1 << 7) | (1 << 6); // beforeSwap | afterSwap
    const mined = await mineHookSalt(CREATE2_DEPLOYER, initCode, flags);
    expect(parseInt(mined.address.slice(-4), 16) & ALL_HOOK_MASK).toBe(flags);
    expect(create2Address(CREATE2_DEPLOYER, mined.salt, keccak256(initCode))).toBe(mined.address);

    const tx = await evm.sendTransaction({ from: alice.address, to: CREATE2_DEPLOYER, data: concat([mined.salt, initCode]), gasLimit: 10_000_000n });
    expect(tx.error).toBeUndefined();
    expect(tx.returnData.toLowerCase()).toBe(mined.address.toLowerCase());
    expect(await evm.getCode(mined.address)).not.toBe('0x');

    const iface = new Interface(counter.abi);
    const limit = await evm.call({ from: alice.address, to: mined.address, data: iface.encodeFunctionData('limit') });
    expect(BigInt(limit.returnData)).toBe(5n);
  });

  it('runs a pure function against runtime code without deploying it', async () => {
    const evm = new BrowserEvm(1);
    const [alice] = evm.accounts;
    const deployed = await evm.deploy({ from: alice.address, abi: counter.abi, bytecode: counter.bytecode, args: [7] });
    if (!deployed.contractAddress) throw new Error('deploy returned no contract address');
    const runtime = await evm.getCode(deployed.contractAddress);
    const iface = new Interface(counter.abi);
    const result = await evm.callCode({ code: runtime, data: iface.encodeFunctionData('count') });
    expect(result.success).toBe(true);
    expect(BigInt(result.returnData)).toBe(0n);
  });
});

describe('a hook whose constructor reverts', () => {
  // Runtime code that answers every call with 14 false booleans, so
  // getHookPermissions() reports no callbacks and the mined address only needs
  // its low 14 bits clear.
  const runtime = '0x6101c06000f3';
  const fragment = new Interface(['error InvalidUnit()']).getError('InvalidUnit');
  if (!fragment) throw new Error('InvalidUnit fragment missing');
  const selector = fragment.selector;
  // Init code: mstore the selector left-aligned, revert with those 4 bytes.
  const initCode = `0x63${selector.slice(2)}60e01b60005260046000fd`;
  const abi = JSON.parse(
    Interface.from([
      `function getHookPermissions() pure returns (tuple(${Array(14).fill('bool').join(',')}))`,
      'error InvalidUnit()',
    ]).formatJson()
  );

  it('reports the constructor error the deterministic deployer discards', async () => {
    const { deployHook } = await import('../src/studio/lib/deployFlow');
    const evm = new BrowserEvm(1);
    const [alice] = evm.accounts;
    const contract = { name: 'Reverting', abi, bytecode: initCode, deployedBytecode: runtime };
    await expect(deployHook(evm, alice.address, contract as never, [])).rejects.toThrow(/InvalidUnit/);
  }, 120_000);
});
