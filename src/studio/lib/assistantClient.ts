/**
 * Browser side of the workspace assistant: stream an answer from
 * /api/assistant (Workers AI server-sent events), pull the proposed file out
 * of it, and diff that against the open file so the user sees exactly what
 * applying it would change.
 */

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantPayload {
  messages: ChatMessage[];
  project?: string;
  file?: { path: string; content: string };
  errors?: string;
  mode?: string;
}

export class AssistantError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

/**
 * Split a server-sent event buffer into complete `data:` payloads and the
 * unfinished remainder. Workers AI sends `data: {"response":"..."}` events
 * and ends with `data: [DONE]`.
 */
export function parseSseBuffer(buffer: string): { tokens: string[]; done: boolean; rest: string } {
  const tokens: string[] = [];
  let done = false;
  const normalized = buffer.replace(/\r\n/g, '\n');
  const events = normalized.split('\n\n');
  const rest = events.pop() ?? '';
  for (const event of events) {
    for (const line of event.split('\n')) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') {
        done = true;
        continue;
      }
      try {
        const parsed = JSON.parse(data) as { response?: unknown };
        if (typeof parsed.response === 'string' && parsed.response) tokens.push(parsed.response);
      } catch {
        // A data line that is not JSON carries no token.
      }
    }
  }
  return { tokens, done, rest };
}

export async function streamAssistant(
  payload: AssistantPayload,
  onToken: (text: string) => void,
  signal?: AbortSignal
): Promise<void> {
  const response = await fetch('/api/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  if (!response.ok || !response.body) {
    let message = `The assistant returned ${response.status}.`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Keep the status message.
    }
    throw new AssistantError(message, response.status);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finished = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    // After [DONE] the server closes the stream right away. Read it to the end
    // rather than cancelling, so the browser records a completed request.
    if (finished) continue;
    buffer += decoder.decode(value, { stream: true });
    const parsed = parseSseBuffer(buffer);
    buffer = parsed.rest;
    for (const t of parsed.tokens) onToken(t);
    if (parsed.done) finished = true;
  }
  if (finished) return;
  const tail = parseSseBuffer(`${buffer}\n\n`);
  for (const t of tail.tokens) onToken(t);
}

/** The last complete fenced Solidity block in an answer, or null. */
export function extractSolidityBlock(text: string): string | null {
  const re = /```(?:solidity|sol)\s*\n([\s\S]*?)```/g;
  let last: string | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) last = m[1];
  if (last === null) return null;
  return last.endsWith('\n') ? last : `${last}\n`;
}

export interface DiffLine {
  type: 'same' | 'add' | 'del';
  text: string;
}

/** Line diff by longest common subsequence. Files here stay in the low thousands of lines. */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.split('\n');
  const b = after.split('\n');
  const n = a.length;
  const m = b.length;
  const width = m + 1;
  const table = new Uint32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * width + j] =
        a[i] === b[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', text: a[i] });
      i++;
      j++;
    } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) {
      out.push({ type: 'del', text: a[i++] });
    } else {
      out.push({ type: 'add', text: b[j++] });
    }
  }
  while (i < n) out.push({ type: 'del', text: a[i++] });
  while (j < m) out.push({ type: 'add', text: b[j++] });
  return out;
}

export function diffStats(diff: DiffLine[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const d of diff) {
    if (d.type === 'add') added++;
    else if (d.type === 'del') removed++;
  }
  return { added, removed };
}
