import { describe, expect, it, beforeEach } from 'vitest';
import {
  ContractGenerationError,
  GENERATE_ENDPOINT,
  formatErrorsForRepair,
  requestGeneratedContract,
} from '../src/services/contractGenerator';
import { clearIdeHandoff, handOffToIde, peekIdeHandoff } from '../src/utils/ideHandoff';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('requestGeneratedContract', () => {
  it('posts the request and returns the generated contract', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return json(200, { code: 'pragma solidity ^0.8.20;\ncontract A {}\n', contractName: 'A', model: 'm' });
    }) as typeof fetch;

    const result = await requestGeneratedContract({ prompt: 'A simple counter contract' }, { fetchImpl });
    expect(result.contractName).toBe('A');
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(GENERATE_ENDPOINT);
    expect(calls[0].init?.method).toBe('POST');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ prompt: 'A simple counter contract' });
  });

  it('surfaces the server error message with the status', async () => {
    const fetchImpl = (async () => json(429, { error: 'Too many generations in the last minute.' })) as typeof fetch;
    const error = await requestGeneratedContract({ prompt: 'A simple counter contract' }, { fetchImpl }).catch((e) => e);
    expect(error).toBeInstanceOf(ContractGenerationError);
    expect(error.message).toBe('Too many generations in the last minute.');
    expect(error.status).toBe(429);
  });

  it('explains a failure without a JSON body', async () => {
    const fetchImpl = (async () => new Response('<html>bad gateway</html>', { status: 502 })) as typeof fetch;
    const error = await requestGeneratedContract({ prompt: 'A simple counter contract' }, { fetchImpl }).catch((e) => e);
    expect(error.message).toMatch(/returned an error \(502\)/);
  });

  it('turns a network failure into a readable error', async () => {
    const fetchImpl = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;
    const error = await requestGeneratedContract({ prompt: 'A simple counter contract' }, { fetchImpl }).catch((e) => e);
    expect(error).toBeInstanceOf(ContractGenerationError);
    expect(error.status).toBe(0);
  });

  it('rethrows an abort so the caller can tell it apart from a failure', async () => {
    const fetchImpl = (async () => {
      throw new DOMException('aborted', 'AbortError');
    }) as typeof fetch;
    const error = await requestGeneratedContract({ prompt: 'A simple counter contract' }, { fetchImpl }).catch((e) => e);
    expect(error).toBeInstanceOf(DOMException);
    expect(error.name).toBe('AbortError');
  });

  it('rejects a success response with the wrong shape', async () => {
    const fetchImpl = (async () => json(200, { code: '' })) as typeof fetch;
    await expect(requestGeneratedContract({ prompt: 'A simple counter contract' }, { fetchImpl })).rejects.toThrow(
      /unexpected answer/
    );
  });
});

describe('formatErrorsForRepair', () => {
  it('prefers formatted messages and skips empty ones', () => {
    expect(
      formatErrorsForRepair([
        { message: 'short', formattedMessage: 'TypeError: long\n --> A.sol:3:5' },
        { message: 'plain error' },
        { message: '  ' },
      ])
    ).toBe('TypeError: long\n --> A.sol:3:5\n\nplain error');
  });
});

describe('IDE handoff', () => {
  beforeEach(() => clearIdeHandoff());

  it('round-trips a file and clears it', () => {
    expect(handOffToIde({ name: 'Vault.sol', content: 'contract Vault {}' })).toBe(true);
    expect(peekIdeHandoff()).toEqual({ name: 'Vault.sol', content: 'contract Vault {}' });
    clearIdeHandoff();
    expect(peekIdeHandoff()).toBeNull();
  });

  it('replaces an unsafe file name', () => {
    handOffToIde({ name: '../../etc/passwd', content: 'contract A {}' });
    expect(peekIdeHandoff()?.name).toBe('Contract.sol');
  });

  it('ignores empty or malformed entries', () => {
    sessionStorage.setItem('scp:ide-handoff', '{not json');
    expect(peekIdeHandoff()).toBeNull();
    handOffToIde({ name: 'A.sol', content: '   ' });
    expect(peekIdeHandoff()).toBeNull();
  });
});
