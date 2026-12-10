/**
 * Solidity contract generation for the Smart Contract Playground.
 *
 * Turns a plain-language description into one complete Solidity source file
 * on Cloudflare Workers AI. The browser compiles the answer with the real solc
 * compiler; when that fails it sends the compiler errors back here as a
 * `repair` request, and the model returns a corrected file.
 */

import { mainContractName } from '../src/utils/solidityText';

export { mainContractName };

export const GENERATION_MODEL = '@cf/qwen/qwen2.5-coder-32b-instruct';

export const MIN_PROMPT_CHARS = 10;
export const MAX_PROMPT_CHARS = 2_000;
export const MAX_CODE_CHARS = 60_000;
export const MAX_ERRORS_CHARS = 8_000;

export interface GenerateRequest {
  prompt: string;
  /** A previous answer that did not compile, with the compiler's errors. */
  repair?: { code: string; errors: string };
}

export type GenerateParseResult =
  | { ok: true; value: GenerateRequest }
  | { ok: false; error: string };

export function parseGenerateRequest(body: unknown): GenerateParseResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Request body must be a JSON object' };
  }
  const { prompt, repair } = body as Record<string, unknown>;

  if (typeof prompt !== 'string') {
    return { ok: false, error: 'prompt must be a string describing the contract' };
  }
  const trimmed = prompt.trim();
  if (trimmed.length < MIN_PROMPT_CHARS) {
    return { ok: false, error: `Describe the contract in at least ${MIN_PROMPT_CHARS} characters` };
  }
  if (trimmed.length > MAX_PROMPT_CHARS) {
    return { ok: false, error: `Keep the description under ${MAX_PROMPT_CHARS} characters` };
  }

  if (repair === undefined) {
    return { ok: true, value: { prompt: trimmed } };
  }
  if (!repair || typeof repair !== 'object' || Array.isArray(repair)) {
    return { ok: false, error: 'repair must be an object with code and errors' };
  }
  const { code, errors } = repair as Record<string, unknown>;
  if (typeof code !== 'string' || code.trim() === '') {
    return { ok: false, error: 'repair.code must be the Solidity source that failed to compile' };
  }
  if (code.length > MAX_CODE_CHARS) {
    return { ok: false, error: `repair.code may be at most ${MAX_CODE_CHARS} characters` };
  }
  if (typeof errors !== 'string' || errors.trim() === '') {
    return { ok: false, error: 'repair.errors must list the compiler errors' };
  }

  return {
    ok: true,
    value: {
      prompt: trimmed,
      repair: { code, errors: errors.slice(0, MAX_ERRORS_CHARS) },
    },
  };
}

const SYSTEM_PROMPT = [
  'You are a senior Solidity engineer. You write one complete Solidity source file that compiles on the first try.',
  '',
  'Rules for every answer:',
  '1. The first line is `// SPDX-License-Identifier: MIT`, followed by `pragma solidity ^0.8.20;`.',
  '2. The only imports allowed are OpenZeppelin Contracts 4.9 paths, for example',
  '   "@openzeppelin/contracts/token/ERC20/ERC20.sol", "@openzeppelin/contracts/access/Ownable.sol",',
  '   "@openzeppelin/contracts/security/ReentrancyGuard.sol", "@openzeppelin/contracts/security/Pausable.sol".',
  '   In version 4.9 the Ownable constructor takes no arguments, and Pausable and ReentrancyGuard live under security/.',
  '   Write everything else yourself. Never import any other package or a relative path.',
  '3. Put the main deployable contract last in the file. Prefer a constructor without parameters;',
  '   if configuration is essential, use a few parameters of simple types (address, uint256, string, bool).',
  '4. Write the real implementation: no placeholders, no TODO comments, no functions left empty on purpose.',
  '5. Follow current best practice: checks-effects-interactions, custom errors or clear require messages,',
  '   events for every state change, and NatSpec comments on the contract and public functions.',
  '   Send ETH with `(bool ok, ) = to.call{value: amount}("");` and check `ok`: `transfer` and `send` are deprecated.',
  '6. Reply with the source file in a single ```solidity code block and nothing else.',
].join('\n');

export function buildGenerateMessages(req: GenerateRequest) {
  const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: `Write a Solidity smart contract for this request:\n\n${req.prompt}` },
  ];
  if (req.repair) {
    messages.push(
      { role: 'assistant', content: '```solidity\n' + req.repair.code + '\n```' },
      {
        role: 'user',
        content: [
          'The Solidity compiler rejected that file with these errors:',
          '',
          req.repair.errors,
          '',
          'Return the complete corrected file, keeping the same behavior, in a single ```solidity code block.',
        ].join('\n'),
      }
    );
  }
  return messages;
}

const FENCE = /```[ \t]*([\w-]*)[ \t]*\r?\n([\s\S]*?)```/g;

/** True when `code` looks like a Solidity file with at least one contract. */
function looksLikeSolidity(code: string): boolean {
  return /\bpragma\s+solidity\b/.test(code) && /\b(contract|library)\s+[A-Za-z_]\w*/.test(code);
}

/**
 * Pull the Solidity source out of a model answer. Prefers a fenced block
 * marked solidity, then any fenced block, then an unfenced answer that starts
 * at the license line or the pragma. Returns null when nothing looks like a
 * Solidity file.
 */
export function extractSolidity(output: unknown): string | null {
  if (typeof output !== 'string') return null;
  const blocks = [...output.matchAll(FENCE)].map((match) => ({
    lang: match[1].toLowerCase(),
    code: match[2].trim(),
  }));
  const ordered = [
    ...blocks.filter((block) => block.lang === 'solidity' || block.lang === 'sol'),
    ...blocks.filter((block) => block.lang !== 'solidity' && block.lang !== 'sol'),
  ];
  for (const block of ordered) {
    if (looksLikeSolidity(block.code)) return block.code + '\n';
  }

  const start = output.search(/\/\/\s*SPDX-License-Identifier|pragma\s+solidity/);
  if (start === -1) return null;
  const unfenced = output.slice(start).replace(/```\s*$/, '').trim();
  return looksLikeSolidity(unfenced) ? unfenced + '\n' : null;
}

export interface GenerateEnv {
  AI: Ai;
}

export type GenerateOutcome =
  | { status: 200; body: { code: string; contractName: string | null; model: string } }
  | { status: 502; body: { error: string } };

export async function generateContract(env: GenerateEnv, req: GenerateRequest): Promise<GenerateOutcome> {
  // One retry covers the occasional answer that is prose instead of code.
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = (await env.AI.run(GENERATION_MODEL, {
      messages: buildGenerateMessages(req),
      temperature: attempt === 0 ? 0.2 : 0.4,
      max_tokens: 4096,
    })) as { response?: unknown };

    const code = extractSolidity(result?.response);
    if (code) {
      return {
        status: 200,
        body: { code, contractName: mainContractName(code), model: GENERATION_MODEL },
      };
    }
  }
  return {
    status: 502,
    body: { error: 'The model did not return a Solidity contract. Try rephrasing the description.' },
  };
}
