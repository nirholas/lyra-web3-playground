import { describe, expect, it } from 'vitest';
import {
  packageImportUrl,
  pickCompilerVersion,
  pragmaRange,
  resolveImportPath,
  satisfiesPragma,
} from '../src/services/solidityCompiler';

describe('resolveImportPath', () => {
  it('resolves relative imports against the importing file, as solc does', () => {
    expect(
      resolveImportPath('@openzeppelin/contracts/token/ERC20/ERC20.sol', './IERC20.sol')
    ).toBe('@openzeppelin/contracts/token/ERC20/IERC20.sol');
    expect(
      resolveImportPath('@openzeppelin/contracts/token/ERC20/ERC20.sol', '../../utils/Context.sol')
    ).toBe('@openzeppelin/contracts/utils/Context.sol');
    expect(resolveImportPath('Vault.sol', './Token.sol')).toBe('Token.sol');
  });

  it('leaves package and URL imports as written', () => {
    expect(resolveImportPath('Vault.sol', '@openzeppelin/contracts/access/Ownable.sol')).toBe(
      '@openzeppelin/contracts/access/Ownable.sol'
    );
  });
});

describe('packageImportUrl', () => {
  it('serves OpenZeppelin 4.9 by default, which the templates target', () => {
    expect(packageImportUrl('@openzeppelin/contracts/security/ReentrancyGuard.sol')).toBe(
      'https://cdn.jsdelivr.net/npm/@openzeppelin/contracts@4.9.6/security/ReentrancyGuard.sol'
    );
  });

  it('honours a pinned version, including in nested relative imports', () => {
    const unit = '@openzeppelin/contracts@5.1.0/token/ERC20/ERC20.sol';
    expect(packageImportUrl(resolveImportPath(unit, './IERC20.sol'))).toBe(
      'https://cdn.jsdelivr.net/npm/@openzeppelin/contracts@5.1.0/token/ERC20/IERC20.sol'
    );
  });

  it('does not confuse the upgradeable package with the base package', () => {
    expect(packageImportUrl('@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol')).toBe(
      'https://cdn.jsdelivr.net/npm/@openzeppelin/contracts-upgradeable@4.9.6/proxy/utils/Initializable.sol'
    );
    expect(packageImportUrl('hardhat/console.sol')).toBeNull();
  });
});

describe('pragma handling', () => {
  const releases = ['0.6.12', '0.7.6', '0.8.0', '0.8.19', '0.8.20', '0.8.24', '0.8.9'];

  it('reads the pragma, ignoring comments', () => {
    expect(pragmaRange('// pragma solidity 0.4.0;\npragma solidity >=0.7.0 <0.9.0;')).toBe('>=0.7.0 <0.9.0');
    expect(pragmaRange('contract A {}')).toBeNull();
  });

  it('matches caret, tilde, comparison and exact ranges', () => {
    expect(satisfiesPragma('0.8.24', '^0.8.0')).toBe(true);
    expect(satisfiesPragma('0.9.0', '^0.8.0')).toBe(false);
    expect(satisfiesPragma('0.8.24', '~0.8.20')).toBe(true);
    expect(satisfiesPragma('0.8.19', '>= 0.8.20')).toBe(false);
    expect(satisfiesPragma('0.7.6', '>=0.6.0 <0.8.0')).toBe(true);
    expect(satisfiesPragma('0.6.12', '0.6.12')).toBe(true);
    expect(satisfiesPragma('0.7.6', '^0.6.0 || ^0.7.0')).toBe(true);
  });

  it('picks the newest release that satisfies the pragma, not its minimum', () => {
    expect(pickCompilerVersion('^0.8.0', releases)).toBe('0.8.24');
    expect(pickCompilerVersion('>=0.6.0 <0.8.0', releases)).toBe('0.7.6');
    expect(pickCompilerVersion('^0.5.0', releases)).toBeNull();
  });
});
