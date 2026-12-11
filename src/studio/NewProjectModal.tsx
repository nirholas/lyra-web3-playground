/**
 * New project: start from a blank contract, a template, one of the catalog
 * repositories, or a description the AI turns into Solidity.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Boxes, FileCode2, Loader2, Sparkles, X } from 'lucide-react';
import { cn } from '../utils/helpers';
import { getTemplateById } from '../utils/contractTemplates';
import { ContractGenerationError, requestGeneratedContract } from '../services/contractGenerator';
import { catalog } from './catalog';
import { useStudio, type NewProjectSeed } from './store';
import { Button, TextInput } from './ui';

type Kind = NewProjectSeed['kind'];

const BLANK = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

contract MyContract {
    // State lives in storage slots on chain.
    uint256 public value;

    event ValueChanged(uint256 newValue);

    function set(uint256 newValue) external {
        value = newValue;
        emit ValueChanged(newValue);
    }
}
`;

const OPTIONS: { kind: Kind; title: string; body: string }[] = [
  { kind: 'blank', title: 'Blank contract', body: 'One file with a pragma and a storage variable.' },
  { kind: 'counter', title: 'Counter', body: 'Increment, decrement and events. The classic first contract.' },
  { kind: 'erc20', title: 'ERC-20 token', body: 'OpenZeppelin token with mint and burn.' },
  { kind: 'erc721', title: 'ERC-721 NFT', body: 'OpenZeppelin collection with safe mint.' },
  { kind: 'repo', title: 'From a real repository', body: 'Fork one of the 59 catalog repos with its pinned libraries.' },
  { kind: 'ai', title: 'Describe it', body: 'The AI writes the contract; the compiler checks it before you open it.' },
];

function codeFor(kind: Kind): string {
  if (kind === 'counter') return getTemplateById('counter')?.code ?? BLANK;
  if (kind === 'erc20') return getTemplateById('erc20-basic')?.code ?? BLANK;
  if (kind === 'erc721') return getTemplateById('erc721-nft')?.code ?? BLANK;
  return BLANK;
}

function contractFileName(code: string, fallback: string): string {
  const m = code.match(/\bcontract\s+([A-Za-z_]\w*)/);
  return `src/${m?.[1] ?? fallback}.sol`;
}

export function NewProjectModal() {
  const open = useStudio((s) => s.newProjectOpen);
  const seed = useStudio((s) => s.newProjectSeed);
  const setOpen = useStudio((s) => s.setNewProjectOpen);
  const createProject = useStudio((s) => s.createProject);
  const navigate = useNavigate();
  const [kind, setKind] = useState<Kind>('blank');
  const [name, setName] = useState('');
  const [repoId, setRepoId] = useState(catalog.projects[0]?.id ?? '');
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open || !seed) return;
    setKind(seed.kind);
    if (seed.prompt !== undefined) setPrompt(seed.prompt);
    if (seed.repoId) setRepoId(seed.repoId);
  }, [open, seed]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    dialogRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      abortRef.current?.abort();
    };
  }, [open, setOpen]);

  const repoOptions = useMemo(() => catalog.projects.map((p) => ({ id: p.id, label: `${p.title} (${p.repo})` })), []);

  if (!open) return null;

  const defaultName = kind === 'repo' ? repoId : kind === 'ai' ? 'generated-contract' : kind === 'blank' ? 'my-contract' : kind;

  const create = async () => {
    setError(null);
    const projectName = name.trim() || defaultName;
    if (kind === 'repo') {
      const repo = catalog.projects.find((p) => p.id === repoId);
      if (!repo) return;
      const project = createProject({ name: projectName, kind: 'repo', repoId: repo.id, files: {}, openFile: repo.main });
      setOpen(false);
      navigate(`/workspace/${project.id}`);
      return;
    }
    let code = codeFor(kind);
    if (kind === 'ai') {
      if (prompt.trim().length < 10) {
        setError('Describe the contract in at least 10 characters.');
        return;
      }
      setBusy(true);
      abortRef.current = new AbortController();
      try {
        const generated = await requestGeneratedContract({ prompt: prompt.trim() }, { signal: abortRef.current.signal });
        code = generated.code;
      } catch (e) {
        setBusy(false);
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setError(e instanceof ContractGenerationError ? e.message : 'The AI generator failed. Try again, or start from a template.');
        return;
      }
      setBusy(false);
    }
    const file = contractFileName(code, 'MyContract');
    const project = createProject({ name: projectName, kind: 'local', files: { [file]: code }, openFile: file });
    setOpen(false);
    setName('');
    setPrompt('');
    navigate(`/workspace/${project.id}`);
  };

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="new-project-title">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
      <div ref={dialogRef} className="relative w-full max-w-[560px] rounded-2xl border border-s-line bg-s-panel p-5 shadow-2xl">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 id="new-project-title" className="text-[17px] font-semibold text-s-text">New project</h2>
            <p className="mt-0.5 text-[13px] text-s-muted">Saved in this browser. Compile and deploy without a wallet.</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-md text-s-muted hover:bg-s-raised hover:text-s-text" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div role="radiogroup" aria-label="Start from" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {OPTIONS.map((o, i) => (
            <button
              key={o.kind}
              type="button"
              role="radio"
              aria-checked={kind === o.kind}
              data-autofocus={i === 0 ? true : undefined}
              onClick={() => setKind(o.kind)}
              className={cn(
                'flex gap-2.5 rounded-xl border p-3 text-left transition-colors',
                kind === o.kind ? 'border-s-accent bg-s-accent-soft/60' : 'border-s-line hover:border-s-line-strong hover:bg-s-raised/60'
              )}
            >
              <span className={cn('mt-0.5 shrink-0', kind === o.kind ? 'text-s-accent' : 'text-s-faint')}>
                {o.kind === 'ai' ? <Sparkles className="h-4 w-4" /> : o.kind === 'repo' ? <Boxes className="h-4 w-4" /> : <FileCode2 className="h-4 w-4" />}
              </span>
              <span>
                <span className="block text-[13.5px] font-medium text-s-text">{o.title}</span>
                <span className="mt-0.5 block text-[12.5px] leading-snug text-s-muted">{o.body}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="mt-4 space-y-3">
          {kind === 'repo' && (
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-s-muted">Repository</span>
              <select
                value={repoId}
                onChange={(e) => setRepoId(e.target.value)}
                className="h-9 w-full rounded-lg border border-s-line bg-s-panel px-2.5 text-sm text-s-text hover:border-s-line-strong focus:border-s-accent focus:outline-none"
              >
                {repoOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {kind === 'ai' && (
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-s-muted">What should the contract do?</span>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="An escrow where the buyer deposits ETH and the seller is paid when the buyer confirms delivery"
                className="w-full resize-none rounded-lg border border-s-line bg-s-panel px-3 py-2 text-sm text-s-text placeholder:text-s-faint hover:border-s-line-strong focus:border-s-accent focus:outline-none focus:ring-2 focus:ring-s-accent/25"
              />
            </label>
          )}
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-s-muted">Name</span>
            <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder={defaultName} maxLength={60} />
          </label>
          {error && (
            <p role="alert" className="rounded-lg border border-s-err/30 bg-s-err/10 px-3 py-2 text-[13px] text-s-err">
              {error}
            </p>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between">
          <span className="text-[12px] text-s-faint">solc runs in your browser · in-browser EVM (Cancun)</span>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={create} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {busy ? 'Writing contract' : 'Create'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
