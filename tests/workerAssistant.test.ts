// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  ASSISTANT_MODEL,
  MAX_FILE_CHARS,
  MAX_MESSAGES,
  buildAssistantMessages,
  parseAssistantRequest,
  runAssistant,
  type AssistantEnv,
} from '../worker/assistant';

describe('parseAssistantRequest', () => {
  it('accepts a conversation with context', () => {
    const parsed = parseAssistantRequest({
      messages: [{ role: 'user', content: 'Why does this revert?' }],
      project: 'nirholas/anti-snipe-ramp',
      file: { path: 'src/Hook.sol', content: 'contract A {}' },
      errors: 'TypeError: x',
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.file?.path).toBe('src/Hook.sol');
      expect(parsed.value.errors).toBe('TypeError: x');
    }
  });

  it('rejects bad shapes and a conversation that does not end with the user', () => {
    expect(parseAssistantRequest(null).ok).toBe(false);
    expect(parseAssistantRequest({ messages: [] }).ok).toBe(false);
    expect(parseAssistantRequest({ messages: [{ role: 'system', content: 'x' }] }).ok).toBe(false);
    expect(parseAssistantRequest({ messages: [{ role: 'assistant', content: 'x' }] }).ok).toBe(false);
  });

  it('keeps only the most recent messages and caps the file', () => {
    const messages = Array.from({ length: MAX_MESSAGES + 4 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `m${i}`,
    }));
    messages.push({ role: 'user', content: 'last' });
    const parsed = parseAssistantRequest({ messages, file: { path: 'a.sol', content: 'x'.repeat(MAX_FILE_CHARS + 10) } });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.messages).toHaveLength(MAX_MESSAGES);
      expect(parsed.value.messages.at(-1)?.content).toBe('last');
      expect(parsed.value.file?.content.length).toBe(MAX_FILE_CHARS);
    }
  });
});

describe('buildAssistantMessages', () => {
  it('puts the open file and errors ahead of the conversation', () => {
    const msgs = buildAssistantMessages({
      messages: [{ role: 'user', content: 'help' }],
      file: { path: 'src/A.sol', content: 'contract A {}' },
      errors: 'ParserError',
    });
    expect(msgs[0].role).toBe('system');
    expect(msgs[1].content).toContain('src/A.sol');
    expect(msgs[1].content).toContain('ParserError');
    expect(msgs.at(-1)).toEqual({ role: 'user', content: 'help' });
  });
});

describe('runAssistant', () => {
  it('streams from the coder model', async () => {
    const calls: { model: string; input: Record<string, unknown> }[] = [];
    const stream = new ReadableStream();
    const env = {
      AI: {
        run: async (model: string, input: Record<string, unknown>) => {
          calls.push({ model, input });
          return stream;
        },
      },
    } as unknown as AssistantEnv;
    const out = await runAssistant(env, { messages: [{ role: 'user', content: 'hi' }] });
    expect(out).toBe(stream);
    expect(calls[0].model).toBe(ASSISTANT_MODEL);
    expect(calls[0].input.stream).toBe(true);
  });
});
