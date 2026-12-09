import { describe, expect, it } from 'vitest';
import { getErrorCode, getErrorMessage } from './errors';

describe('getErrorMessage', () => {
  it('reads the message of an Error', () => {
    expect(getErrorMessage(new Error('boom'))).toBe('boom');
  });

  it('reads the message of a plain error object such as a Supabase error', () => {
    expect(getErrorMessage({ message: 'row not found', code: 'PGRST116' })).toBe('row not found');
  });

  it('accepts a thrown string', () => {
    expect(getErrorMessage('nope')).toBe('nope');
  });

  it('uses the fallback for empty or unrecognised values', () => {
    expect(getErrorMessage(new Error(''), 'Failed')).toBe('Failed');
    expect(getErrorMessage(null, 'Failed')).toBe('Failed');
    expect(getErrorMessage(42)).toBe('Unknown error');
  });
});

describe('getErrorCode', () => {
  it('returns numeric and string codes', () => {
    expect(getErrorCode({ code: 4001 })).toBe(4001);
    expect(getErrorCode({ code: 'ACTION_REJECTED' })).toBe('ACTION_REJECTED');
  });

  it('returns undefined when there is no usable code', () => {
    expect(getErrorCode(new Error('x'))).toBeUndefined();
    expect(getErrorCode({ code: {} })).toBeUndefined();
    expect(getErrorCode(undefined)).toBeUndefined();
  });
});
