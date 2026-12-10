/**
 * Hands a Solidity file from another page (the AI contract playground) to the
 * Solidity IDE at /ide?type=solidity. The file travels in sessionStorage, so it
 * stays in this tab and never goes into a URL or a server log.
 */

const HANDOFF_KEY = 'scp:ide-handoff';

export interface IdeHandoff {
  name: string;
  content: string;
}

/** Store `file` for the IDE to open on its next mount. Returns false if storage is unavailable. */
export function handOffToIde(file: IdeHandoff): boolean {
  try {
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(file));
    return true;
  } catch {
    return false;
  }
}

/** The file waiting for the IDE, if any. Reading does not remove it; call clearIdeHandoff once it is open. */
export function peekIdeHandoff(): IdeHandoff | null {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(HANDOFF_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const { name, content } = parsed as Record<string, unknown>;
    if (typeof name !== 'string' || typeof content !== 'string' || content.trim() === '') return null;
    const safeName = /^[\w.-]{1,80}\.sol$/.test(name) ? name : 'Contract.sol';
    return { name: safeName, content };
  } catch {
    return null;
  }
}

export function clearIdeHandoff(): void {
  try {
    sessionStorage.removeItem(HANDOFF_KEY);
  } catch {
    // Storage is unavailable; there is nothing to clear.
  }
}
