/**
 * /tutorials: guided reads of real contracts first, then the step-by-step web3
 * tutorials and the challenge track.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, GraduationCap, Layers, Trophy } from 'lucide-react';
import { tutorials } from '../../data/tutorials';
import { getProject } from '../catalog';
import { GUIDES, type Guide } from '../guides/data';
import { GuideCard, GuideIcon } from '../guides/GuideCard';
import { useStudio } from '../store';
import { Badge, ButtonLink, PageHeader, Segmented } from '../ui';

type Level = 'all' | 'beginner' | 'intermediate' | 'advanced';

function Featured({ guide }: { guide: Guide }) {
  const project = getProject(guide.projectId);
  const reached = useStudio((s) => s.guideProgress[guide.id] ?? -1) + 1;
  const started = reached > 0 && reached <= guide.steps.length;
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-s-line bg-s-panel p-5 sm:flex-row sm:items-center">
      <GuideIcon guide={guide} size="lg" />
      <div className="min-w-0 flex-1">
        <h3 className="text-[17px] font-semibold text-s-text">{guide.title}</h3>
        <p className="mt-1 text-[13.5px] text-s-muted">{guide.summary}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-s-faint">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {guide.minutes} min
          </span>
          <span>·</span>
          <span>{guide.steps.length} steps</span>
          <span>·</span>
          <span>{guide.level}</span>
          <span>·</span>
          <span>{project?.repo}</span>
        </p>
      </div>
      <ButtonLink
        to={started ? `/guides/${guide.id}?step=${reached}` : `/guides/${guide.id}`}
        variant="primary"
        className="shrink-0 self-start sm:self-center"
      >
        {started ? 'Resume' : 'Start'} <ArrowRight className="h-4 w-4" />
      </ButtonLink>
    </div>
  );
}

export default function TutorialsPage() {
  const [level, setLevel] = useState<Level>('all');

  useEffect(() => {
    document.title = 'Tutorials - Smart Contract Playground';
  }, []);

  const guides = GUIDES.filter((g) => level === 'all' || g.level.toLowerCase() === level);
  const classic = useMemo(() => tutorials.filter((t) => level === 'all' || t.difficulty === level), [level]);
  const [first, ...rest] = GUIDES;

  return (
    <div className="mx-auto max-w-[1080px] px-5 pb-20 pt-10 md:px-8">
      <PageHeader
        title="Tutorials"
        description="Read real contracts one excerpt at a time and check your understanding as you go, then build and deploy them in the workspace."
      />

      {level === 'all' && first && (
        <section aria-labelledby="start-here" className="mb-10">
          <h2 id="start-here" className="mb-3 text-[13px] font-medium text-s-muted">
            Start here
          </h2>
          <Featured guide={first} />
        </section>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-s-text">Guided contract reads</h2>
        <Segmented
          label="Level"
          value={level}
          onChange={setLevel}
          options={[
            { value: 'all', label: 'All' },
            { value: 'beginner', label: 'Beginner' },
            { value: 'intermediate', label: 'Intermediate' },
            { value: 'advanced', label: 'Advanced' },
          ]}
        />
      </div>
      {(level === 'all' ? rest : guides).length === 0 ? (
        <p className="rounded-xl border border-dashed border-s-line px-4 py-6 text-center text-[13px] text-s-muted">
          No guided read at this level yet. The web3 tutorials below cover it.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {(level === 'all' ? rest : guides).map((g) => (
            <GuideCard key={g.id} guide={g} />
          ))}
        </div>
      )}

      <section aria-labelledby="classic" className="mt-12">
        <div className="mb-1 flex items-center gap-2">
          <Layers className="h-4 w-4 text-s-faint" />
          <h2 id="classic" className="text-[15px] font-semibold text-s-text">
            Web3 tutorials
          </h2>
        </div>
        <p className="mb-4 text-[13px] text-s-muted">Step by step lessons with runnable code: wallets, tokens, NFTs and the frontend around them.</p>
        {classic.length === 0 ? (
          <p className="rounded-xl border border-dashed border-s-line px-4 py-6 text-center text-[13px] text-s-muted">No tutorial at this level.</p>
        ) : (
          <ul className="divide-y divide-s-line overflow-hidden rounded-xl border border-s-line bg-s-panel">
            {classic.map((t) => (
              <li key={t.id}>
                <Link to={`/tutorial/${t.id}`} className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-s-raised/60 focus-visible:bg-s-raised/60">
                  <GraduationCap className="h-4 w-4 shrink-0 text-s-faint" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-s-text">{t.title}</span>
                    <span className="block truncate text-[12.5px] text-s-muted">{t.description}</span>
                  </span>
                  <span className="hidden shrink-0 items-center gap-2 sm:flex">
                    <Badge>{t.difficulty}</Badge>
                    <span className="w-16 text-right text-[12px] text-s-faint">{t.estimatedTime}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-s-faint" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Link
        to="/learn"
        className="mt-6 flex items-center gap-4 rounded-xl border border-s-line bg-s-panel p-4 transition-colors hover:border-s-line-strong hover:bg-s-raised/60"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-s-raised text-s-muted">
          <Trophy className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-medium text-s-text">Challenges</span>
          <span className="block text-[12.5px] text-s-muted">Write the contract yourself and let the tests decide.</span>
        </span>
        <ArrowRight className="h-4 w-4 text-s-faint" />
      </Link>
    </div>
  );
}
