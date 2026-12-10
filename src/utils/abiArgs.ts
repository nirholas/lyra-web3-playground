/**
 * Convert the text a learner types into a contract function's inputs into the
 * values ethers expects, and turn decoded results back into readable text.
 */

import { Interface, type InterfaceAbi } from 'ethers';
import type { AbiParameter } from '@/services/solidityCompiler';

export class AbiArgumentError extends Error {}

/** Parse one input box for a parameter of the given Solidity type. */
export function parseAbiArgument(param: Pick<AbiParameter, 'name' | 'type'>, raw: string): unknown {
  const text = raw.trim();
  const label = param.name || param.type;

  if (param.type.endsWith(']') || param.type.startsWith('tuple')) {
    if (text === '') {
      throw new AbiArgumentError(`${label} needs a JSON value, for example [] or ["0x...", 1]`);
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new AbiArgumentError(`${label} (${param.type}) must be valid JSON, for example [1, 2, 3]`);
    }
  }

  if (param.type === 'bool') {
    if (text === 'true' || text === '1') return true;
    if (text === 'false' || text === '0' || text === '') return false;
    throw new AbiArgumentError(`${label} must be true or false`);
  }

  if (/^u?int\d*$/.test(param.type)) {
    if (!/^-?\d+$/.test(text) && !/^0x[0-9a-fA-F]+$/.test(text)) {
      throw new AbiArgumentError(`${label} (${param.type}) must be a whole number`);
    }
    return BigInt(text);
  }

  if (param.type === 'address' && !/^0x[0-9a-fA-F]{40}$/.test(text)) {
    throw new AbiArgumentError(`${label} must be a 0x address with 40 hex characters`);
  }

  return text;
}

export function parseAbiArguments(
  params: ReadonlyArray<Pick<AbiParameter, 'name' | 'type'>>,
  values: Record<string, string>
): unknown[] {
  return params.map((param, i) => parseAbiArgument(param, values[param.name || `arg${i}`] ?? ''));
}

/** Make decoded values printable: bigints as decimal strings, nested results as arrays. */
export function toDisplayValue(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString();
  if (Array.isArray(value)) return Array.from(value, toDisplayValue);
  return value;
}

/** Format a decoded function result for the console. A single output is shown on its own. */
export function formatResult(values: ArrayLike<unknown> | undefined): string {
  if (!values || values.length === 0) return '';
  const plain = Array.from(values, toDisplayValue);
  return JSON.stringify(plain.length === 1 ? plain[0] : plain);
}

/**
 * 1-based line and column of a solc source location. solc counts UTF-8 bytes,
 * so offsets drift from string indexes after any non-ASCII character.
 */
export function positionOfByteOffset(source: string, byteOffset: number): { line: number; column: number } {
  const bytes = new TextEncoder().encode(source);
  const before = new TextDecoder().decode(bytes.slice(0, Math.max(0, Math.min(byteOffset, bytes.length))));
  const lines = before.split('\n');
  return { line: lines.length, column: lines[lines.length - 1].length + 1 };
}

const ERROR_STRING_SELECTOR = '0x08c379a0';
const PANIC_SELECTOR = '0x4e487b71';
const PANIC_REASONS: Record<number, string> = {
  0x01: 'assert(false)',
  0x11: 'arithmetic overflow or underflow',
  0x12: 'division or modulo by zero',
  0x21: 'invalid enum value',
  0x22: 'invalid storage byte array',
  0x31: 'pop() on an empty array',
  0x32: 'array index out of bounds',
  0x41: 'out of memory',
  0x51: 'call to an uninitialized function',
};

/**
 * Turn revert data into a readable message: `require` strings, panics and
 * custom errors declared in the ABI.
 */
export function decodeRevert(data: string, abi?: InterfaceAbi): string {
  if (!data || data === '0x') return 'reverted without a reason';
  const coder = new Interface(['error Error(string)', 'error Panic(uint256)']);
  try {
    if (data.startsWith(ERROR_STRING_SELECTOR)) {
      return `reverted: ${coder.decodeErrorResult('Error', data)[0]}`;
    }
    if (data.startsWith(PANIC_SELECTOR)) {
      const code = Number(coder.decodeErrorResult('Panic', data)[0]);
      return `panic: ${PANIC_REASONS[code] ?? `code 0x${code.toString(16)}`}`;
    }
    if (abi) {
      const parsed = new Interface(abi).parseError(data);
      if (parsed) {
        return `reverted with ${parsed.name}(${parsed.args.map(String).join(', ')})`;
      }
    }
  } catch {
    // Data that does not decode is reported raw below.
  }
  return `reverted with data ${data}`;
}
