import { afterEach, describe, expect, it, vi } from 'vitest';
import { diffStats, extractSolidityBlock, lineDiff, parseSseBuffer, streamAssistant } from '../src/studio/lib/assistantClient';

describe('parseSseBuffer', () => {
  it('reads complete events and keeps the partial one', () => {
    const buf = 'data: {"response":"Hel"}\n\ndata: {"response":"lo"}\n\ndata: {"respo';
    const r = parseSseBuffer(buf);
    expect(r.tokens).toEqual(['Hel', 'lo']);
    expect(r.done).toBe(false);
    expect(r.rest).toBe('data: {"respo');
  });

  it('stops at [DONE] and tolerates CRLF and usage events', () => {
    const r = parseSseBuffer('data: {"response":"x"}\r\n\r\ndata: {"response":"","usage":{}}\r\n\r\ndata: [DONE]\r\n\r\n');
    expect(r.tokens).toEqual(['x']);
    expect(r.done).toBe(true);
  });
});

describe('extractSolidityBlock', () => {
  it('returns the last fenced solidity block', () => {
    const text = 'Cause.\n```solidity\ncontract A {}\n```\nThen:\n```sol\ncontract B {}\n```';
    expect(extractSolidityBlock(text)).toBe('contract B {}\n');
    expect(extractSolidityBlock('no code here')).toBeNull();
    expect(extractSolidityBlock('```solidity\nunfinished')).toBeNull();
  });
});

describe('lineDiff', () => {
  it('marks added and removed lines around common ones', () => {
    const diff = lineDiff('a\nb\nc', 'a\nB\nc\nd');
    expect(diff).toEqual([
      { type: 'same', text: 'a' },
      { type: 'del', text: 'b' },
      { type: 'add', text: 'B' },
      { type: 'same', text: 'c' },
      { type: 'add', text: 'd' },
    ]);
    expect(diffStats(diff)).toEqual({ added: 2, removed: 1 });
  });
});

describe('streamAssistant', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads the stream to its end after [DONE] instead of cancelling it, so the request completes cleanly', async () => {
    const chunks = ['data: {"response":"Hel"}\n\n', 'data: {"response":"lo"}\n\ndata: [DONE]\n\n', 'data: {"response":"ignored"}\n\n'];
    let cancelled = false;
    let pulledToEnd = false;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        const next = chunks.shift();
        if (next === undefined) {
          pulledToEnd = true;
          controller.close();
        } else controller.enqueue(new TextEncoder().encode(next));
      },
      cancel() {
        cancelled = true;
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })));
    const tokens: string[] = [];
    await streamAssistant({ messages: [{ role: 'user', content: 'hi' }] }, (t) => tokens.push(t));
    expect(tokens.join('')).toBe('Hello');
    expect(cancelled).toBe(false);
    expect(pulledToEnd).toBe(true);
  });
});
