/**
 * A real Ethereum Virtual Machine that runs inside the browser tab.
 *
 * The Solidity IDE's "JavaScript VM" environment deploys and calls contracts
 * here, so learners can run what they compile without a wallet or test ETH.
 * State lives in memory and is gone when the page reloads. Each session gets
 * freshly generated, funded accounts that exist only in this VM.
 */

import { Common, Hardfork, Mainnet } from '@ethereumjs/common';
import { createBlock, type Block } from '@ethereumjs/block';
import { createLegacyTx } from '@ethereumjs/tx';
import {
  Address,
  bytesToHex,
  createAddressFromPrivateKey,
  createAddressFromString,
  hexToBytes,
  type PrefixedHexString,
} from '@ethereumjs/util';
import { createVM, runTx, type VM } from '@ethereumjs/vm';
import { Interface, Wallet, formatEther, type InterfaceAbi, type Result } from 'ethers';
import { decodeRevert } from '../utils/abiArgs';
import { CREATE2_DEPLOYER, CREATE2_DEPLOYER_CODE } from '../studio/lib/hookDeploy';

export { decodeRevert };

/** Ether each session account starts with. */
export const STARTING_BALANCE_WEI = 100n * 10n ** 18n;
/** Base fee and gas price used for every transaction, 1 gwei. */
export const GAS_PRICE_WEI = 1_000_000_000n;
const BLOCK_GAS_LIMIT = 30_000_000n;

export interface VmAccount {
  address: string;
  privateKey: PrefixedHexString;
}

export interface VmLog {
  address: string;
  topics: string[];
  data: string;
}

export interface VmTxResult {
  success: boolean;
  txHash: string;
  gasUsed: bigint;
  blockNumber: bigint;
  contractAddress?: string;
  returnData: string;
  logs: VmLog[];
  error?: string;
}

export interface VmCallResult {
  success: boolean;
  returnData: string;
  gasUsed: bigint;
  error?: string;
}

function toHex(bytes: Uint8Array): string {
  return bytes.length === 0 ? '0x' : bytesToHex(bytes);
}

export class BrowserEvm {
  private vm: VM | null = null;
  private ready: Promise<void> | null = null;
  private blockNumber = 0n;
  private readonly common = new Common({ chain: Mainnet, hardfork: Hardfork.Cancun });
  readonly accounts: VmAccount[];

  constructor(accountCount = 5) {
    this.accounts = Array.from({ length: accountCount }, () => {
      const wallet = Wallet.createRandom();
      return { address: wallet.address, privateKey: wallet.privateKey as PrefixedHexString };
    });
  }

  /** Create the VM and fund the session accounts. Safe to call repeatedly. */
  init(): Promise<void> {
    if (!this.ready) {
      this.ready = (async () => {
        const vm = await createVM({ common: this.common });
        for (const account of this.accounts) {
          await vm.stateManager.modifyAccountFields(createAddressFromString(account.address), {
            balance: STARTING_BALANCE_WEI,
          });
        }
        // The deterministic CREATE2 deployer every Foundry script uses, so
        // address-mined deployments (Uniswap v4 hooks) work as on a real chain.
        await vm.stateManager.putCode(
          createAddressFromString(CREATE2_DEPLOYER),
          hexToBytes(CREATE2_DEPLOYER_CODE as PrefixedHexString)
        );
        this.vm = vm;
      })();
    }
    return this.ready;
  }

  private async getVm(): Promise<VM> {
    await this.init();
    if (!this.vm) throw new Error('The in-browser EVM failed to start');
    return this.vm;
  }

  private nextBlock(): Block {
    this.blockNumber += 1n;
    return createBlock(
      {
        header: {
          number: this.blockNumber,
          timestamp: BigInt(Math.floor(Date.now() / 1000)),
          gasLimit: BLOCK_GAS_LIMIT,
          baseFeePerGas: GAS_PRICE_WEI,
          coinbase: new Address(new Uint8Array(20)),
        },
      },
      { common: this.common, skipConsensusFormatValidation: true }
    );
  }

  private findAccount(address: string): VmAccount {
    const account = this.accounts.find((a) => a.address.toLowerCase() === address.toLowerCase());
    if (!account) throw new Error(`${address} is not an account in this VM`);
    return account;
  }

  async getBalance(address: string): Promise<bigint> {
    const vm = await this.getVm();
    const account = await vm.stateManager.getAccount(createAddressFromString(address));
    return account?.balance ?? 0n;
  }

