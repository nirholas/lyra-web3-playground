/**
 * ✨ built by nich
 * 🌐 GitHub: github.com/nirholas
 * 💫 You're part of something special 🎪
 */

/**
 * AboutPage.tsx: what the playground is, what runs where, and who makes it.
 * Every count is read from the data the site ships, so it cannot drift.
 */
import type { ReactNode } from 'react';
import { ArrowRight, BookOpen, Boxes, Cpu, Github, Hammer, Languages, Sparkles } from 'lucide-react';
import { useSEO } from '@/hooks/useSEO';
import { catalog } from '@/studio/catalog';
import { GUIDES } from '@/studio/guides/data';
import { ButtonLink } from '@/studio/ui';
import { buttonClass } from '@/studio/buttonStyles';
import { contractTemplates } from '@/utils/contractTemplates';
import { tutorials } from '@/data/tutorials';
import { languages } from '@/stores/i18nStore';

const REPO = 'https://github.com/nirholas/smart-contract-playground';

const stats: { value: number; label: string }[] = [
  { value: catalog.projects.length, label: 'open source repositories' },
  { value: contractTemplates.length, label: 'contract templates' },
  { value: GUIDES.length + tutorials.length, label: 'guides and tutorials' },
  { value: languages.length, label: 'interface languages' },
];

const pieces: { icon: ReactNode; title: string; body: string }[] = [
  {
    icon: <Hammer />,
    title: 'Compiler in the tab',
    body: 'solc runs in a Web Worker. Pick any release from 0.5 up, or let each repository build with its own foundry.toml settings.',
  },
  {
    icon: <Cpu />,
    title: 'An Ethereum VM in the tab',
    body: 'Contracts deploy to an in-browser EVM on the Cancun hardfork with funded test accounts. Nothing leaves your machine and nothing costs gas.',
  },
  {
    icon: <Boxes />,
    title: 'Real contracts, pinned',
    body: 'Every public Solidity repository by nich, pinned to a commit with its libraries resolved. Uniswap v4 hooks deploy with a PoolManager and a mined hook address.',
  },
  {
    icon: <BookOpen />,
    title: 'Guided reads',
    body: 'Walk through a real contract one excerpt at a time, answer a check question at each step, then build and deploy what you just read.',
  },
  {
    icon: <Sparkles />,
    title: 'An assistant that knows the file',
    body: 'Ask about the open contract, fix a compiler error or describe a new one. Proposed edits arrive as a diff you apply or discard.',
  },
  {
    icon: <Languages />,
    title: 'Open to everyone',
    body: 'No account and no wallet. Projects and settings stay in this browser, with an export when you want to move them.',
  },
];

export default function AboutPage() {
  useSEO({
    title: 'About Smart Contract Playground',
    description:
      'Smart Contract Playground compiles and deploys Solidity in your browser, with real open source contracts, guided reads and an AI assistant. Free, no account.',
    path: '/about',
  });

  return (
    <div className="studio-grid min-h-full">
      <div className="mx-auto max-w-[920px] px-5 pb-20 pt-14 md:px-8 md:pt-20">
        <p className="text-[13px] font-medium text-s-accent">About</p>
        <h1 className="mt-2 max-w-2xl text-[32px] font-semibold leading-tight tracking-tight text-s-text md:text-[40px]">
          A place to read, build and deploy real smart contracts without installing anything.
        </h1>
        <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-s-muted">
          Smart Contract Playground is a free learning tool made by{' '}
          <a href="https://x.com/nichxbt" target="_blank" rel="noopener noreferrer" className="font-medium text-s-text underline decoration-s-line-strong underline-offset-2 hover:decoration-s-accent">
            nich (@nichxbt)
          </a>
          . Everything runs in your browser tab: the compiler, the chain and your projects.
        </p>
        <div className="mt-7 flex flex-wrap gap-2.5">
          <ButtonLink to="/" variant="primary">
            Start building <ArrowRight className="h-4 w-4" />
          </ButtonLink>
          <a href={REPO} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary', 'md')}>
            <Github className="h-4 w-4" /> Source on GitHub
          </a>
        </div>

        <dl className="mt-14 grid grid-cols-2 overflow-hidden rounded-xl border border-s-line bg-s-panel md:grid-cols-4">
          {stats.map((s, i) => (
            <div key={s.label} className={`px-5 py-5 ${i > 0 ? 'border-s-line md:border-l' : ''} ${i % 2 === 1 ? 'border-l' : ''} ${i >= 2 ? 'border-t md:border-t-0' : ''}`}>
              <dt className="text-[12.5px] text-s-muted">{s.label}</dt>
              <dd className="mt-1 text-[28px] font-semibold tabular-nums tracking-tight text-s-text">{s.value}</dd>
            </div>
          ))}
        </dl>

        <section aria-labelledby="about-how" className="mt-16">
          <h2 id="about-how" className="text-[20px] font-semibold tracking-tight text-s-text">
            How it works
          </h2>
          <p className="mt-1 text-[14px] text-s-muted">Six pieces, all in the page you are reading.</p>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pieces.map((p) => (
              <div key={p.title} className="rounded-xl border border-s-line bg-s-panel p-5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-s-accent-soft text-s-accent [&>svg]:h-[18px] [&>svg]:w-[18px]">{p.icon}</span>
                <h3 className="mt-4 text-[15px] font-medium text-s-text">{p.title}</h3>
                <p className="mt-1 text-[13.5px] leading-relaxed text-s-muted">{p.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="about-maker" className="mt-16 grid gap-6 rounded-xl border border-s-line bg-s-panel p-6 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <h2 id="about-maker" className="text-[17px] font-semibold text-s-text">
              Made by nich
            </h2>
            <p className="mt-1 max-w-xl text-[14px] leading-relaxed text-s-muted">
              The source is public on GitHub under an all rights reserved license. Issues and suggestions are welcome, and the contribution guide explains how
              to propose a change.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="https://github.com/nirholas" target="_blank" rel="noopener noreferrer" className={buttonClass('secondary', 'md')}>
              <Github className="h-4 w-4" /> GitHub
            </a>
            <a href="https://x.com/nichxbt" target="_blank" rel="noopener noreferrer" className={buttonClass('secondary', 'md')}>
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
              @nichxbt
            </a>
            <ButtonLink to="/contribute">Contribution guide</ButtonLink>
          </div>
        </section>
      </div>
    </div>
  );
}
