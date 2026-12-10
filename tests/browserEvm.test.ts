// @vitest-environment node
import { describe, expect, it, beforeAll } from 'vitest';
import { Interface } from 'ethers';
import { BrowserEvm, GAS_PRICE_WEI, STARTING_BALANCE_WEI, decodeRevert } from '../src/services/browserEvm';
import counter from './fixtures/Counter.json';

const abi = counter.abi;
const ONE_ETHER = 10n ** 18n;

describe('BrowserEvm', () => {
  const evm = new BrowserEvm(2);
  const [alice, bob] = evm.accounts;
  let address = '';

  beforeAll(async () => {
    const deployed = await evm.deploy({
      from: alice.address,
      abi,
      bytecode: counter.bytecode,
      args: [10],
      value: ONE_ETHER,
    });
    expect(deployed.error).toBeUndefined();
    expect(deployed.success).toBe(true);
    address = deployed.contractAddress ?? '';
  });

  it('funds every session account', async () => {
    expect(await evm.getBalance(bob.address)).toBe(STARTING_BALANCE_WEI);
  });

  it('deploys with constructor arguments and value', async () => {
    expect(address).toMatch(/^0x[0-9a-f]{40}$/);
    const owner = await evm.invoke({ from: bob.address, to: address, abi, functionName: 'owner', readOnly: true });
    expect(String(owner.result?.[0]).toLowerCase()).toBe(alice.address.toLowerCase());
    const limit = await evm.invoke({ from: bob.address, to: address, abi, functionName: 'limit', readOnly: true });
    expect(limit.result?.[0]).toBe(10n);
    const held = await evm.invoke({ from: bob.address, to: address, abi, functionName: 'balance', readOnly: true });
    expect(held.result?.[0]).toBe(ONE_ETHER);
  });

  it('charges the deployer for value and gas', async () => {
    const balance = await evm.getBalance(alice.address);
    expect(balance).toBeLessThan(STARTING_BALANCE_WEI - ONE_ETHER);
    expect(balance).toBeGreaterThan(STARTING_BALANCE_WEI - ONE_ETHER - 3_000_000n * GAS_PRICE_WEI);
  });

  it('writes state, returns values and emits events', async () => {
    const sent = await evm.invoke({
      from: bob.address,
      to: address,
      abi,
      functionName: 'increment',
      args: [3],
      readOnly: false,
    });
    expect(sent.error).toBeUndefined();
    expect(sent.result?.[0]).toBe(3n);
    expect(sent.tx?.gasUsed).toBeGreaterThan(21_000n);

    if (!sent.tx) throw new Error('expected a transaction receipt');
    const log = new Interface(abi).parseLog(sent.tx.logs[0]);
    expect(log?.name).toBe('Incremented');
    expect(String(log?.args[0]).toLowerCase()).toBe(bob.address.toLowerCase());
    expect(log?.args[1]).toBe(3n);

    const count = await evm.invoke({ from: bob.address, to: address, abi, functionName: 'count', readOnly: true });
    expect(count.result?.[0]).toBe(3n);
  });

  it('does not change state on a read-only call', async () => {
    const before = await evm.invoke({ from: bob.address, to: address, abi, functionName: 'count', readOnly: true });
    await evm.invoke({ from: bob.address, to: address, abi, functionName: 'increment', args: [1], readOnly: true });
    const after = await evm.invoke({ from: bob.address, to: address, abi, functionName: 'count', readOnly: true });
    expect(after.result?.[0]).toBe(before.result?.[0]);
  });

  it('reports require messages', async () => {
    const sent = await evm.invoke({ from: bob.address, to: address, abi, functionName: 'increment', args: [0], readOnly: false });
    expect(sent.error).toBe('reverted: by must be positive');
  });

  it('decodes custom errors from the ABI', async () => {
    const sent = await evm.invoke({ from: bob.address, to: address, abi, functionName: 'increment', args: [100], readOnly: false });
    expect(sent.error).toBe('reverted with TooLarge(103, 10)');
  });

  it('explains panics', async () => {
    const called = await evm.invoke({ from: bob.address, to: address, abi, functionName: 'divide', args: [1, 0], readOnly: true });
    expect(called.error).toBe('panic: division or modulo by zero');
  });

  it('accepts ether sent to payable functions', async () => {
    const sent = await evm.invoke({ from: bob.address, to: address, abi, functionName: 'deposit', value: ONE_ETHER, readOnly: false });
    expect(sent.error).toBeUndefined();
    const held = await evm.invoke({ from: bob.address, to: address, abi, functionName: 'balance', readOnly: true });
    expect(held.result?.[0]).toBe(2n * ONE_ETHER);
  });

  it('refuses a transaction the sender cannot pay for', async () => {
    const sent = await evm.invoke({
      from: bob.address,
      to: address,
      abi,
      functionName: 'deposit',
      value: STARTING_BALANCE_WEI * 2n,
      readOnly: false,
    });
    expect(sent.tx?.success).toBe(false);
    expect(sent.error).toMatch(/balance|funds/i);
  });
});

describe('decodeRevert', () => {
  it('handles empty revert data', () => {
    expect(decodeRevert('0x')).toBe('reverted without a reason');
  });
});
