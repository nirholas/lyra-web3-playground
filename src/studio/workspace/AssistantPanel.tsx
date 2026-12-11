/**
 * The workspace assistant. It reads the open file and the last build errors,
 * streams its answer, and when it proposes a new version of the file the
 * change is shown as a diff the user applies. The model never writes to a
 * project on its own.
 */

import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowUp, Check, Eraser, Loader2, Settings2, Sparkles, Square, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../utils/helpers';
import { AssistantError, diffStats, extractSolidityBlock, lineDiff, streamAssistant, type ChatMessage, type DiffLine } from '../lib/assistantClient';
import { useStudio } from '../store';
import type { AiStatus } from '../useAiStatus';
import { Button, ButtonLink, EmptyState } from '../ui';
import type { WorkspaceModel } from './model';
import { useSessions, type Session } from './session';

export interface AssistantPrompt {
  text: string;
  nonce: number;
}

/** Inline code and fenced blocks; everything else stays plain text. */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(```[\w-]*\n[\s\S]*?(?:```|$))/g);
  return (
    <>
      {parts.map((part, i) => {
        const fence = part.match(/^```([\w-]*)\n([\s\S]*?)(?:```)?$/);
        if (fence) {
          return (
            <pre key={i} className="studio-scroll my-2 max-h-80 overflow-auto rounded-lg border border-s-line bg-s-bg px-3 py-2 font-mono text-[11.5px] leading-relaxed text-s-text">
              {fence[2]}
            </pre>
          );
        }
        return (
          <span key={i} className="whitespace-pre-wrap">
            {part.split(/(`[^`\n]+`)/g).map((seg, j) =>
              seg.startsWith('`') && seg.endsWith('`') && seg.length > 2 ? (
                <code key={j} className="rounded bg-s-raised px-1 py-px font-mono text-[12px] text-s-text">
                  {seg.slice(1, -1)}
                </code>
              ) : (
                <Fragment key={j}>{seg}</Fragment>
              )
            )}
          </span>
        );
      })}
    </>
  );
}

/** Changed lines with three lines of context, long unchanged runs folded. */
function DiffView({ diff }: { diff: DiffLine[] }) {
  const rows: (DiffLine | { type: 'fold'; count: number })[] = [];
  const keep = diff.map((d, i) => d.type !== 'same' || diff.slice(Math.max(0, i - 3), i + 4).some((x) => x.type !== 'same'));
  for (let i = 0; i < diff.length; i++) {
    if (keep[i]) {
      rows.push(diff[i]);
      continue;
    }
    let count = 0;
    while (i < diff.length && !keep[i]) {
      count++;
      i++;
    }
    i--;
    rows.push({ type: 'fold', count });
  }
  return (
    <div className="studio-scroll max-h-80 overflow-auto rounded-lg border border-s-line bg-s-bg font-mono text-[11.5px] leading-[1.55]">
      {rows.map((r, i) =>
        r.type === 'fold' ? (
          <div key={i} className="border-y border-s-line bg-s-raised/50 px-3 py-0.5 text-s-faint">
            {r.count} unchanged line{r.count === 1 ? '' : 's'}
          </div>
        ) : (
          <div key={i} className={cn('whitespace-pre px-3', r.type === 'add' && 'bg-s-ok/10 text-s-ok', r.type === 'del' && 'bg-s-err/10 text-s-err line-through decoration-s-err/40', r.type === 'same' && 'text-s-muted')}>
            <span className="mr-2 select-none opacity-60">{r.type === 'add' ? '+' : r.type === 'del' ? '-' : ' '}</span>
            {r.text || ' '}
          </div>
        )
      )}
    </div>
  );
}

function Proposal({ code, file, onApply }: { code: string; file: { path: string; content: string }; onApply: (content: string) => void }) {
  const confirm = useStudio((s) => s.settings.confirmBeforeApply);
  const [state, setState] = useState<'idle' | 'review' | 'applied'>('idle');
  const diff = useMemo(() => (state === 'review' ? lineDiff(file.content, code) : []), [state, file.content, code]);
  const stats = diffStats(diff);
  const identical = code === file.content || code === `${file.content}\n`;

  if (identical) return <p className="mt-2 text-[12px] text-s-faint">Same as {file.path.split('/').pop()}: nothing to apply.</p>;
  if (state === 'applied')
    {return (
      <p className="mt-2 flex items-center gap-1.5 text-[12px] text-s-ok">
        <Check className="h-3.5 w-3.5" /> Applied to {file.path.split('/').pop()}
      </p>
    );}

  const apply = () => {
    onApply(code);
    setState('applied');
  };

  if (state === 'review')
    {return (
      <div className="mt-2 space-y-2">
        <p className="text-[12px] text-s-muted">
          {file.path.split('/').pop()}: <span className="text-s-ok">+{stats.added}</span> <span className="text-s-err">-{stats.removed}</span>
        </p>
        <DiffView diff={diff} />
        <div className="flex gap-2">
          <Button size="sm" variant="primary" onClick={apply}>
            <Check className="h-3.5 w-3.5" /> Apply
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setState('idle')}>
            <X className="h-3.5 w-3.5" /> Discard
          </Button>
        </div>
      </div>
    );}

  return (
    <div className="mt-2 flex gap-2">
      <Button size="sm" onClick={() => (confirm ? setState('review') : apply())}>
        {confirm ? 'Review the change' : `Apply to ${file.path.split('/').pop()}`}
      </Button>
      {!confirm && (
        <Button size="sm" variant="ghost" onClick={() => setState('review')}>
          Show diff
        </Button>
      )}
    </div>
  );
}

export function AssistantPanel({
  model,
  session,
  status,
  file,
  errors,
  prompt,
  onApply,
}: {
  model: WorkspaceModel;
  session: Session;
  status: AiStatus;
  file: { path: string; content: string } | null;
  errors: string;
  prompt: AssistantPrompt | null;
  onApply: (path: string, content: string) => void;
}) {
  const enabled = useStudio((s) => s.settings.assistantEnabled);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const handled = useRef<number | null>(null);
  const chat = session.chat;

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [chat.length, streaming]);

  useEffect(() => () => abort.current?.abort(), []);

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || streaming !== null) return;
    setError(null);
    setInput('');
    const history: ChatMessage[] = [...chat, { role: 'user', content: question }];
    useSessions.getState().patch(model.key, { chat: history });
    const controller = new AbortController();
    abort.current = controller;
    let answer = '';
    setStreaming('');
    try {
      await streamAssistant(
        {
          messages: history,
          project: model.title,
          file: file ?? undefined,
          errors: errors || undefined,
          mode: `Workspace, ${session.stage} stage`,
        },
        (token) => {
          answer += token;
          setStreaming(answer);
        },
        controller.signal
      );
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(
          e instanceof AssistantError && e.status === 429
            ? 'Too many questions in a minute. Wait a moment and ask again.'
            : e instanceof Error
              ? e.message
              : String(e)
        );
      }
    } finally {
      abort.current = null;
      setStreaming(null);
      if (answer.trim()) useSessions.getState().patch(model.key, (s) => ({ chat: [...s.chat, { role: 'assistant', content: answer }] }));
    }
  };

  useEffect(() => {
    if (prompt && handled.current !== prompt.nonce && status === 'on') {
      handled.current = prompt.nonce;
      send(prompt.text);
    }
    // send reads the latest render's state; only a new prompt should trigger it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt, status]);

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(input);
    }
  };

  if (status === 'checking') {
    return (
      <div className="space-y-2 p-4" aria-busy="true">
        <div className="s-skeleton h-4 w-2/3" />
        <div className="s-skeleton h-16 w-full" />
        <div className="s-skeleton h-16 w-full" />
      </div>
    );
  }

  if (status === 'off') {
    return (
      <div className="grid h-full place-items-center p-4">
        <EmptyState
          icon={<Sparkles className="h-5 w-5" />}
          title={enabled ? 'The assistant is unavailable' : 'The assistant is turned off'}
          body={
            enabled
              ? 'This deployment cannot reach its AI model right now. Building, deploying and interacting all work without it.'
              : 'Turn it on in Settings to ask about the open file and get fixes you can review and apply.'
          }
          action={
            <ButtonLink to="/settings#assistant" size="sm">
              <Settings2 className="h-3.5 w-3.5" /> Assistant settings
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const fileName = file?.path.split('/').pop();
  const suggestions = [
    errors ? 'Explain the build errors and fix them' : null,
    file ? `Explain what ${fileName} does` : null,
    file ? 'What could go wrong in this contract?' : null,
    file ? 'Add NatSpec comments to every public function' : null,
    session.deployed.length ? 'How do I test this on the deployed contract?' : null,
  ].filter((s): s is string => Boolean(s));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scroller} className="studio-scroll min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {chat.length === 0 && streaming === null ? (
          <div className="px-1 pt-2">
            <p className="text-[13.5px] font-medium text-s-text">Ask about {fileName ?? model.title}</p>
            <p className="mt-1 text-[12.5px] text-s-muted">The assistant sees the open file{errors ? ' and the build errors' : ''}. Proposed changes come back as a diff you apply.</p>
            <div className="mt-3 flex flex-col gap-1.5">
              {suggestions.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} className="rounded-lg border border-s-line bg-s-panel px-3 py-2 text-left text-[12.5px] text-s-text hover:border-s-line-strong hover:bg-s-raised/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-s-accent/30 active:bg-s-raised">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="space-y-3">
            {chat.map((m, i) => (
              <li key={i} className={cn('text-[13px] leading-relaxed', m.role === 'user' ? 'ml-6 rounded-xl bg-s-accent-soft px-3 py-2 text-s-text' : 'text-s-text')}>
                <Rich text={m.content} />
                {m.role === 'assistant' && file && (() => {
                  const code = extractSolidityBlock(m.content);
                  return code ? <Proposal code={code} file={file} onApply={(c) => onApply(file.path, c)} /> : null;
                })()}
              </li>
            ))}
            {streaming !== null && (
              <li className="text-[13px] leading-relaxed text-s-text">
                {streaming ? <Rich text={streaming} /> : <span className="inline-flex items-center gap-1.5 text-s-faint"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Reading {fileName ?? 'the project'}</span>}
              </li>
            )}
          </ul>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-lg border border-s-err/30 bg-s-err/10 px-3 py-2 text-[12.5px] text-s-err">
            {error}
          </p>
        )}
      </div>

      <div className="border-t border-s-line p-2.5">
        <div className="rounded-xl border border-s-line bg-s-panel focus-within:border-s-accent focus-within:ring-2 focus-within:ring-s-accent/20">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKey}
            rows={2}
            placeholder={`Ask about ${fileName ?? 'this project'}`}
            aria-label="Ask the assistant"
            className="block w-full resize-none bg-transparent px-3 pt-2 text-[13px] text-s-text placeholder:text-s-faint focus:outline-none"
          />
          <div className="flex items-center justify-between px-2 pb-1.5">
            {chat.length > 0 ? (
              <button type="button" onClick={() => useSessions.getState().patch(model.key, { chat: [] })} disabled={streaming !== null} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] text-s-faint hover:bg-s-raised hover:text-s-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-s-accent/30 disabled:opacity-50">
                <Eraser className="h-3 w-3" /> Clear
              </button>
            ) : (
              <Link to="/settings#assistant" className="rounded-md px-1.5 py-1 text-[11.5px] text-s-faint hover:text-s-text">
                Workers AI, Qwen 2.5 Coder
              </Link>
            )}
            {streaming !== null ? (
              <Button size="sm" variant="secondary" onClick={() => abort.current?.abort()} aria-label="Stop">
                <Square className="h-3 w-3" /> Stop
              </Button>
            ) : (
              <Button size="sm" variant="primary" onClick={() => send(input)} disabled={!input.trim()} aria-label="Send">
                <ArrowUp className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
