// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  GENERATION_MODEL,
  MAX_ERRORS_CHARS,
  MAX_PROMPT_CHARS,
  buildGenerateMessages,
  extractSolidity,
  generateContract,
  mainContractName,
  parseGenerateRequest,
  type GenerateEnv,
} from '../worker/generateContract';

const COUNTER = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title Counter
contract Counter {
    uint256 public count;
    function increment() external { count += 1; }
}`;

/** A Workers AI binding that answers with the given responses in order and records each call. */
function fakeAi(responses: unknown[]) {
  const calls: { model: string; input: Record<string, unknown> }[] = [];
  const env = {
    AI: {
      run: async (model: string, input: Record<string, unknown>) => {
        calls.push({ model, input });
        return { response: responses[calls.length - 1] };
      },
    },
  } as unknown as GenerateEnv;
  return { env, calls };
}

describe('parseGenerateRequest', () => {
  it('accepts a description and trims it', () => {
    expect(parseGenerateRequest({ prompt: '  An ERC20 token with a cap  ' })).toEqual({
      ok: true,
      value: { prompt: 'An ERC20 token with a cap' },
    });
  });

  it('rejects a missing, short or oversized description', () => {
    expect(parseGenerateRequest({}).ok).toBe(false);
    expect(parseGenerateRequest({ prompt: 'token' }).ok).toBe(false);
    expect(parseGenerateRequest({ prompt: 'x'.repeat(MAX_PROMPT_CHARS + 1) }).ok).toBe(false);
    expect(parseGenerateRequest(null).ok).toBe(false);
    expect(parseGenerateRequest(['An ERC20 token with a cap']).ok).toBe(false);
  });

  it('accepts a repair request and caps the error text', () => {
    const result = parseGenerateRequest({
      prompt: 'A simple counter contract',
      repair: { code: COUNTER, errors: 'e'.repeat(MAX_ERRORS_CHARS + 50) },
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.repair?.errors).toHaveLength(MAX_ERRORS_CHARS);
  });

  it('rejects a repair request without code or errors', () => {
    expect(parseGenerateRequest({ prompt: 'A simple counter contract', repair: { code: COUNTER } }).ok).toBe(false);
    expect(parseGenerateRequest({ prompt: 'A simple counter contract', repair: { errors: 'x' } }).ok).toBe(false);
    expect(parseGenerateRequest({ prompt: 'A simple counter contract', repair: 'fix it' }).ok).toBe(false);
  });
});

describe('extractSolidity', () => {
  it('reads a fenced solidity block and ignores prose around it', () => {
    const answer = `Here is your contract:\n\n\`\`\`solidity\n${COUNTER}\n\`\`\`\n\nDeploy it with Remix.`;
    expect(extractSolidity(answer)).toBe(`${COUNTER}\n`);
  });

  it('prefers the solidity block over another fenced block', () => {
    const answer = `\`\`\`bash\nnpm i @openzeppelin/contracts\n\`\`\`\n\`\`\`sol\n${COUNTER}\n\`\`\``;
    expect(extractSolidity(answer)).toBe(`${COUNTER}\n`);
  });

  it('reads an unfenced answer from the license line', () => {
    expect(extractSolidity(`Sure.\n${COUNTER}`)).toBe(`${COUNTER}\n`);
  });

  it('returns null for prose or a non-string response', () => {
    expect(extractSolidity('I cannot help with that.')).toBeNull();
    expect(extractSolidity({ code: COUNTER })).toBeNull();
    expect(extractSolidity('```solidity\nfunction f() {}\n```')).toBeNull();
  });
});

describe('mainContractName', () => {
  it('returns the last concrete contract and skips abstract ones and comments', () => {
    const code = `${COUNTER}\n// contract Commented {}\nabstract contract Base {}\ncontract Vault is Base {}\n/* contract Hidden {} */`;
    expect(mainContractName(code)).toBe('Vault');
  });

  it('returns null when there is no concrete contract', () => {
    expect(mainContractName('pragma solidity ^0.8.20;\nlibrary MathLib {}')).toBeNull();
  });
});

describe('buildGenerateMessages', () => {
  it('sends the previous code and compiler errors on a repair', () => {
    const messages = buildGenerateMessages({
      prompt: 'A simple counter contract',
      repair: { code: COUNTER, errors: 'Main.sol:3:1: ParserError' },
    });
    expect(messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(messages[2].content).toContain('contract Counter');
    expect(messages[3].content).toContain('Main.sol:3:1: ParserError');
  });
});

describe('generateContract', () => {
  it('returns the extracted code and main contract name', async () => {
    const { env, calls } = fakeAi([`\`\`\`solidity\n${COUNTER}\n\`\`\``]);
    const outcome = await generateContract(env, { prompt: 'A simple counter contract' });
    expect(outcome).toEqual({
      status: 200,
      body: { code: `${COUNTER}\n`, contractName: 'Counter', model: GENERATION_MODEL },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].model).toBe(GENERATION_MODEL);
  });

  it('retries once when the first answer is not code', async () => {
    const { env, calls } = fakeAi(['Let me think about that.', `\`\`\`solidity\n${COUNTER}\n\`\`\``]);
    const outcome = await generateContract(env, { prompt: 'A simple counter contract' });
    expect(outcome.status).toBe(200);
    expect(calls).toHaveLength(2);
  });

  it('gives up with a 502 after two answers without code', async () => {
    const { env } = fakeAi(['No.', 'Still no.']);
    const outcome = await generateContract(env, { prompt: 'A simple counter contract' });
    expect(outcome.status).toBe(502);
  });
});
