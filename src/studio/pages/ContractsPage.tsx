/**
 * /contracts lists every public repository with Solidity in it, pinned to a
 * commit, grouped by what it is. Each opens in the workspace, where it builds
 * with its own Foundry settings and pinned libraries.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Boxes, FileCode2, Search, Star, X } from 'lucide-react';
import { CATEGORY_LABELS, CATEGORY_ORDER, baseName, catalog, type CatalogCategory, type CatalogProject } from '../catalog';
import { GUIDES } from '../guides/data';
import { Badge, Button, EmptyState, Kbd, PageHeader, Segmented, TextInput } from '../ui';

const CATEGORY_BLURBS: Record<CatalogCategory, string> = {
  'hook-collections': 'Many hooks in one repository, sharing base contracts and tests.',
  'v4-hooks': 'One Uniswap v4 hook per repository. Deploying mines the hook address and stands up a PoolManager.',
  'robinhood-chain': 'Launchpads, escrows, oracles and tokens built for Robinhood Chain, an Arbitrum Orbit L2.',
  payments: 'Agent payment rails and vaults.',
  toolkits: 'Oracles and routers that ship inside larger toolkits.',
};

const guided = new Set(GUIDES.map((g) => g.projectId));

function matches(p: CatalogProject, q: string): boolean {
  if (!q) return true;
  const hay = `${p.title} ${p.repo} ${p.description} ${p.main} ${p.topics.join(' ')}`.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
}

function ProjectCard({ p }: { p: CatalogProject }) {
  const name = baseName(p.main).replace(/\.sol$/, '');
  return (
    <Link
      to={`/contracts/${p.id}`}
      className="group flex flex-col rounded-xl border border-s-line bg-s-panel p-4 transition-colors hover:border-s-line-strong hover:bg-s-raised/60 focus-visible:border-s-accent"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-medium text-s-text group-hover:text-s-text">{p.title}</h3>
          <p className="truncate font-mono text-[11.5px] text-s-faint">{p.repo}</p>
        </div>
        {p.stars > 0 && (
          <span className="inline-flex shrink-0 items-center gap-1 text-[12px] text-s-faint">
            <Star className="h-3 w-3" />
            {p.stars}
          </span>
        )}
      </div>
      <p className="mt-2 line-clamp-2 min-h-[2.5em] text-[13px] leading-snug text-s-muted">{p.description || 'No description on GitHub.'}</p>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Badge>
          <FileCode2 className="h-3 w-3" />
          {name}
        </Badge>
        {p.settings.solc && <Badge>solc {p.settings.solc}</Badge>}
        <Badge>
          {p.counts.src} {p.counts.src === 1 ? 'file' : 'files'}
        </Badge>
        {p.settings.viaIR && <Badge>via-IR</Badge>}
        {guided.has(p.id) && (
          <Badge tone="accent">
            <BookOpen className="h-3 w-3" />
            Guide
          </Badge>
        )}
      </div>
    </Link>
  );
}

type Filter = 'all' | CatalogCategory;

export default function ContractsPage() {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const rawCategory = params.get('category');
  const filter: Filter = CATEGORY_ORDER.find((c) => c === rawCategory) ?? 'all';
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = 'Contracts - Smart Contract Playground';
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.key === '/' && !/input|textarea|select/i.test(target.tagName) && !target.isContentEditable) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const update = (next: { q?: string; category?: Filter }) => {
    const q = next.q ?? query;
    const category = next.category ?? filter;
    const out: Record<string, string> = {};
    if (q.trim()) out.q = q.trim();
    if (category !== 'all') out.category = category;
    setParams(out, { replace: true });
  };

  const visible = useMemo(() => catalog.projects.filter((p) => matches(p, query.trim())), [query]);
  const counts = useMemo(() => {
    const c: Partial<Record<CatalogCategory, number>> = {};
    for (const p of visible) c[p.category] = (c[p.category] ?? 0) + 1;
    return c;
  }, [visible]);

  const groups = CATEGORY_ORDER.filter((c) => filter === 'all' || c === filter)
    .map((c) => ({ category: c, projects: visible.filter((p) => p.category === c) }))
    .filter((g) => g.projects.length > 0);

  const options: { value: Filter; label: string }[] = [
    { value: 'all', label: `All ${visible.length}` },
    ...CATEGORY_ORDER.filter((c) => catalog.projects.some((p) => p.category === c)).map((c) => ({
      value: c as Filter,
      label: `${CATEGORY_LABELS[c]} ${counts[c] ?? 0}`,
    })),
  ];

  return (
    <div className="mx-auto max-w-[1180px] px-5 pb-20 pt-10 md:px-8">
      <PageHeader
        title="Contracts"
        description={
          <>
            {catalog.projects.length} open source repositories, each pinned to a commit with its compiler settings and libraries. Open one to read,
            build, deploy and call it. Edits fork it into your projects.
          </>
        }
      />

      <div className="mb-8 flex flex-col gap-3">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-s-faint" />
          <TextInput
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              update({ q: e.target.value });
            }}
            placeholder="Search by name, contract or topic"
            aria-label="Search contracts"
            className="pl-9 pr-12"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                update({ q: '' });
                searchRef.current?.focus();
              }}
              className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded text-s-faint hover:bg-s-raised hover:text-s-text"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
              <Kbd>/</Kbd>
            </span>
          )}
        </div>
        <div className="studio-scroll -mx-1 overflow-x-auto px-1 pb-1">
          <Segmented label="Category" value={filter} options={options} onChange={(v) => update({ category: v })} />
        </div>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={<Boxes className="h-5 w-5" />}
          title={`Nothing matches "${query.trim()}"`}
          body="Search looks at repository names, descriptions, the main contract and GitHub topics. Try a contract name like Escrow or a word like oracle."
          action={
            <Button
              onClick={() => {
                setQuery('');
                update({ q: '', category: 'all' });
              }}
            >
              Show every contract
            </Button>
          }
        />
      ) : (
        <div className="space-y-10">
          {groups.map((g) => (
            <section key={g.category} aria-labelledby={`cat-${g.category}`}>
              <div className="mb-3">
                <h2 id={`cat-${g.category}`} className="text-[15px] font-semibold text-s-text">
                  {CATEGORY_LABELS[g.category]} <span className="font-normal text-s-faint">{g.projects.length}</span>
                </h2>
                <p className="text-[13px] text-s-muted">{CATEGORY_BLURBS[g.category]}</p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {g.projects.map((p) => (
                  <ProjectCard key={p.id} p={p} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
