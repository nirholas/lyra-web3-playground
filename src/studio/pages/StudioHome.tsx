/**
 * The home page: one starter, an AI prompt that writes a contract, the three
 * ways in (new project, tutorial, real contract), the guides, and the projects
 * saved in this browser.
 */

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, BookOpen, Boxes, FolderOpen, Plus, Rocket, Trash2 } from 'lucide-react';
import { catalog, getProject } from '../catalog';
import { GUIDES } from '../guides/data';
import { GuideCard } from '../guides/GuideCard';
import { useStudio } from '../store';
import { useAiStatus } from '../useAiStatus';
import { ButtonLink, Kbd } from '../ui';
import { MAX_PROMPT_CHARS, MIN_PROMPT_CHARS } from '../../services/contractGenerator';

const STARTER_ID = 'anti-snipe-ramp';

function timeAgo(ms: number): string {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

function ActionCard({ icon, title, body, to, onClick }: { icon: ReactNode; title: string; body: string; to?: string; onClick?: () => void }) {
  const className =
    'flex items-center gap-3.5 rounded-xl border border-s-line bg-s-panel p-4 text-left transition-colors hover:border-s-line-strong hover:bg-s-raised/60 active:bg-s-raised focus-visible:border-s-accent sm:flex-col sm:items-start sm:gap-0';
  const inner = (
    <>
      <span className="shrink-0 text-s-muted sm:mb-6 [&>svg]:h-5 [&>svg]:w-5">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[15px] font-medium text-s-text">{title}</span>
        <span className="mt-0.5 block text-[13px] text-s-muted">{body}</span>
      </span>
    </>
  );
  return to ? (
    <Link to={to} className={className}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className}>
      {inner}
    </button>
  );
}

function AskBox() {
  const ai = useAiStatus();
  const assistantEnabled = useStudio((s) => s.settings.assistantEnabled);
  const setNewProjectOpen = useStudio((s) => s.setNewProjectOpen);
  const [text, setText] = useState('');
  const ready = text.trim().length >= MIN_PROMPT_CHARS;

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!ready) return;
    setNewProjectOpen(true, { kind: 'ai', prompt: text.trim() });
    setText('');
  };

  const hint = !assistantEnabled ? (
    <>
      The assistant is turned off.{' '}
      <Link to="/settings#assistant" className="underline underline-offset-2 hover:text-s-text">
        Turn it on in Settings
      </Link>
    </>
  ) : ai === 'off'
      ? 'The AI is offline right now. Templates and the catalog still work.'
      : text.trim().length === 0
        ? 'Describe a contract. The AI writes it and the compiler checks it.'
        : ready
          ? 'Press Enter to write it'
          : `${MIN_PROMPT_CHARS - text.trim().length} more characters`;

  return (
    <form onSubmit={submit} className="rounded-xl border border-s-line bg-s-panel transition-colors focus-within:border-s-line-strong">
      <label htmlFor="home-ask" className="sr-only">
        Describe a contract for the AI to write
      </label>
      <textarea
        id="home-ask"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        rows={2}
        maxLength={MAX_PROMPT_CHARS}
        disabled={ai === 'off'}
        placeholder="A vault that releases funds to a beneficiary in monthly installments..."
        className="block w-full resize-none bg-transparent px-4 pt-3.5 text-[15px] text-s-text placeholder:text-s-faint focus:outline-none disabled:opacity-60"
      />
      <div className="flex items-center justify-between gap-3 px-4 pb-3">
        <span className="text-[12.5px] text-s-faint" aria-live="polite">
          {hint}
        </span>
        <button
          type="submit"
          disabled={!ready || ai === 'off'}
          aria-label="Write the contract"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-s-accent text-s-accent-ink transition-opacity hover:opacity-90 disabled:bg-s-raised disabled:text-s-faint"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </div>
    </form>
  );
}

