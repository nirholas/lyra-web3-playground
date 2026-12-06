// @vitest-environment node
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { chain } from 'stream-chain';
import { parser } from 'stream-json';
import { streamArray } from 'stream-json/streamers/StreamArray';

type Assembler = { current: unknown[] };

function lastElement(asm: Assembler): unknown {
  return asm.current[asm.current.length - 1];
}

function collect(json: string, objectFilter: (asm: Assembler) => boolean | undefined): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const values: unknown[] = [];
    chain([Readable.from([json]), parser(), streamArray({ objectFilter })])
      .on('data', (item: { value: unknown }) => values.push(item.value))
      .on('end', () => resolve(values))
      .on('error', reject);
  });
}

// The vendored StreamBase used to switch to accept/reject mode even when the
// filtered element completed in the same token, so the next element skipped
// the filter and was swallowed or passed through unchecked.
describe('vendored stream-json objectFilter', () => {
  it('filters every primitive element independently', async () => {
    const even = await collect('[1,2,3,4,5,6]', (asm) => {
      const value = lastElement(asm);
      return typeof value === 'number' ? value % 2 === 0 : undefined;
    });
    expect(even).toEqual([2, 4, 6]);
  });

  it('filters every object element independently', async () => {
    const kept = await collect('[{"k":1},{"k":2},{"k":3},{"k":4}]', (asm) => {
      const value = lastElement(asm) as { k?: number } | undefined;
      return value && typeof value === 'object' && typeof value.k === 'number' ? value.k % 2 === 0 : undefined;
    });
    expect(kept).toEqual([{ k: 2 }, { k: 4 }]);
  });
});
