import { describe, expect, it } from 'vitest';
import {
  AbiArgumentError,
  decodeRevert,
  formatResult,
  positionOfByteOffset,
  parseAbiArgument,
  parseAbiArguments,
} from '../src/utils/abiArgs';

describe('parseAbiArgument', () => {
  it('parses integers as bigint', () => {
    expect(parseAbiArgument({ name: 'amount', type: 'uint256' }, ' 42 ')).toBe(42n);
    expect(parseAbiArgument({ name: 'delta', type: 'int8' }, '-3')).toBe(-3n);
    expect(parseAbiArgument({ name: 'mask', type: 'uint256' }, '0xff')).toBe(255n);
  });

  it('rejects non-numeric integers with the parameter name', () => {
    expect(() => parseAbiArgument({ name: 'amount', type: 'uint256' }, '1.5')).toThrow(
      new AbiArgumentError('amount (uint256) must be a whole number')
    );
  });

  it('parses booleans', () => {
    expect(parseAbiArgument({ name: 'flag', type: 'bool' }, 'true')).toBe(true);
    expect(parseAbiArgument({ name: 'flag', type: 'bool' }, 'false')).toBe(false);
    expect(() => parseAbiArgument({ name: 'flag', type: 'bool' }, 'yes')).toThrow(AbiArgumentError);
  });

  it('parses arrays and tuples as JSON', () => {
    expect(parseAbiArgument({ name: 'ids', type: 'uint256[]' }, '[1, 2]')).toEqual([1, 2]);
    expect(() => parseAbiArgument({ name: 'ids', type: 'uint256[]' }, '1, 2')).toThrow(AbiArgumentError);
  });

  it('validates addresses', () => {
    const addr = '0x' + 'a'.repeat(40);
    expect(parseAbiArgument({ name: 'to', type: 'address' }, addr)).toBe(addr);
    expect(() => parseAbiArgument({ name: 'to', type: 'address' }, '0x123')).toThrow(AbiArgumentError);
  });

  it('passes strings through', () => {
    expect(parseAbiArgument({ name: 'label', type: 'string' }, 'hello')).toBe('hello');
  });
});

describe('parseAbiArguments', () => {
  it('reads values by parameter name, and by position for unnamed parameters', () => {
    const params = [
      { name: 'to', type: 'address' },
      { name: '', type: 'uint256' },
    ];
    const to = '0x' + 'b'.repeat(40);
    expect(parseAbiArguments(params, { to, arg1: '7' })).toEqual([to, 7n]);
  });
});

describe('formatResult', () => {
  it('shows a single output on its own and bigints as decimals', () => {
    expect(formatResult([5n])).toBe('"5"');
    expect(formatResult([1n, true, ['0xab', 2n]])).toBe('["1",true,["0xab","2"]]');
    expect(formatResult([])).toBe('');
  });
});

describe('positionOfByteOffset', () => {
  it('counts lines and columns from 1', () => {
    expect(positionOfByteOffset('a\nb\nc', 0)).toEqual({ line: 1, column: 1 });
    expect(positionOfByteOffset('a\nb\nc', 4)).toEqual({ line: 3, column: 1 });
  });

  it('counts UTF-8 bytes the way solc does', () => {
    // "// " is 3 bytes, "═" is 3 and the newline 1, so line 2 starts at byte 7
    // and "x" sits at byte 9. A string index would put it at 7.
    const source = '// ═\n  x';
    expect(positionOfByteOffset(source, 9)).toEqual({ line: 2, column: 3 });
  });
});

describe('decodeRevert', () => {
  it('decodes require strings and panics', () => {
    const errorString =
      '0x08c379a0' +
      '0000000000000000000000000000000000000000000000000000000000000020' +
      '0000000000000000000000000000000000000000000000000000000000000002' +
      '6869000000000000000000000000000000000000000000000000000000000000';
    expect(decodeRevert(errorString)).toBe('reverted: hi');
    expect(decodeRevert('0x4e487b71' + '11'.padStart(64, '0'))).toBe('panic: arithmetic overflow or underflow');
  });
});