  async getBalanceEther(address: string): Promise<string> {
    return formatEther(await this.getBalance(address));
  }

  /** Sign and execute a transaction from one of the session accounts. */
  async sendTransaction(params: {
    from: string;
    to?: string;
    data: string;
    value?: bigint;
    gasLimit?: bigint;
    abi?: InterfaceAbi;
  }): Promise<VmTxResult> {
    const vm = await this.getVm();
    const sender = this.findAccount(params.from);
    const privateKey = hexToBytes(sender.privateKey);
    const senderAddress = createAddressFromPrivateKey(privateKey);
    const nonce = (await vm.stateManager.getAccount(senderAddress))?.nonce ?? 0n;

    const tx = createLegacyTx(
      {
        nonce,
        gasPrice: GAS_PRICE_WEI,
        gasLimit: params.gasLimit ?? 3_000_000n,
        to: params.to ? createAddressFromString(params.to) : undefined,
        value: params.value ?? 0n,
        data: hexToBytes(params.data as PrefixedHexString),
      },
      { common: this.common }
    ).sign(privateKey);

    const block = this.nextBlock();
    const txHash = bytesToHex(tx.hash());
    try {
      const result = await runTx(vm, { tx, block, skipBlockGasLimitValidation: true });
      const returnData = toHex(result.execResult.returnValue);
      const failed = result.execResult.exceptionError !== undefined;
      return {
        success: !failed,
        txHash,
        gasUsed: result.totalGasSpent,
        blockNumber: this.blockNumber,
        contractAddress: !failed ? result.createdAddress?.toString() : undefined,
        returnData,
        logs: (result.execResult.logs ?? []).map(([address, topics, data]) => ({
          address: bytesToHex(address),
          topics: topics.map((t) => bytesToHex(t)),
          data: toHex(data),
        })),
        error: failed
          ? result.execResult.exceptionError?.error === 'revert'
            ? decodeRevert(returnData, params.abi)
            : String(result.execResult.exceptionError?.error)
          : undefined,
      };
    } catch (error) {
      // runTx throws before execution when the transaction itself is invalid,
      // for example when the sender cannot pay for gas and value.
      this.blockNumber -= 1n;
      const message = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        txHash,
        gasUsed: 0n,
        blockNumber: this.blockNumber,
        returnData: '0x',
        logs: [],
        error: message.split('\n')[0],
      };
    }
  }

  /** Execute a read-only call. Nothing is written to state. */
  async call(params: { from: string; to: string; data: string; abi?: InterfaceAbi }): Promise<VmCallResult> {
    const vm = await this.getVm();
    const checkpointed = vm.stateManager;
    await checkpointed.checkpoint();
    try {
      const result = await vm.evm.runCall({
        caller: createAddressFromString(params.from),
        origin: createAddressFromString(params.from),
        to: createAddressFromString(params.to),
        data: hexToBytes(params.data as PrefixedHexString),
        gasLimit: BLOCK_GAS_LIMIT,
        isStatic: true,
        block: createBlock(
          {
            header: {
              number: this.blockNumber + 1n,
              timestamp: BigInt(Math.floor(Date.now() / 1000)),
              gasLimit: BLOCK_GAS_LIMIT,
              baseFeePerGas: GAS_PRICE_WEI,
            },
          },
          { common: this.common, skipConsensusFormatValidation: true }
        ),
      });
      const returnData = toHex(result.execResult.returnValue);
      const failed = result.execResult.exceptionError !== undefined;
      return {
        success: !failed,
        returnData,
        gasUsed: result.execResult.executionGasUsed,
        error: failed
          ? result.execResult.exceptionError?.error === 'revert'
            ? decodeRevert(returnData, params.abi)
            : String(result.execResult.exceptionError?.error)
          : undefined,
      };
    } finally {
      await checkpointed.revert();
    }
  }

  /** Runtime code at an address, '0x' when there is none. */
  async getCode(address: string): Promise<string> {
    const vm = await this.getVm();
    return toHex(await vm.stateManager.getCode(createAddressFromString(address)));
  }

  /**
   * Run `data` against runtime `code` placed at a scratch address, without
   * deploying it. Used to ask a compiled hook for its pure
   * getHookPermissions() before choosing where to deploy it.
   */
  async callCode(params: { code: string; data: string; abi?: InterfaceAbi }): Promise<VmCallResult> {
    const vm = await this.getVm();
    const scratch = createAddressFromString('0x00000000000000000000000000000000000c0de0');
    await vm.stateManager.checkpoint();
    try {
      await vm.stateManager.putCode(scratch, hexToBytes(params.code as PrefixedHexString));
      const result = await vm.evm.runCall({
        caller: createAddressFromString(this.accounts[0].address),
        to: scratch,
        data: hexToBytes(params.data as PrefixedHexString),
        gasLimit: BLOCK_GAS_LIMIT,
        isStatic: true,
      });
      const returnData = toHex(result.execResult.returnValue);
      const failed = result.execResult.exceptionError !== undefined;
      return {
        success: !failed,
        returnData,
        gasUsed: result.execResult.executionGasUsed,
        error: failed ? decodeRevert(returnData, params.abi) : undefined,
      };
    } finally {
      await vm.stateManager.revert();
    }
  }

  /**
   * Run `initCode` as a CREATE2 from `deployer` without writing state. The
   * deterministic deployer reverts with empty data when the constructor
   * fails, so a failed hook deployment is replayed here, at the same address
   * and block context, to recover the constructor's own revert reason.
   */
  async simulateCreate2(params: { deployer: string; salt: string; initCode: string; abi?: InterfaceAbi }): Promise<VmCallResult> {
    const vm = await this.getVm();
    await vm.stateManager.checkpoint();
    try {
      const result = await vm.evm.runCall({
        caller: createAddressFromString(params.deployer),
        origin: createAddressFromString(this.accounts[0].address),
        salt: hexToBytes(params.salt as PrefixedHexString),
        data: hexToBytes(params.initCode as PrefixedHexString),
        gasLimit: BLOCK_GAS_LIMIT,
        block: createBlock(
          {
            header: {
              number: this.blockNumber + 1n,
              timestamp: BigInt(Math.floor(Date.now() / 1000)),
              gasLimit: BLOCK_GAS_LIMIT,
              baseFeePerGas: GAS_PRICE_WEI,
            },
          },
          { common: this.common, skipConsensusFormatValidation: true }
        ),
      });
      const returnData = toHex(result.execResult.returnValue);
      const failed = result.execResult.exceptionError !== undefined;
      return {
        success: !failed,
        returnData,
        gasUsed: result.execResult.executionGasUsed,
        error: failed
          ? result.execResult.exceptionError?.error === 'revert'
            ? decodeRevert(returnData, params.abi)
            : String(result.execResult.exceptionError?.error)
          : undefined,
      };
    } finally {
      await vm.stateManager.revert();
    }
  }

  /** Deploy compiled bytecode, ABI-encoding constructor arguments. */
  async deploy(params: {
    from: string;
    abi: InterfaceAbi;
    bytecode: string;
    args?: unknown[];
    value?: bigint;
    gasLimit?: bigint;
  }): Promise<VmTxResult> {
    const iface = new Interface(params.abi);
    const encodedArgs = iface.encodeDeploy(params.args ?? []);
    const data = params.bytecode + encodedArgs.slice(2);
    return this.sendTransaction({
      from: params.from,
      data,
      value: params.value,
      gasLimit: params.gasLimit,
      abi: params.abi,
    });
  }

  /** Call or send to a deployed contract function by name. */
  async invoke(params: {
    from: string;
    to: string;
    abi: InterfaceAbi;
    functionName: string;
    args?: unknown[];
    value?: bigint;
    gasLimit?: bigint;
    readOnly: boolean;
  }): Promise<{ result?: Result; tx?: VmTxResult; call?: VmCallResult; error?: string }> {
    const iface = new Interface(params.abi);
    const fragment = iface.getFunction(params.functionName);
    if (!fragment) return { error: `${params.functionName} is not in the contract ABI` };
    const data = iface.encodeFunctionData(fragment, params.args ?? []);

    if (params.readOnly) {
      const call = await this.call({ from: params.from, to: params.to, data, abi: params.abi });
      if (!call.success) return { call, error: call.error };
      return { call, result: iface.decodeFunctionResult(fragment, call.returnData) };
    }

    const tx = await this.sendTransaction({
      from: params.from,
      to: params.to,
      data,
      value: params.value,
      gasLimit: params.gasLimit,
      abi: params.abi,
    });
    if (!tx.success) return { tx, error: tx.error };
    const result =
      fragment.outputs.length > 0 && tx.returnData !== '0x'
        ? iface.decodeFunctionResult(fragment, tx.returnData)
        : undefined;
    return { tx, result };
  }
}
