/**
 * The studio frame: a left sidebar with navigation, saved projects, the
 * setup checklist and live status, and the page on the right. On small
 * screens the sidebar becomes a drawer. Workspaces and guides collapse it to
 * icons so the editor gets the room.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BookOpen,
  Boxes,
  Check,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Circle,
  FolderOpen,
  Github,
  Home,
  Menu,
  Moon,
  Plus,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { cn } from '../utils/helpers';
import { useThemeStore } from '../stores/themeStore';
import { useStudio } from './store';
import { useAiStatus } from './useAiStatus';
import { NewProjectModal } from './NewProjectModal';

const MORE_LINKS: { to: string; label: string }[] = [
  { to: '/ide', label: 'Full IDE' },
  { to: '/playground', label: 'AI contract generator' },
  { to: '/examples', label: 'Examples' },
  { to: '/learn', label: 'Challenges' },
  { to: '/sandbox', label: 'Full-stack sandbox' },
  { to: '/docs', label: 'Docs' },
  { to: '/innovation', label: 'Innovation lab' },
  { to: '/markets', label: 'Markets' },
  { to: '/changelog', label: 'Changelog' },
  { to: '/faq', label: 'FAQ' },
  { to: '/community', label: 'Community' },
  { to: '/about', label: 'About' },
  { to: '/privacy', label: 'Privacy' },
  { to: '/terms', label: 'Terms' },
];

function Logo({ compact }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex min-w-0 items-center gap-2.5 rounded-lg px-1 py-1" aria-label="Smart Contract Playground home">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-s-accent text-s-accent-ink">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M8 6 3 12l5 6" />
          <path d="m16 6 5 6-5 6" />
          <path d="m13.5 4-3 16" />
        </svg>
      </span>
      {!compact && (
        <span className="truncate text-[14px] font-semibold tracking-tight text-s-text">Contract Playground</span>
      )}
    </Link>
  );
}

function NavItem({ to, icon, label, compact, onNavigate, end }: { to: string; icon: ReactNode; label: string; compact: boolean; onNavigate?: () => void; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      title={compact ? label : undefined}
      className={({ isActive }) =>
        cn(
          'flex h-8 items-center gap-2.5 rounded-lg px-2 text-[13.5px] font-medium transition-colors',
          compact && 'justify-center px-0',
          isActive ? 'bg-s-raised text-s-text' : 'text-s-muted hover:bg-s-raised/70 hover:text-s-text'
        )
      }
    >
      <span className="shrink-0 [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
      {!compact && <span className="truncate">{label}</span>}
    </NavLink>
  );
}

function SetupChecklist({ onNavigate }: { onNavigate?: () => void }) {
  const setup = useStudio((s) => s.setup);
  const ai = useAiStatus();
  const [open, setOpen] = useState(true);
  const items = [
    { done: setup.assistantChecked || ai === 'on', label: 'Connect the assistant', hint: ai === 'checking' ? 'Checking' : ai === 'on' ? 'Connected' : 'Unavailable', to: '/settings#assistant' },
    { done: setup.tutorialStarted, label: 'Start a guided tutorial', to: '/tutorials' },
    { done: setup.compiled, label: 'Compile a contract', to: '/contracts' },
    { done: setup.deployed, label: 'Deploy to the browser EVM', to: '/contracts' },
  ];
  const doneCount = items.filter((i) => i.done).length;
  if (doneCount === items.length) return null;
  return (
    <div className="rounded-xl border border-s-line bg-s-panel/60 p-2">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between rounded-md px-1 py-0.5 text-[12.5px] font-medium text-s-text hover:text-s-text"
      >
        <span>
          Get set up <span className="text-s-faint">· {doneCount} of {items.length}</span>
        </span>
        <ChevronDown className={cn('h-3.5 w-3.5 text-s-faint transition-transform', !open && '-rotate-90')} />
      </button>
      {open && (
        <ul className="mt-1.5 space-y-0.5">
          {items.map((item) => (
            <li key={item.label}>
              <Link
                to={item.to}
                onClick={onNavigate}
                className="flex items-center gap-2 rounded-md px-1 py-1 text-[12.5px] text-s-muted hover:bg-s-raised hover:text-s-text"
              >
                {item.done ? (
                  <span className="grid h-3.5 w-3.5 place-items-center rounded-full bg-s-ok text-white">
                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                  </span>
                ) : (
                  <Circle className="h-3.5 w-3.5 text-s-faint" />
                )}
                <span className={cn('flex-1 truncate', item.done && 'text-s-faint line-through')}>{item.label}</span>
                {item.hint && !item.done && <span className="text-[11px] text-s-faint">{item.hint}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StatusBar({ compact }: { compact: boolean }) {
  const ai = useAiStatus();
  const compiler = useStudio((s) => s.settings.compilerOverride);
  const { mode, toggleTheme } = useThemeStore();
  const dot = ai === 'on' ? 'bg-s-ok' : ai === 'checking' ? 'bg-s-warn' : 'bg-s-faint';
  return (
    <div className={cn('flex items-center gap-1 border-t border-s-line pt-2', compact && 'flex-col')}>
      {!compact && (
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1 px-1 text-[11.5px] text-s-faint">
          <span title="Contracts deploy to an Ethereum VM running in this tab (Cancun)">Browser EVM</span>
          <Link to="/settings#assistant" className="inline-flex items-center gap-1 hover:text-s-text">
            <span className={cn('h-1.5 w-1.5 rounded-full', dot)} />
            AI · {ai === 'on' ? 'On' : ai === 'checking' ? '...' : 'Off'}
          </Link>
          <Link to="/settings" className="hover:text-s-text" title="Compiler used for builds. Change it in Settings.">
            solc {compiler || 'per project'}
          </Link>
        </div>
      )}
      <button
        type="button"
        onClick={toggleTheme}
        className="grid h-7 w-7 place-items-center rounded-md text-s-muted hover:bg-s-raised hover:text-s-text"
        aria-label={mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        title={mode === 'dark' ? 'Light theme' : 'Dark theme'}
      >
        {mode === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
      </button>
      <a
        href="https://github.com/nirholas/smart-contract-playground"
        target="_blank"
        rel="noreferrer"
        className="grid h-7 w-7 place-items-center rounded-md text-s-muted hover:bg-s-raised hover:text-s-text"
        aria-label="Source on GitHub"
        title="Source on GitHub"
      >
        <Github className="h-3.5 w-3.5" />
      </a>
      <a
        href="https://x.com/nichxbt"
        target="_blank"
        rel="noreferrer"
        className="grid h-7 w-7 place-items-center rounded-md text-s-muted hover:bg-s-raised hover:text-s-text"
        aria-label="nich on X"
        title="Made by nich (@nichxbt)"
      >
        <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      </a>
    </div>
  );
}

function Sidebar({ compact, onNavigate, onToggleCompact }: { compact: boolean; onNavigate?: () => void; onToggleCompact?: () => void }) {
  const projects = useStudio((s) => s.projects);
  const setNewProjectOpen = useStudio((s) => s.setNewProjectOpen);
  const [moreOpen, setMoreOpen] = useState(false);
  return (
    <div className={cn('flex h-full flex-col gap-3 p-3', compact ? 'w-[60px] items-stretch' : 'w-[256px]')}>
      <div className={cn('flex items-center', compact ? 'justify-center' : 'justify-between')}>
        <Logo compact={compact} />
        {onToggleCompact && !compact && (
          <button type="button" onClick={onToggleCompact} className="grid h-7 w-7 place-items-center rounded-md text-s-faint hover:bg-s-raised hover:text-s-text" aria-label="Collapse sidebar">
            <ChevronsLeft className="h-4 w-4" />
          </button>
        )}
      </div>
      <nav aria-label="Main" className="space-y-0.5">
        <NavItem to="/" end icon={<Home />} label="Home" compact={compact} onNavigate={onNavigate} />
        <button
          type="button"
          onClick={() => {
            setNewProjectOpen(true);
            onNavigate?.();
          }}
          title={compact ? 'New project' : undefined}
          className={cn(
            'flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-[13.5px] font-medium text-s-muted transition-colors hover:bg-s-raised/70 hover:text-s-text',
            compact && 'justify-center px-0'
          )}
        >
          <Plus className="h-4 w-4 shrink-0" />
          {!compact && 'New project'}
        </button>
        <NavItem to="/tutorials" icon={<BookOpen />} label="Tutorials" compact={compact} onNavigate={onNavigate} />
        <NavItem to="/contracts" icon={<Boxes />} label="Contracts" compact={compact} onNavigate={onNavigate} />
        <NavItem to="/settings" icon={<Settings />} label="Settings" compact={compact} onNavigate={onNavigate} />
      </nav>

      {!compact && (
        <div className="studio-scroll -mx-1 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-1">
          <section aria-labelledby="sidebar-projects">
            <h2 id="sidebar-projects" className="mb-1 px-2 text-[11.5px] font-medium uppercase tracking-wide text-s-faint">
              Projects
            </h2>
            {projects.length === 0 ? (
              <div className="rounded-lg px-2 py-1.5 text-[12.5px] text-s-faint">
                <p className="text-s-muted">No projects yet</p>
                <p className="mt-0.5">Start from a template, or open one of the contracts.</p>
                <div className="mt-2 flex gap-1.5">
                  <button type="button" onClick={() => setNewProjectOpen(true)} className="rounded-md border border-s-line px-2 py-1 text-[12px] text-s-text hover:bg-s-raised">
                    Start a project
                  </button>
                  <Link to="/tutorials" onClick={onNavigate} className="rounded-md px-2 py-1 text-[12px] text-s-muted hover:bg-s-raised hover:text-s-text">
                    Tutorials
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="space-y-0.5">
                {projects.slice(0, 12).map((p) => (
                  <li key={p.id}>
                    <NavLink
                      to={`/workspace/${p.id}`}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          'flex h-7 items-center gap-2 rounded-md px-2 text-[13px]',
                          isActive ? 'bg-s-raised text-s-text' : 'text-s-muted hover:bg-s-raised/70 hover:text-s-text'
                        )
                      }
                    >
                      <FolderOpen className="h-3.5 w-3.5 shrink-0 text-s-faint" />
                      <span className="truncate">{p.name}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <button
              type="button"
              onClick={() => setMoreOpen(!moreOpen)}
              aria-expanded={moreOpen}
              className="mb-1 flex w-full items-center justify-between px-2 text-[11.5px] font-medium uppercase tracking-wide text-s-faint hover:text-s-muted"
            >
              More tools
              <ChevronDown className={cn('h-3 w-3 transition-transform', !moreOpen && '-rotate-90')} />
            </button>
            {moreOpen && (
              <ul className="space-y-0.5">
                {MORE_LINKS.map((l) => (
                  <li key={l.to}>
                    <NavLink
                      to={l.to}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn('flex h-7 items-center rounded-md px-2 text-[13px]', isActive ? 'bg-s-raised text-s-text' : 'text-s-muted hover:bg-s-raised/70 hover:text-s-text')
                      }
                    >
                      {l.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
      {compact && <div className="flex-1" />}
      {!compact && <SetupChecklist onNavigate={onNavigate} />}
      {compact && onToggleCompact && (
        <button type="button" onClick={onToggleCompact} className="mx-auto grid h-8 w-8 place-items-center rounded-md text-s-faint hover:bg-s-raised hover:text-s-text" aria-label="Expand sidebar">
          <ChevronsRight className="h-4 w-4" />
        </button>
      )}
      <StatusBar compact={compact} />
    </div>
  );
}

const FOCUS_PREFIXES = ['/contracts/', '/workspace/', '/guides/'];

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const focusRoute = FOCUS_PREFIXES.some((p) => location.pathname.startsWith(p));
  const [userCompact, setUserCompact] = useState<boolean | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const compact = userCompact ?? focusRoute;

  useEffect(() => {
    setUserCompact(null);
    setDrawerOpen(false);
  }, [focusRoute]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  return (
    <div className="studio-root flex h-[100dvh] overflow-hidden bg-s-bg text-s-text">
      <aside className="hidden shrink-0 border-r border-s-line bg-s-bg md:block" aria-label="Sidebar">
        <Sidebar compact={compact} onToggleCompact={() => setUserCompact(!compact)} />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button type="button" className="absolute inset-0 bg-black/50" aria-label="Close navigation" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-y-0 left-0 border-r border-s-line bg-s-bg shadow-2xl">
            <button type="button" onClick={() => setDrawerOpen(false)} className="absolute right-2 top-3 grid h-8 w-8 place-items-center rounded-md text-s-muted hover:bg-s-raised" aria-label="Close navigation">
              <X className="h-4 w-4" />
            </button>
            <Sidebar compact={false} onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-s-line px-3 md:hidden">
          <button type="button" onClick={() => setDrawerOpen(true)} className="grid h-9 w-9 place-items-center rounded-md text-s-muted hover:bg-s-raised" aria-label="Open navigation">
            <Menu className="h-5 w-5" />
          </button>
          <Logo />
        </header>
        <main id="main-content" role="main" tabIndex={-1} className="studio-scroll min-h-0 flex-1 overflow-y-auto focus:outline-none">
          {children}
        </main>
      </div>
      <NewProjectModal />
    </div>
  );
}
