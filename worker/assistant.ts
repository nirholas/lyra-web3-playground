/**
 * The workspace assistant: answers questions about the project that is open,
 * reading the open file and the last compile errors. It proposes code; the
 * browser shows it as a change the user applies with a click, so nothing is
 * written to a project by the model itself.
 */

export const ASSISTANT_MODEL = '@cf/qwen/qwen2.5-coder-32b-instruct';

export const MAX_MESSAGES = 16;
export const MAX_MESSAGE_CHARS = 4_000;
export const MAX_FILE_CHARS = 24_000;
export const MAX_ERRORS_CHARS = 6_000;

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantRequest {
  messages: AssistantMessage[];
  project?: string;
  file?: { path: string; content: string };
  errors?: string;
  /** What the user is doing: a tutorial step, a deploy, or plain editing. */
  mode?: string;
}

export interface AssistantEnv {
  AI: Ai;
}

export type AssistantParseResult = { ok: true; value: AssistantRequest } | { ok: false; error: string };

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

export function parseAssistantRequest(body: unknown): AssistantParseResult {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Send a JSON object.' };
  const b = body as Record<string, unknown>;
  if (!Array.isArray(b.messages) || b.messages.length === 0) {
    return { ok: false, error: 'messages must be a non-empty array.' };
  }
  const messages: AssistantMessage[] = [];
  for (const raw of b.messages.slice(-MAX_MESSAGES)) {
    const m = raw as Record<string, unknown>;
    if ((m?.role !== 'user' && m?.role !== 'assistant') || !isString(m.content) || !m.content.trim()) {
      return { ok: false, error: 'Each message needs a role of user or assistant and some content.' };
    }
    messages.push({ role: m.role, content: m.content.slice(0, MAX_MESSAGE_CHARS) });
  }
  if (messages[messages.length - 1].role !== 'user') {
    return { ok: false, error: 'The last message must come from the user.' };
  }
  const value: AssistantRequest = { messages };
  if (isString(b.project)) value.project = b.project.slice(0, 200);
  if (isString(b.mode)) value.mode = b.mode.slice(0, 200);
  if (isString(b.errors) && b.errors.trim()) value.errors = b.errors.slice(0, MAX_ERRORS_CHARS);
  const file = b.file as Record<string, unknown> | undefined;
  if (file && isString(file.path) && isString(file.content)) {
    value.file = { path: file.path.slice(0, 300), content: file.content.slice(0, MAX_FILE_CHARS) };
  }
  return { ok: true, value };
}

const SYSTEM_PROMPT = [
  'You are the assistant inside Smart Contract Playground, a browser IDE that compiles Solidity with solc',
  'and runs contracts on an in-browser EVM (Cancun). Users range from beginners to protocol engineers.',
  'Rules:',
  '1. Answer about the open project and file. Be concrete and short. Use plain language.',
  '2. When you propose a change to the open file, reply with the COMPLETE updated file in ONE fenced',
  '   ```solidity block, so the user can review the diff and apply it with one click. Never claim you',
  '   changed anything yourself: the user applies changes.',
  '3. When there are compile errors, explain the cause first, then give the fixed file.',
  '4. Never invent addresses, prices or deployed contracts. If you are unsure, say so.',
  '5. Do not use the em dash character.',
].join('\n');

export function buildAssistantMessages(req: AssistantRequest) {
  const context: string[] = [];
  if (req.project) context.push(`Project: ${req.project}`);
  if (req.mode) context.push(`The user is: ${req.mode}`);
  if (req.file) context.push(`Open file ${req.file.path}:\n\`\`\`solidity\n${req.file.content}\n\`\`\``);
  context.push(req.errors ? `Last build errors:\n${req.errors}` : 'Last build: no errors reported.');
  return [
    { role: 'system' as const, content: SYSTEM_PROMPT },
    { role: 'system' as const, content: context.join('\n\n') },
    ...req.messages,
  ];
}

/** Run the model and return its server-sent event stream. */
export async function runAssistant(env: AssistantEnv, req: AssistantRequest): Promise<ReadableStream> {
  const stream = await env.AI.run(ASSISTANT_MODEL, {
    messages: buildAssistantMessages(req),
    temperature: 0.2,
    max_tokens: 3072,
    stream: true,
  });
  return stream as ReadableStream;
}
