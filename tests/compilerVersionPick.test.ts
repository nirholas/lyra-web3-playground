import { describe, expect, it } from 'vitest';
import { pickVersionForSources } from '../src/services/solidityCompiler';

const releases = ['0.8.20', '0.8.24', '0.8.26', '0.8.28', '0.8.30'];

describe('pickVersionForSources', () => {
  it('keeps the configured version when every pragma accepts it', () => {
    const sources = { 'A.sol': 'pragma solidity ^0.8.20;', 'B.sol': 'pragma solidity >=0.8.0;' };
    expect(pickVersionForSources(sources, releases, '0.8.24')).toBe('0.8.24');
  });

  it('moves to the newest release every pragma accepts when the configured one is rejected', () => {
    const sources = { 'A.sol': 'pragma solidity ^0.8.28;', 'B.sol': 'pragma solidity >=0.8.0 <0.8.29;' };
    expect(pickVersionForSources(sources, releases, '0.8.26')).toBe('0.8.28');
    expect(pickVersionForSources(sources, releases, null)).toBe('0.8.28');
  });

  it('honours exact pins and ignores files without a pragma', () => {
    const sources = { 'A.sol': 'pragma solidity 0.8.26;', 'B.sol': 'contract B {}' };
    expect(pickVersionForSources(sources, releases, null)).toBe('0.8.26');
  });

  it('returns null when the pragmas cannot all be met', () => {
    const sources = { 'A.sol': 'pragma solidity 0.8.20;', 'B.sol': 'pragma solidity ^0.8.28;' };
    expect(pickVersionForSources(sources, releases, null)).toBeNull();
  });
});
