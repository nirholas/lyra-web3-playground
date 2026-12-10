import { describe, expect, it } from 'vitest';
import { GAS_PATTERNS, scanGasPatterns } from '../src/components/Innovation/NeuralGasOracle';

const count = (source: string, id: string) => scanGasPatterns(source).find((h) => h.id === id)?.count ?? 0;

describe('Gas Pattern Scanner', () => {
  it('returns no hits for empty code', () => {
    expect(scanGasPatterns('')).toEqual([]);
  });

  it('describes every pattern it can report', () => {
    for (const p of GAS_PATTERNS) {
      expect(p.pattern.global).toBe(true);
      expect(p.name.length).toBeGreaterThan(0);
      expect(p.why.length).toBeGreaterThan(0);
      expect(p.advice.length).toBeGreaterThan(0);
    }
  });

  it('counts mappings, loops, external calls, revert strings and events', () => {
    const src = `
      contract Vault {
        mapping(address => uint256) public balances;
        mapping(address => bool) public frozen;
        event Paid(address to);
        function pay(address payable to, uint256[] memory ids) external {
          require(balances[msg.sender] > 0, "empty");
          for (uint256 i = 0; i < ids.length; i++) {}
          while (false) {}
          (bool ok, ) = to.call{value: 1}("");
          to.transfer(1);
          emit Paid(to);
        }
      }`;
    expect(count(src, 'mapping')).toBe(2);
    expect(count(src, 'loop')).toBe(2);
    expect(count(src, 'external-call')).toBe(2);
    expect(count(src, 'revert-string')).toBe(1);
    expect(count(src, 'event')).toBe(1);
  });

  it('ignores patterns that appear only in comments', () => {
    const src = `
      // for (uint i = 0; i < 10; i++) {}
      /* mapping(address => uint) old;
         to.call{value: 1}(""); */
      contract Empty {}`;
    expect(scanGasPatterns(src)).toEqual([]);
  });

  it('reports no gas numbers, only counts and advice', () => {
    const hits = scanGasPatterns('contract A { mapping(address => uint) m; }');
    expect(hits).toHaveLength(1);
    expect(Object.keys(hits[0]).sort()).toEqual(['advice', 'count', 'id', 'name', 'why']);
  });
});