function YourProjects() {
  const projects = useStudio((s) => s.projects);
  const deleteProject = useStudio((s) => s.deleteProject);
  const [confirming, setConfirming] = useState<string | null>(null);
  if (projects.length === 0) return null;
  return (
    <section aria-labelledby="home-projects" className="mt-12">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="home-projects" className="text-[14px] text-s-muted">
          Your projects
        </h2>
        <span className="text-[12px] text-s-faint">Saved in this browser</span>
      </div>
      <ul className="divide-y divide-s-line overflow-hidden rounded-xl border border-s-line bg-s-panel">
        {projects.slice(0, 8).map((p) => {
          const repo = p.repoId ? getProject(p.repoId) : undefined;
          const edited = Object.keys(p.files).length;
          return (
            <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 hover:bg-s-raised/50">
              <FolderOpen className="h-4 w-4 shrink-0 text-s-faint" />
              <Link to={`/workspace/${p.id}`} className="min-w-0 flex-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-s-accent/40">
                <span className="block truncate text-[14px] font-medium text-s-text">{p.name}</span>
                <span className="block truncate text-[12px] text-s-faint">
                  {repo ? `Fork of ${repo.repo}` : 'Started in the browser'} · {edited} {edited === 1 ? 'file' : 'files'} {repo ? 'changed' : ''} ·{' '}
                  {timeAgo(p.updatedAt)}
                </span>
              </Link>
              {confirming === p.id ? (
                <span className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      deleteProject(p.id);
                      setConfirming(null);
                    }}
                    className="rounded-md px-2 py-1 text-[12px] font-medium text-s-err hover:bg-s-err/10"
                  >
                    Delete
                  </button>
                  <button type="button" onClick={() => setConfirming(null)} className="rounded-md px-2 py-1 text-[12px] text-s-muted hover:bg-s-raised">
                    Keep
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirming(p.id)}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-s-faint hover:bg-s-raised hover:text-s-err"
                  aria-label={`Delete ${p.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function StudioHome() {
  const setNewProjectOpen = useStudio((s) => s.setNewProjectOpen);
  const starter = getProject(STARTER_ID);

  useEffect(() => {
    document.title = 'Smart Contract Playground: write, compile and deploy Solidity in your browser';
  }, []);

  return (
    <div className="studio-grid min-h-full">
      <div className="mx-auto max-w-[760px] px-5 pb-20 pt-14 md:pt-20">
        <h1 className="text-center text-[32px] font-semibold tracking-tight text-s-text md:text-[38px]">Where should we begin?</h1>
        <p className="mx-auto mt-2 max-w-lg text-center text-[15px] text-s-muted">
          Write Solidity, compile it with solc and deploy it to an Ethereum VM running in this tab. No wallet, no install.
        </p>

        {starter && (
          <div className="mt-9 flex items-center gap-3.5 rounded-xl border border-s-line bg-s-panel p-3.5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-s-accent-soft text-s-accent">
              <Rocket className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium text-s-text">Try a real Uniswap v4 hook</span>
              <span className="block text-[13px] text-s-muted">
                A launch fee that decays to normal. Build it, mine its address and deploy it with a PoolManager in one click.
              </span>
            </span>
            <ButtonLink to={`/contracts/${starter.id}`} variant="primary" className="shrink-0">
              Run it
            </ButtonLink>
          </div>
        )}

        <div className="mt-4">
          <AskBox />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <ActionCard icon={<Plus />} title="New project" body="Template, repo or AI" onClick={() => setNewProjectOpen(true)} />
          <ActionCard icon={<BookOpen />} title="Follow a tutorial" body={`${GUIDES.length} guided paths`} to="/tutorials" />
          <ActionCard icon={<Boxes />} title="Open a contract" body={`${catalog.projects.length} real repositories`} to="/contracts" />
        </div>

        <section aria-labelledby="home-guides" className="mt-12">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="home-guides" className="text-[14px] text-s-muted">
              Or learn from one of these
            </h2>
            <Link to="/tutorials" className="rounded px-1 text-[13px] font-medium text-s-text hover:text-s-accent">
              All {GUIDES.length}
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {GUIDES.map((g) => (
              <GuideCard key={g.id} guide={g} />
            ))}
          </div>
        </section>

        <YourProjects />

        <p className="mt-12 text-center text-[12.5px] text-s-faint">
          Press <Kbd>Ctrl</Kbd> <Kbd>J</Kbd> in a workspace to open the console.{' '}
          <Link to="/ide" className="underline decoration-s-line-strong underline-offset-2 hover:text-s-text">
            The full IDE
          </Link>{' '}
          is still here.
        </p>
      </div>
    </div>
  );
}
