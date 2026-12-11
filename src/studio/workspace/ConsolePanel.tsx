/**
 * The terminal strip under the editor: build output, transactions and
 * events, newest last. Ctrl+J (Cmd+J) toggles it.
 */

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Eraser } from 'lucide-react';
import { cn } from '../../utils/helpers';
import { Kbd } from '../ui';
import type { LogEntry } from './types';

const DOT: Record<LogEntry['level'], string> = {
  info: 'bg-s-faint',
  ok: 'bg-s-ok',
  warn: 'bg-s-warn',
  err: 'bg-s-err',
};

function time(at: number) {
  return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

export function ConsolePanel({
  logs,
  open,
  onToggle,
  onClear,
  status,
}: {
  logs: LogEntry[];
  open: boolean;
  onToggle: () => void;
  onClear: () => void;
  status: { text: string; level: LogEntry['level'] };
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (open && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [logs.length, open]);

  return (
    <section aria-label="Terminal" className={cn('flex shrink-0 flex-col border-t border-s-line bg-s-panel', open ? 'h-56' : 'h-9')}>
      <div className="flex h-9 shrink-0 items-center gap-2 px-3">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 items-center gap-2 rounded-md px-1 py-0.5 text-[12.5px] text-s-muted hover:text-s-text">
          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT[status.level])} />
          <span className="font-medium text-s-text">Terminal</span>
          <span className="truncate text-s-faint">{status.text}</span>
        </button>
        <div className="ml-auto flex items-center gap-1.5">
          {open && logs.length > 0 && (
            <button type="button" onClick={onClear} title="Clear" aria-label="Clear terminal" className="grid h-6 w-6 place-items-center rounded-md text-s-faint hover:bg-s-raised hover:text-s-text">
              <Eraser className="h-3.5 w-3.5" />
            </button>
          )}
          <Kbd>Ctrl+J</Kbd>
          <button type="button" onClick={onToggle} aria-label={open ? 'Hide terminal' : 'Show terminal'} className="grid h-6 w-6 place-items-center rounded-md text-s-faint hover:bg-s-raised hover:text-s-text">
            {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
      {open && (
        <div ref={scroller} className="studio-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-2 font-mono text-[12px] leading-relaxed" role="log" aria-live="polite">
          {logs.length === 0 ? (
            <p className="py-2 text-s-faint">Build with Ctrl+S. Compiler output, transactions and events appear here.</p>
          ) : (
            logs.map((entry) => {
              const isOpen = expanded.has(entry.id) || entry.level === 'err';
              return (
                <div key={entry.id} className="py-0.5">
                  <button
                    type="button"
                    disabled={!entry.detail}
                    onClick={() =>
                      setExpanded((s) => {
                        const next = new Set(s);
                        if (next.has(entry.id)) next.delete(entry.id);
                        else next.add(entry.id);
                        return next;
                      })
                    }
                    className="flex w-full items-start gap-2 text-left disabled:cursor-default"
                  >
                    <span className="shrink-0 text-s-faint">{time(entry.at)}</span>
                    <span className={cn('mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full', DOT[entry.level])} />
                    <span className={cn('min-w-0 break-words', entry.level === 'err' ? 'text-s-err' : entry.level === 'warn' ? 'text-s-warn' : 'text-s-text')}>{entry.text}</span>
                  </button>
                  {entry.detail && isOpen && <pre className="ml-[86px] mt-1 whitespace-pre-wrap break-words text-s-muted">{entry.detail}</pre>}
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
