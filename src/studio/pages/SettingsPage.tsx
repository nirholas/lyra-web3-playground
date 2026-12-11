/**
 * /settings: compiler, assistant, editor, appearance, shortcuts and the data
 * this browser holds. Every value is read live by the workspace.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Download, Upload } from 'lucide-react';
import { cn } from '../../utils/helpers';
import { useThemeStore } from '../../stores/themeStore';
import { solidityCompiler } from '../../services/solidityCompiler';
import { DEFAULT_SETTINGS, useStudio, type SavedProject } from '../store';
import { useAiStatus } from '../useAiStatus';
import { Badge, Button, Kbd, PageHeader, Segmented, Skeleton, TextInput, Toggle } from '../ui';

const SECTIONS = [
  { id: 'compiler', label: 'Compiler' },
  { id: 'assistant', label: 'Assistant' },
  { id: 'editor', label: 'Editor' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'shortcuts', label: 'Shortcuts' },
  { id: 'data', label: 'Your data' },
];

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 rounded-xl border border-s-line bg-s-panel">
      <div className="border-b border-s-line px-5 py-4">
        <h2 id={`${id}-title`} className="text-[15px] font-semibold text-s-text">
          {title}
        </h2>
        {description && <p className="mt-0.5 text-[13px] text-s-muted">{description}</p>}
      </div>
      <div className="divide-y divide-s-line">{children}</div>
    </section>
  );
}

function Row({ label, hint, children, htmlFor }: { label: string; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <label htmlFor={htmlFor} className="block text-[14px] font-medium text-s-text">
          {label}
        </label>
        {hint && <p className="mt-0.5 text-[12.5px] text-s-muted">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

const selectClass =
  'h-9 rounded-lg border border-s-line bg-s-panel px-2.5 text-sm text-s-text hover:border-s-line-strong focus:border-s-accent focus:outline-none focus:ring-2 focus:ring-s-accent/25';

function CompilerVersionSelect() {
  const override = useStudio((s) => s.settings.compilerOverride);
  const update = useStudio((s) => s.updateSettings);
  const [versions, setVersions] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setError(null);
    solidityCompiler.getVersions().then(
      (list) => {
        if (!live) return;
        const sorted = list
          .map((v) => v.version)
          .filter((v) => /^0\.(?:[5-9]|\d{2,})\./.test(v))
          .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
        setVersions(sorted);
      },
      (e: unknown) => live && setError(e instanceof Error ? e.message : String(e))
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  if (error) {
    return (
      <div className="flex items-center gap-2 text-[12.5px] text-s-err">
        Could not load the release list ({error})
        <Button size="sm" onClick={() => setAttempt((a) => a + 1)}>
          Retry
        </Button>
      </div>
    );
  }
  if (!versions) return <Skeleton className="h-9 w-48" />;
  return (
    <select id="solc-version" value={override} onChange={(e) => update({ compilerOverride: e.target.value })} className={cn(selectClass, 'w-48')}>
      <option value="">Project default</option>
      {versions.map((v) => (
        <option key={v} value={v}>
          {v}
        </option>
      ))}
    </select>
  );
}

function AssistantStatus() {
  const status = useAiStatus();
  const enabled = useStudio((s) => s.settings.assistantEnabled);
  const [model, setModel] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/health', { headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { model?: string } | null) => live && setModel(body?.model ?? null))
      .catch(() => live && setModel(null));
    return () => {
      live = false;
    };
  }, []);
  if (!enabled) return <Badge>Turned off</Badge>;
  if (status === 'checking') return <Skeleton className="h-5 w-28" />;
  return status === 'on' ? (
    <span className="flex flex-col items-start gap-1 sm:items-end">
      <Badge tone="ok">Connected</Badge>
      {model && <span className="font-mono text-[11.5px] text-s-faint">{model.replace(/^@cf\//, '')}</span>}
    </span>
  ) : (
    <Badge tone="warn">Unavailable</Badge>
  );
}

function DataSection() {
  const projects = useStudio((s) => s.projects);
  const [message, setMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const exportProjects = () => {
    const blob = new Blob([JSON.stringify({ format: 'smart-contract-playground/projects', version: 1, projects }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `playground-projects-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage({ tone: 'ok', text: `Exported ${projects.length} ${projects.length === 1 ? 'project' : 'projects'}.` });
  };

  const importProjects = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as { projects?: unknown };
      if (!Array.isArray(parsed.projects)) throw new Error('the file has no "projects" list');
      const valid = parsed.projects.filter(
        (p): p is SavedProject =>
          !!p &&
          typeof p === 'object' &&
          typeof (p as SavedProject).id === 'string' &&
          typeof (p as SavedProject).name === 'string' &&
          ((p as SavedProject).kind === 'repo' || (p as SavedProject).kind === 'local') &&
          typeof (p as SavedProject).files === 'object' &&
          typeof (p as SavedProject).openFile === 'string'
      );
      if (valid.length === 0) throw new Error('no project in it has the expected fields');
      const existing = new Set(useStudio.getState().projects.map((p) => p.id));
      const fresh = valid.filter((p) => !existing.has(p.id));
      useStudio.setState((s) => ({ projects: [...fresh, ...s.projects] }));
      const skipped = valid.length - fresh.length;
      setMessage({
        tone: 'ok',
        text: `Imported ${fresh.length} ${fresh.length === 1 ? 'project' : 'projects'}${skipped ? `, skipped ${skipped} already here` : ''}.`,
      });
    } catch (e) {
      setMessage({ tone: 'err', text: `Could not import: ${e instanceof Error ? e.message : String(e)}.` });
    }
  };

  return (
    <Section id="data" title="Your data" description="Projects and settings live in this browser's local storage. Nothing is uploaded.">
      <Row label="Projects" hint={`${projects.length} saved. Export them to move to another browser.`}>
        <div className="flex gap-2">
          <Button size="sm" onClick={exportProjects} disabled={projects.length === 0}>
            <Download className="h-3.5 w-3.5" /> Export
          </Button>
          <Button size="sm" onClick={() => fileRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" /> Import
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void importProjects(file);
              e.target.value = '';
            }}
          />
        </div>
      </Row>
      <Row label="Delete every project" hint="Removes all projects from this browser. Export first if you want to keep them.">
        {confirmClear ? (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                useStudio.setState({ projects: [] });
                setConfirmClear(false);
                setMessage({ tone: 'ok', text: 'Every project was deleted.' });
              }}
            >
              Delete {projects.length}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmClear(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="danger" onClick={() => setConfirmClear(true)} disabled={projects.length === 0}>
            Delete all
          </Button>
        )}
      </Row>
      {message && (
        <p role="status" className={cn('px-5 py-3 text-[13px]', message.tone === 'ok' ? 'text-s-ok' : 'text-s-err')}>
          {message.text}
        </p>
      )}
    </Section>
  );
}

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ['Ctrl', 'J'], label: 'Show or hide the console' },
  { keys: ['Ctrl', 'S'], label: 'Build the open project' },
  { keys: ['Ctrl', 'F'], label: 'Find in the editor' },
  { keys: ['F1'], label: 'Editor command palette' },
  { keys: ['/'], label: 'Search the contracts catalog' },
  { keys: ['Enter'], label: 'Send a message to the assistant' },
  { keys: ['Shift', 'Enter'], label: 'New line in a message' },
];

export default function SettingsPage() {
  const settings = useStudio((s) => s.settings);
  const update = useStudio((s) => s.updateSettings);
  const { mode, setTheme } = useThemeStore();
  const location = useLocation();
  const [runsText, setRunsText] = useState(settings.optimizerRunsOverride?.toString() ?? '');

  useEffect(() => {
    document.title = 'Settings - Smart Contract Playground';
  }, []);

  useEffect(() => {
    const id = location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [location.hash]);

  const commitRuns = (text: string) => {
    const trimmed = text.trim();
    if (trimmed === '') {
      update({ optimizerRunsOverride: null });
      return;
    }
    const n = Number(trimmed);
    if (Number.isInteger(n) && n >= 1 && n <= 4_294_967_295) update({ optimizerRunsOverride: n });
    else setRunsText(settings.optimizerRunsOverride?.toString() ?? '');
  };

  return (
    <div className="mx-auto grid max-w-[1000px] gap-8 px-5 pb-20 pt-10 md:px-8 lg:grid-cols-[180px_1fr]">
      <nav aria-label="Settings sections" className="hidden lg:block">
        <ul className="sticky top-10 space-y-0.5">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                className={cn(
                  'block rounded-md px-2.5 py-1.5 text-[13.5px] transition-colors',
                  location.hash === `#${s.id}` ? 'bg-s-raised text-s-text' : 'text-s-muted hover:bg-s-raised/70 hover:text-s-text'
                )}
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="min-w-0">
        <PageHeader title="Settings" description="Saved in this browser and applied to every workspace." />
        <div className="space-y-6">
          <Section id="compiler" title="Compiler" description="solc runs in a Web Worker in this tab. Repositories build with their own foundry.toml unless you override it here.">
            <Row label="Compiler version" hint="Applies to every build. Leave on the project setting unless a pragma needs a different release." htmlFor="solc-version">
              <CompilerVersionSelect />
            </Row>
            <Row label="Optimizer runs" hint="Blank uses the project's setting (200 for projects started here)." htmlFor="opt-runs">
              <TextInput
                id="opt-runs"
                inputMode="numeric"
                value={runsText}
                placeholder="Project setting"
                onChange={(e) => setRunsText(e.target.value.replace(/[^\d]/g, ''))}
                onBlur={(e) => commitRuns(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && commitRuns((e.target as HTMLInputElement).value)}
                className="w-48"
              />
            </Row>
            <Row label="Open the console on build" hint="Show build output and errors as soon as a build starts.">
              <Toggle label="Open the console on build" checked={settings.autoOpenConsole} onChange={(v) => update({ autoOpenConsole: v })} />
            </Row>
          </Section>

          <Section id="assistant" title="Assistant" description="Explains code, fixes compiler errors and proposes edits you review as a diff. Runs on Cloudflare Workers AI.">
            <Row label="Status" hint="Checked against /api/health when the page loads.">
              <AssistantStatus />
            </Row>
            <Row label="Use the assistant" hint="Turn off to hide AI suggestions and the AI contract writer.">
              <Toggle label="Use the assistant" checked={settings.assistantEnabled} onChange={(v) => update({ assistantEnabled: v })} />
            </Row>
            <Row label="Review edits before applying" hint="Show a diff of every proposed change and wait for Apply.">
              <Toggle label="Review edits before applying" checked={settings.confirmBeforeApply} onChange={(v) => update({ confirmBeforeApply: v })} />
            </Row>
          </Section>

          <Section id="editor" title="Editor">
            <Row label="Font size" hint={`${settings.editorFontSize}px`} htmlFor="font-size">
              <input
                id="font-size"
                type="range"
                min={11}
                max={20}
                value={settings.editorFontSize}
                onChange={(e) => update({ editorFontSize: Number(e.target.value) })}
                className="w-48 accent-[rgb(var(--s-accent))]"
              />
            </Row>
            <Row label="Word wrap" hint="Wrap long lines instead of scrolling sideways.">
              <Toggle label="Word wrap" checked={settings.wordWrap} onChange={(v) => update({ wordWrap: v })} />
            </Row>
            <Row label="Minimap" hint="A zoomed-out view of the file beside the scrollbar.">
              <Toggle label="Minimap" checked={settings.minimap} onChange={(v) => update({ minimap: v })} />
            </Row>
          </Section>

          <Section id="appearance" title="Appearance">
            <Row label="Theme">
              <Segmented
                label="Theme"
                value={mode}
                onChange={setTheme}
                options={[
                  { value: 'dark', label: 'Dark' },
                  { value: 'light', label: 'Light' },
                ]}
              />
            </Row>
          </Section>

          <Section id="shortcuts" title="Shortcuts" description="On macOS use Cmd in place of Ctrl.">
            {SHORTCUTS.map((s) => (
              <div key={s.label} className="flex items-center justify-between px-5 py-2.5">
                <span className="text-[13.5px] text-s-text">{s.label}</span>
                <span className="flex gap-1">
                  {s.keys.map((k) => (
                    <Kbd key={k}>{k}</Kbd>
                  ))}
                </span>
              </div>
            ))}
          </Section>

          <DataSection />

          <div className="flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                update(DEFAULT_SETTINGS);
                setRunsText('');
              }}
            >
              Restore default settings
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
