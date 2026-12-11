/**
 * Project files as a folder tree. Files written in the browser are marked;
 * files that only exist in the browser can be deleted.
 */

import { useMemo, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronRight, FilePlus2, FileCode2, Folder, FolderOpen, Trash2 } from 'lucide-react';
import { cn } from '../../utils/helpers';

interface TreeNode {
  name: string;
  path: string;
  children: Map<string, TreeNode>;
  file: boolean;
}

function buildTree(paths: string[]): TreeNode {
  const root: TreeNode = { name: '', path: '', children: new Map(), file: false };
  for (const path of paths) {
    const parts = path.split('/');
    let node = root;
    parts.forEach((part, i) => {
      const sub = parts.slice(0, i + 1).join('/');
      let child = node.children.get(part);
      if (!child) {
        child = { name: part, path: sub, children: new Map(), file: i === parts.length - 1 };
        node.children.set(part, child);
      }
      node = child;
    });
  }
  return root;
}

function sorted(node: TreeNode): TreeNode[] {
  return [...node.children.values()].sort((a, b) => (a.file === b.file ? a.name.localeCompare(b.name) : a.file ? 1 : -1));
}

/** Folders on the way to a file, so the open file is visible. */
function ancestors(path: string): string[] {
  const parts = path.split('/');
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join('/'));
}

export function FileTree({
  paths,
  openFile,
  modified,
  created,
  onOpen,
  onCreate,
  onDelete,
}: {
  paths: string[];
  openFile: string;
  /** Pinned files the user changed. */
  modified: Set<string>;
  /** Files that only exist in the browser. */
  created: Set<string>;
  onOpen: (path: string) => void;
  onCreate: (path: string) => string | null;
  onDelete: (path: string) => void;
}) {
  const tree = useMemo(() => buildTree(paths), [paths]);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    // Large repositories open with test and script folders folded.
    const folded = new Set<string>();
    if (paths.length > 12) for (const top of tree.children.values()) if (!top.file && /^(test|tests|script|scripts|lib)$/.test(top.name)) folded.add(top.path);
    return folded;
  });
  const [adding, setAdding] = useState(false);
  const [newPath, setNewPath] = useState('src/');
  const [error, setError] = useState<string | null>(null);
  const openAncestors = useMemo(() => new Set(ancestors(openFile)), [openFile]);

  const toggle = (path: string) =>
    setCollapsed((s) => {
      const next = new Set(s);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problem = onCreate(newPath.trim());
    if (problem) {
      setError(problem);
      return;
    }
    setAdding(false);
    setError(null);
    setNewPath('src/');
  };

  const render = (node: TreeNode, depth: number) =>
    sorted(node).map((child) => {
      const pad = { paddingLeft: 8 + depth * 12 };
      if (!child.file) {
        const isOpen = !collapsed.has(child.path) || openAncestors.has(child.path);
        return (
          <li key={child.path}>
            <button
              type="button"
              onClick={() => toggle(child.path)}
              aria-expanded={isOpen}
              className="flex h-7 w-full items-center gap-1 rounded-md pr-2 text-left text-[13px] text-s-muted hover:bg-s-raised hover:text-s-text"
              style={pad}
            >
              {isOpen ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
              {isOpen ? <FolderOpen className="h-3.5 w-3.5 shrink-0 text-s-faint" /> : <Folder className="h-3.5 w-3.5 shrink-0 text-s-faint" />}
              <span className="truncate">{child.name}</span>
            </button>
            {isOpen && <ul>{render(child, depth + 1)}</ul>}
          </li>
        );
      }
      const active = child.path === openFile;
      const isCreated = created.has(child.path);
      return (
        <li key={child.path} className="group relative">
          <button
            type="button"
            onClick={() => onOpen(child.path)}
            aria-current={active ? 'true' : undefined}
            title={child.path}
            className={cn(
              'flex h-7 w-full items-center gap-1.5 rounded-md pr-7 text-left text-[13px] transition-colors',
              active ? 'bg-s-accent-soft text-s-text' : 'text-s-muted hover:bg-s-raised hover:text-s-text'
            )}
            style={{ paddingLeft: 8 + depth * 12 + 18 }}
          >
            <FileCode2 className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-s-accent' : 'text-s-faint')} />
            <span className="truncate">{child.name}</span>
            {(modified.has(child.path) || isCreated) && (
              <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-s-accent" title={isCreated ? 'Created in this browser' : 'Edited in this browser'} />
            )}
          </button>
          {isCreated && (
            <button
              type="button"
              onClick={() => onDelete(child.path)}
              aria-label={`Delete ${child.path}`}
              className="absolute right-1 top-1 hidden h-5 w-5 place-items-center rounded text-s-faint hover:bg-s-err/10 hover:text-s-err focus:grid group-hover:grid"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </li>
      );
    });

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 shrink-0 items-center justify-between px-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-s-faint">Files</span>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          aria-label="New file"
          title="New file"
          className="grid h-6 w-6 place-items-center rounded-md text-s-muted hover:bg-s-raised hover:text-s-text"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
        </button>
      </div>
      {adding && (
        <form onSubmit={submit} className="px-2 pb-2">
          <input
            autoFocus
            value={newPath}
            onChange={(e) => setNewPath(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setAdding(false)}
            aria-label="New file path"
            className="h-7 w-full rounded-md border border-s-line bg-s-panel px-2 font-mono text-[12px] text-s-text focus:border-s-accent focus:outline-none"
          />
          {error && <p className="mt-1 text-[11.5px] text-s-err">{error}</p>}
        </form>
      )}
      <ul className="studio-scroll min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">{render(tree, 0)}</ul>
    </div>
  );
}
