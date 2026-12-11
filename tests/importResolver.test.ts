import { describe, expect, it } from 'vitest';
import {
  applyRemappings,
  buildResolution,
  findImports,
  locateUnit,
  parseRemapping,
  resolveUnitName,
  type ProjectSourceInfo,
} from '../src/studio/lib/importResolver';

const project: ProjectSourceInfo = {
  repo: 'nirholas/example-hook',
  sha: 'aaaa',
  root: 'contracts',
  remappings: ['v4-core/=lib/v4-core/src/', '@openzeppelin/contracts/=lib/openzeppelin-contracts/contracts/'],
  mounts: {
    'lib/v4-core': 'Uniswap/v4-core@bbbb',
    'lib/openzeppelin-contracts': 'OpenZeppelin/openzeppelin-contracts@cccc',
    'lib/vendored': 'self:contracts/lib/vendored',
  },
  files: [{ path: 'src/Hook.sol' }],
};

const dependencies = {
  'Uniswap/v4-core@bbbb': {
    repo: 'Uniswap/v4-core',
    sha: 'bbbb',
    remappings: ['solmate/=lib/solmate/', 'v4-core/=lib/should-not-win/'],
    mounts: { 'lib/solmate': 'transmissions11/solmate@dddd' },
  },
  'transmissions11/solmate@dddd': { repo: 'transmissions11/solmate', sha: 'dddd', remappings: [], mounts: {} },
  'OpenZeppelin/openzeppelin-contracts@cccc': {
    repo: 'OpenZeppelin/openzeppelin-contracts',
    sha: 'cccc',
    remappings: [],
    mounts: {},
  },
};

describe('parseRemapping', () => {
  it('reads plain and context remappings', () => {
    expect(parseRemapping('a/=lib/a/')).toEqual({ context: '', prefix: 'a/', target: 'lib/a/' });
    expect(parseRemapping('lib/x/:a/=lib/x/lib/a/')).toEqual({ context: 'lib/x/', prefix: 'a/', target: 'lib/x/lib/a/' });
    expect(parseRemapping('nonsense')).toBeNull();
  });
});

describe('applyRemappings', () => {
  it('prefers the longest context, then the longest prefix', () => {
    const rs = ['a/=one/', 'a/b/=two/', 'lib/x/:a/=three/'].map((line) => {
      const r = parseRemapping(line);
      if (!r) throw new Error(`unparsed remapping ${line}`);
      return r;
    });
    expect(applyRemappings('src/A.sol', 'a/b/C.sol', rs)).toBe('two/C.sol');
    expect(applyRemappings('lib/x/Y.sol', 'a/b/C.sol', rs)).toBe('three/b/C.sol');
    expect(applyRemappings('src/A.sol', 'z/C.sol', rs)).toBe('z/C.sol');
  });
});

describe('resolveUnitName', () => {
  it('resolves relative imports before remapping', () => {
    expect(resolveUnitName('lib/v4-core/src/PoolManager.sol', './types/PoolKey.sol', [])).toBe(
      'lib/v4-core/src/types/PoolKey.sol'
    );
  });
});

describe('buildResolution and locateUnit', () => {
  const { mounts, remappings } = buildResolution(project, dependencies);
  const files = new Set(project.files.map((f) => f.path));

  it('mounts nested submodules and adds only uncovered dependency remappings', () => {
    expect(mounts.map((m) => m.prefix)).toContain('lib/v4-core/lib/solmate');
    const solmate = remappings.find((r) => r.prefix === 'solmate/');
    expect(solmate).toEqual({ context: 'lib/v4-core/', prefix: 'solmate/', target: 'lib/v4-core/lib/solmate/' });
    expect(remappings.filter((r) => r.prefix === 'v4-core/')).toHaveLength(1);
  });

  it('turns unit names into pinned raw URLs', () => {
    const unit = resolveUnitName('src/Hook.sol', 'v4-core/types/PoolKey.sol', remappings);
    expect(locateUnit(unit, project, mounts, files)).toBe(
      'https://raw.githubusercontent.com/Uniswap/v4-core/bbbb/src/types/PoolKey.sol'
    );
    const nested = resolveUnitName('lib/v4-core/src/X.sol', 'solmate/src/tokens/ERC20.sol', remappings);
    expect(locateUnit(nested, project, mounts, files)).toBe(
      'https://raw.githubusercontent.com/transmissions11/solmate/dddd/src/tokens/ERC20.sol'
    );
    expect(locateUnit('src/Hook.sol', project, mounts, files)).toBe(
      'https://raw.githubusercontent.com/nirholas/example-hook/aaaa/contracts/src/Hook.sol'
    );
    expect(locateUnit('lib/vendored/Test.sol', project, mounts, files)).toBe(
      'https://raw.githubusercontent.com/nirholas/example-hook/aaaa/contracts/lib/vendored/Test.sol'
    );
  });
});

describe('soldeer dependencies', () => {
  it('maps dependencies/<name>-<version>/ onto the published package at that version', () => {
    expect(locateUnit('dependencies/@openzeppelin-contracts-5.4.0/token/ERC20/IERC20.sol', project, [], new Set())).toBe(
      'https://cdn.jsdelivr.net/npm/@openzeppelin/contracts@5.4.0/token/ERC20/IERC20.sol'
    );
    expect(
      locateUnit('dependencies/@openzeppelin-contracts-upgradeable-5.1.0/proxy/utils/Initializable.sol', project, [], new Set())
    ).toBe('https://cdn.jsdelivr.net/npm/@openzeppelin/contracts-upgradeable@5.1.0/proxy/utils/Initializable.sol');
    expect(locateUnit('dependencies/forge-std-1.10.0/src/Test.sol', project, [], new Set())).toBe(
      'https://raw.githubusercontent.com/foundry-rs/forge-std/v1.10.0/src/Test.sol'
    );
  });
});

describe('findImports', () => {
  it('reads every import form and skips commented ones', () => {
    const src = [
      'import "./A.sol";',
      "import {B, C} from '../B.sol';",
      'import * as D from "d/D.sol";',
      'import "e/E.sol" as E;',
      '// import "ignored.sol";',
      '/* import "also-ignored.sol"; */',
    ].join('\n');
    expect(findImports(src)).toEqual(['./A.sol', '../B.sol', 'd/D.sol', 'e/E.sol']);
  });
});
