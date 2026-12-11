/**
 * Per-project workspace session: the in-browser chain, the last build, the
 * contracts deployed to it and the terminal log. Sessions live for the page
 * visit, so moving between projects and back keeps what was deployed.
 */

import { create } from 'zustand';
import { BrowserEvm } from '../../services/browserEvm';
import type { ChatMessage } from '../lib/assistantClient';
import type { BuildState, DeployedContract, LogEntry, Stage } from './types';

export interface Session {
  evm: BrowserEvm;
  stage: Stage;
  build: BuildState;
  /** Content fingerprint of the last successful build, to tell when it is stale. */
  builtFingerprint: string | null;
  deployed: DeployedContract[];
  logs: LogEntry[];
  consoleOpen: boolean;
  /** Address the Interact stage shows. */
  selected: string | null;
  /** The assistant conversation for this project. */
  chat: ChatMessage[];
}

interface SessionsState {
  sessions: Record<string, Session>;
  ensure: (key: string) => Session;
  patch: (key: string, patch: Partial<Session> | ((s: Session) => Partial<Session>)) => void;
  log: (key: string, level: LogEntry['level'], text: string, detail?: string) => void;
  clearLogs: (key: string) => void;
  /** Hand a session to a new key, as when a pinned repository is forked on first edit. */
  move: (from: string, to: string) => void;
}

/** Saved project id to the identity of the view it was forked from, so a fork keeps its editor models. */
export const forkOrigins = new Map<string, string>();

let logId = 0;
const MAX_LOGS = 400;

function fresh(): Session {
  return {
    evm: new BrowserEvm(5),
    stage: 'write',
    build: { status: 'idle', missing: [] },
    builtFingerprint: null,
    deployed: [],
    logs: [],
    consoleOpen: false,
    selected: null,
    chat: [],
  };
}

export const useSessions = create<SessionsState>()((set, get) => ({
  sessions: {},
  ensure: (key) => {
    const existing = get().sessions[key];
    if (existing) return existing;
    const session = fresh();
    set((s) => ({ sessions: { ...s.sessions, [key]: session } }));
    return session;
  },
  patch: (key, patch) =>
    set((s) => {
      const current = s.sessions[key] ?? fresh();
      const next = typeof patch === 'function' ? patch(current) : patch;
      return { sessions: { ...s.sessions, [key]: { ...current, ...next } } };
    }),
  log: (key, level, text, detail) =>
    get().patch(key, (s) => ({
      logs: [...s.logs, { id: ++logId, level, text, detail, at: Date.now() }].slice(-MAX_LOGS),
    })),
  clearLogs: (key) => get().patch(key, { logs: [] }),
  move: (from, to) =>
    set((s) => {
      const session = s.sessions[from];
      if (!session) return s;
      const rest = { ...s.sessions };
      delete rest[from];
      return { sessions: { ...rest, [to]: session } };
    }),
}));

/** A cheap, stable fingerprint of the files a build depends on. */
export function fingerprint(parts: Record<string, string>, extra: string): string {
  let h = 2166136261;
  const text = extra + '\u0000' + Object.keys(parts).sort().map((k) => `${k}\u0000${parts[k]}`).join('\u0001');
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}
