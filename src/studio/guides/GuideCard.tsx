import { Link } from 'react-router-dom';
import { Bot, Lock, Rocket, ShieldAlert, type LucideIcon } from 'lucide-react';
import { getProject } from '../catalog';
import { useStudio } from '../store';
import { buttonClass } from '../buttonStyles';
import type { Guide } from './data';

const ICONS: Record<string, LucideIcon> = {
  'fee-ramp-hook': Rocket,
  'circuit-breaker-hook': ShieldAlert,
  'x402-payment-hook': Bot,
  'escrow-state-machine': Lock,
};

export function GuideIcon({ guide, size = 'md' }: { guide: Guide; size?: 'md' | 'lg' }) {
  const Icon = ICONS[guide.id] ?? Rocket;
  return (
    <span
      className={
        size === 'lg'
          ? 'grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-s-accent-soft text-s-accent'
          : 'grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-s-accent-soft text-s-accent'
      }
    >
      <Icon className={size === 'lg' ? 'h-6 w-6' : 'h-5 w-5'} />
    </span>
  );
}

/** Steps reached, for a progress label: 0 when never opened. */
function useGuideReached(guide: Guide): number {
  return useStudio((s) => s.guideProgress[guide.id] ?? -1) + 1;
}

export function GuideCard({ guide }: { guide: Guide }) {
  const project = getProject(guide.projectId);
  const reached = useGuideReached(guide);
  const finished = reached > guide.steps.length;
  const action = finished ? 'Review' : reached > 0 ? 'Resume' : 'Open';
  const to = reached > 0 && !finished ? `/guides/${guide.id}?step=${Math.min(reached, guide.steps.length)}` : `/guides/${guide.id}`;
  return (
    <Link
      to={to}
      className="group flex items-start gap-3.5 rounded-xl border border-s-line bg-s-panel p-4 transition-colors hover:border-s-line-strong hover:bg-s-raised/60 focus-visible:border-s-accent"
    >
      <GuideIcon guide={guide} />
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] text-s-faint">
          {guide.level} · {project?.title ?? guide.projectId}
        </span>
        <span className="mt-0.5 block text-[15px] font-medium text-s-text">{guide.title}</span>
        <span className="mt-1 line-clamp-2 block text-[13px] leading-snug text-s-muted">{guide.summary}</span>
        {reached > 0 && (
          <span className="mt-2 flex items-center gap-2 text-[11.5px] text-s-faint">
            <span className="h-1 w-20 overflow-hidden rounded-full bg-s-line">
              <span className="block h-full rounded-full bg-s-accent" style={{ width: `${Math.min(100, (Math.min(reached, guide.steps.length + 1) - 1) / guide.steps.length * 100)}%` }} />
            </span>
            {finished ? 'Finished' : `Step ${Math.min(reached, guide.steps.length)} of ${guide.steps.length}`}
          </span>
        )}
      </span>
      <span className={buttonClass('secondary', 'sm', 'shrink-0 group-hover:border-s-line-strong')}>{action}</span>
    </Link>
  );
}
