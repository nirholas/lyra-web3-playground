/**
 * The workspace: files and the assistant on the left, Write / Build / Deploy /
 * Interact stages in the middle, the terminal along the bottom (Ctrl+J).
 *
 * A pinned repository opened from /contracts/:id is read-only at its commit
 * until the first edit, which saves a copy to the user's projects and moves
 * the URL to /workspace/:id without remounting, so the cursor, the chain and
 * the terminal carry over.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, FileCode2, Files, GitCommitHorizontal, Hammer, Loader2, PanelLeftClose, PanelLeftOpen, Sparkles, X } from 'lucide-react';
import type { CompileError } from '../../services/solidityCompiler';
import { cn } from '../../utils/helpers';
import { useStudio } from '../store';
import { useAiStatus } from '../useAiStatus';
import { Badge, Button } from '../ui';
import { AssistantPanel, type AssistantPrompt } from './AssistantPanel';
import { LeftPanelHost } from './LeftPanelHost';
import { BuildPanel } from './BuildPanel';
import { CodeEditor, type RevealRequest } from './CodeEditor';
import { ConsolePanel } from './ConsolePanel';
import { DeployPanel } from './DeployPanel';
import { FileTree } from './FileTree';
import { InteractPanel } from './InteractPanel';
import { useFileContent, type WorkspaceModel } from './model';
import { forkOrigins, useSessions } from './session';
import { errorsAsText, type LogEntry, type Stage } from './types';
import { buildFingerprint, useBuild } from './useBuild';

const STAGES: { id: Stage; label: string }[] = [
  { id: 'write', label: 'Write' },
  { id: 'build', label: 'Build' },
  { id: 'deploy', label: 'Deploy' },
  { id: 'interact', label: 'Interact' },
];

const NEW_FILE = (name: string) => `// SPDX-License-Identifier: MIT\npragma solidity ^0.8.24;\n\ncontract ${name.replace(/\.sol$/, '').replace(/[^A-Za-z0-9_]/g, '') || 'Untitled'} {\n}\n`;
const WRITE_DELAY = 400;

export function WorkspaceView({ model, identity }: { model: WorkspaceModel; identity: string }) {
  const navigate = useNavigate();
  const settings = useStudio((s) => s.settings);
  const { createProject, writeFile, updateProject } = useStudio.getState();
  const ai = useAiStatus();
  const session = useSessions((s) => s.sessions[model.key]);
  const [tabs, setTabs] = useState<string[]>([model.openFile]);
  const [active, setActive] = useState(model.openFile);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [leftTab, setLeftTab] = useState<'files' | 'assistant'>('files');
  const [leftOpen, setLeftOpen] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 1024px)').matches);
  const [reveal, setReveal] = useState<RevealRequest | null>(null);
  const [prompt, setPrompt] = useState<AssistantPrompt | null>(null);

  useEffect(() => {
    useSessions.getState().ensure(model.key);
  }, [model.key]);

  const effective = useMemo<WorkspaceModel>(() => ({ ...model, overrides: { ...model.overrides, ...drafts } }), [model, drafts]);
  const content = useFileContent(effective, active);
  const build = useBuild(effective);

  // Debounced writes to the saved project; flushed when leaving.
  const pending = useRef<Record<string, string>>({});
  const timer = useRef<number | null>(null);
  const savedId = useRef<string | null>(model.saved?.id ?? null);
  savedId.current = model.saved?.id ?? savedId.current;
  const flush = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    const id = savedId.current;
    if (!id) return;
    for (const [path, text] of Object.entries(pending.current)) writeFile(id, path, text);
    pending.current = {};
  }, [writeFile]);
  useEffect(() => {
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      flush();
    };
  }, [flush]);

  const forking = useRef(false);
  const fork = (files: Record<string, string>, openFile: string) => {
    const project = model.catalogProject;
    if (!project || forking.current) return;
    forking.current = true;
    const saved = createProject({ name: project.title, kind: 'repo', repoId: project.id, files, openFile });
    savedId.current = saved.id;
    forkOrigins.set(saved.id, identity);
    useSessions.getState().move(model.key, saved.id);
    useSessions.getState().log(saved.id, 'info', `Saved your copy of ${project.title} to Projects`, 'Edits stay in this browser. The pinned files are untouched.');
    navigate(`/workspace/${saved.id}`, { replace: true });
  };

  const write = (path: string, text: string, immediate = false) => {
    setDrafts((d) => ({ ...d, [path]: text }));
    if (!savedId.current) {
      fork({ ...drafts, [path]: text }, active);
      return;
    }
    pending.current[path] = text;
    if (immediate) flush();
    else {
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, WRITE_DELAY);
    }
  };

  const open = (path: string) => {
    setTabs((t) => (t.includes(path) ? t : [...t, path]));
    setActive(path);
    if (session?.stage !== 'write') useSessions.getState().patch(model.key, { stage: 'write' });
    if (model.saved && model.saved.openFile !== path) updateProject(model.saved.id, { openFile: path });
  };

  const close = (path: string) => {
    setTabs((t) => {
      const next = t.filter((p) => p !== path);
      if (path === active) setActive(next[next.length - 1] ?? model.openFile);
      return next.length ? next : [model.openFile];
    });
  };

  const paths = useMemo(() => [...new Set([...model.paths, ...Object.keys(drafts)])].sort(), [model.paths, drafts]);
  const pinned = useMemo(() => new Set(model.catalogProject?.files.map((f) => f.path) ?? []), [model.catalogProject]);
  const changed = Object.keys(effective.overrides);
  const modified = useMemo(() => new Set(changed.filter((p) => pinned.has(p))), [changed.join('\u0000'), pinned]); // eslint-disable-line react-hooks/exhaustive-deps
  const created = useMemo(
    () => new Set(model.catalogProject ? changed.filter((p) => !pinned.has(p)) : paths.length > 1 ? paths : []),
    [changed.join('\u0000'), pinned, paths, model.catalogProject] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const createFile = (path: string): string | null => {
    const clean = path.trim().replace(/^\/+/, '');
    if (!/\.sol$/.test(clean)) return 'Use a .sol file name.';
    if (clean.split('/').some((part) => part === '..' || part === '')) return 'Use a plain path like src/MyToken.sol.';
    if (paths.includes(clean)) return `${clean} already exists.`;
    const text = NEW_FILE(clean.split('/').pop() ?? clean);
    if (!savedId.current) {
      setDrafts((d) => ({ ...d, [clean]: text }));
      setTabs((t) => [...t, clean]);
      setActive(clean);
      fork({ ...drafts, [clean]: text }, clean);
      return null;
    }
    write(clean, text, true);
    open(clean);
    return null;
  };

  const deleteFile = (path: string) => {
    const saved = model.saved;
    if (!saved) return;
    flush();
    const files = { ...useStudio.getState().projects.find((p) => p.id === saved.id)?.files };
    delete files[path];
    setDrafts((d) => {
      const next = { ...d };
      delete next[path];
      return next;
    });
    const fallback = paths.find((p) => p !== path) ?? model.openFile;
    updateProject(saved.id, { files, openFile: saved.openFile === path ? fallback : saved.openFile });
    setTabs((t) => {
      const next = t.filter((p) => p !== path);
      return next.length ? next : [fallback];
    });
    if (active === path) setActive(fallback);
  };

  // Ctrl+J toggles the terminal anywhere in the workspace.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        useSessions.getState().patch(model.key, (s) => ({ consoleOpen: !s.consoleOpen }));
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [model.key]);

  if (!session) {
    return (
      <div className="flex h-full flex-col gap-3 p-6" aria-busy="true">
        <div className="s-skeleton h-8 w-1/3" />
        <div className="s-skeleton flex-1" />
      </div>
    );
  }

  const entry = active.endsWith('.sol') ? active : model.openFile;
  const target = session.build.target ?? entry;
  const stale = session.builtFingerprint !== null && session.builtFingerprint !== buildFingerprint(effective, target, settings.compilerOverride, settings.optimizerRunsOverride);
  const busy = session.build.status === 'loading' || session.build.status === 'compiling';
  const setStage = (stage: Stage) => useSessions.getState().patch(model.key, { stage });
  const runBuild = () => {
    flush();
    build(entry);
    if (session.stage === 'write' && !settings.autoOpenConsole) setStage('build');
  };
  const errors = session.build.output && !session.build.output.success ? errorsAsText(session.build.output.errors, session.build.missing) : '';
  const diagnostics = session.build.output ? [...session.build.output.errors, ...session.build.output.warnings] : [];
  const output = session.build.output;

  const status: { text: string; level: LogEntry['level'] } = busy
    ? { text: session.build.progress ?? 'Building', level: 'info' }
    : session.build.status === 'done'
      ? { text: stale ? 'Files changed since the last build' : `Built ${output?.contracts.length ?? 0} contract${output?.contracts.length === 1 ? '' : 's'}${session.deployed.length ? `, ${session.deployed.length} deployed` : ''}`, level: stale ? 'warn' : 'ok' }
      : session.build.status === 'failed'
        ? { text: 'Build failed', level: 'err' }
        : { text: 'Ready. Ctrl+S builds the open file.', level: 'info' };

  const buildSettings = [
    { label: 'Compiler', value: output?.compilerVersion ? `solc ${output.compilerVersion.split('+')[0]}` : settings.compilerOverride ? `solc ${settings.compilerOverride}` : model.settings.solc ? `solc ${model.settings.solc}` : 'from pragma' },
    { label: 'Optimizer', value: model.settings.optimizer === false ? 'off' : `${(settings.optimizerRunsOverride ?? model.settings.runs ?? 200).toLocaleString()} runs` },
    { label: 'Via IR', value: model.settings.viaIR ? 'on' : 'off' },
    { label: 'EVM', value: model.settings.evmVersion ?? 'solc default' },
  ];

  const jump = (error: CompileError) => {
    const loc = error.sourceLocation;
    if (!loc?.file || !paths.includes(loc.file)) return;
    open(loc.file);
    setReveal({ offset: Math.max(0, loc.start), nonce: Date.now() });
  };

  const repoUrl = model.source.repo ? `https://github.com/${model.source.repo}/tree/${model.source.sha}${model.source.root ? `/${model.source.root}` : ''}` : null;

  const left = (
    <div className="flex h-full w-[272px] flex-col border-r border-s-line bg-s-bg">
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-s-line px-2" role="tablist" aria-label="Left panel">
        {(
          [
            ['files', 'Files', Files],
            ['assistant', 'Assistant', Sparkles],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={leftTab === id}
            onClick={() => setLeftTab(id)}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-s-accent/30',
              leftTab === id ? 'bg-s-raised text-s-text' : 'text-s-muted hover:bg-s-raised/60 hover:text-s-text'
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
        <button type="button" onClick={() => setLeftOpen(false)} className="ml-auto grid h-7 w-7 place-items-center rounded-md text-s-faint hover:bg-s-raised hover:text-s-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-s-accent/30" aria-label="Hide panel">
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1">
        {leftTab === 'files' ? (
          <div className="studio-scroll h-full overflow-y-auto py-1.5">
            <FileTree paths={paths} openFile={active} modified={modified} created={created} onOpen={open} onCreate={createFile} onDelete={deleteFile} />
          </div>
        ) : (
          <AssistantPanel
            model={model}
            session={session}
            status={ai}
            file={content.status === 'ready' && active.endsWith('.sol') ? { path: active, content: content.content } : null}
            errors={errors}
            prompt={prompt}
            onApply={(path, text) => write(path, text, true)}
          />
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-s-line px-2 sm:px-3">
        {!leftOpen && (
          <button type="button" onClick={() => setLeftOpen(true)} className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-s-muted hover:bg-s-raised hover:text-s-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-s-accent/30" aria-label="Show files and assistant">
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}
        <Link to={model.saved ? '/' : '/contracts'} className="hidden shrink-0 items-center gap-0.5 rounded-md px-1.5 py-1 text-[12.5px] text-s-muted hover:bg-s-raised hover:text-s-text sm:inline-flex">
          <ChevronLeft className="h-3.5 w-3.5" />
          {model.saved ? 'Home' : 'Contracts'}
        </Link>
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-[14px] font-semibold text-s-text">{model.title}</h1>
          {model.saved?.kind === 'repo' && <Badge tone="accent">your copy</Badge>}
          {repoUrl && (
            <a href={repoUrl} target="_blank" rel="noreferrer" className="hidden items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11.5px] text-s-faint hover:bg-s-raised hover:text-s-text lg:inline-flex" title="Pinned commit on GitHub">
              <GitCommitHorizontal className="h-3.5 w-3.5" />
              {model.source.repo.split('/')[1]}@{model.source.sha.slice(0, 7)}
            </a>
          )}
        </div>

        <nav className="mx-auto flex items-center rounded-lg border border-s-line bg-s-panel p-0.5" aria-label="Stages">
          {STAGES.map((s) => {
            const dot =
              s.id === 'build' && session.build.status === 'done' ? (stale ? 'bg-s-warn' : 'bg-s-ok') : s.id === 'build' && session.build.status === 'failed' ? 'bg-s-err' : s.id === 'interact' && session.deployed.length ? 'bg-s-accent' : null;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStage(s.id)}
                aria-current={session.stage === s.id ? 'step' : undefined}
                className={cn(
                  'relative inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-s-accent/30 sm:px-3',
                  session.stage === s.id ? 'bg-s-raised text-s-text shadow-sm' : 'text-s-muted hover:text-s-text'
                )}
              >
                {s.label}
                {dot && <span className={cn('h-1.5 w-1.5 rounded-full', dot)} />}
              </button>
            );
          })}
        </nav>

        <Button variant="primary" size="sm" onClick={runBuild} disabled={busy} title="Build the open file (Ctrl+S)">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Hammer className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{busy ? 'Building' : 'Build'}</span>
        </Button>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <LeftPanelHost open={leftOpen} onClose={() => setLeftOpen(false)}>
          {left}
        </LeftPanelHost>

        <div className="flex min-w-0 flex-1 flex-col">
          {session.stage === 'write' && (
            <>
              <div className="studio-scroll flex h-9 shrink-0 items-stretch overflow-x-auto border-b border-s-line bg-s-bg" role="tablist" aria-label="Open files">
                {tabs.map((path) => (
                  <div key={path} className={cn('group flex shrink-0 items-center border-r border-s-line', path === active ? 'bg-s-panel' : 'hover:bg-s-raised/50')}>
                    <button type="button" role="tab" aria-selected={path === active} onClick={() => open(path)} title={path} className={cn('flex h-full items-center gap-1.5 pl-3 pr-1 text-[12.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-s-accent/30', path === active ? 'text-s-text' : 'text-s-muted')}>
                      <FileCode2 className="h-3.5 w-3.5 text-s-faint" />
                      {path.split('/').pop()}
                      {(modified.has(path) || created.has(path)) && <span className="h-1.5 w-1.5 rounded-full bg-s-accent" aria-label="changed" />}
                    </button>
                    <button type="button" onClick={() => close(path)} className="mr-1 grid h-5 w-5 place-items-center rounded text-s-faint opacity-0 hover:bg-s-raised hover:text-s-text focus-visible:opacity-100 group-hover:opacity-100" aria-label={`Close ${path}`}>
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
              {!model.saved && (
                <div className="flex shrink-0 items-center gap-2 border-b border-s-line bg-s-accent-soft/60 px-3 py-1.5 text-[12px] text-s-muted">
                  <GitCommitHorizontal className="h-3.5 w-3.5 text-s-accent" />
                  Pinned at {model.source.sha.slice(0, 7)}. Your first edit saves a copy to Projects in this browser.
                </div>
              )}
              <div className="min-h-0 flex-1 bg-s-panel">
                {content.status === 'ready' ? (
                  <CodeEditor
                    modelPath={`${identity}/${active}`}
                    path={active}
                    value={drafts[active] ?? content.content}
                    onChange={(v) => write(active, v)}
                    diagnostics={diagnostics}
                    reveal={reveal}
                    onBuild={runBuild}
                  />
                ) : content.status === 'loading' ? (
                  <div className="space-y-2 p-4" aria-busy="true">
                    <div className="s-skeleton h-4 w-2/5" />
                    <div className="s-skeleton h-4 w-3/5" />
                    <div className="s-skeleton h-4 w-1/2" />
                    <div className="s-skeleton h-4 w-2/3" />
                  </div>
                ) : (
                  <div className="grid h-full place-items-center p-6 text-center">
                    <div>
                      <p className="text-[14px] font-medium text-s-text">Could not load {active.split('/').pop()}</p>
                      <p className="mt-1 max-w-md text-[13px] text-s-muted">{content.message}</p>
                      <Button className="mt-4" size="sm" onClick={() => open(model.openFile)}>
                        Open {model.openFile.split('/').pop()}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
          {session.stage === 'build' && (
            <BuildPanel
              build={session.build}
              stale={stale}
              entry={entry}
              settings={buildSettings}
              onBuild={runBuild}
              onJump={jump}
              canJump={(file) => paths.includes(file)}
              onAskFix={() => {
                setLeftOpen(true);
                setLeftTab('assistant');
                setPrompt({ text: 'Explain the build errors and fix them', nonce: Date.now() });
              }}
              onDeploy={() => setStage('deploy')}
              aiOn={ai === 'on'}
            />
          )}
          {session.stage === 'deploy' && (
            <DeployPanel
              model={effective}
              session={session}
              stale={stale}
              onBuild={runBuild}
              onDeployed={(address) => useSessions.getState().patch(model.key, { selected: address, stage: 'interact' })}
            />
          )}
          {session.stage === 'interact' && <InteractPanel model={effective} session={session} onDeploy={() => setStage('deploy')} />}
        </div>
      </div>

      <ConsolePanel
        logs={session.logs}
        open={session.consoleOpen}
        onToggle={() => useSessions.getState().patch(model.key, (s) => ({ consoleOpen: !s.consoleOpen }))}
        onClear={() => useSessions.getState().clearLogs(model.key)}
        status={status}
      />
      <span className="sr-only" aria-live="polite">
        {status.text}
      </span>
    </div>
  );
}
