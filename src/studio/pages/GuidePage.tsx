/**
 * /guides/:guideId walks through a real contract one excerpt at a time. Each
 * step shows the pinned source beside the explanation and ends with a question;
 * the last step opens the repository in the workspace to build and deploy it.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Check, ExternalLink, GraduationCap, RotateCcw, X } from 'lucide-react';
import { cn } from '../../utils/helpers';
import { getProject } from '../catalog';
import { getGuide, locateExcerpt, type GuideStep } from '../guides/data';
import { fetchPinned } from '../lib/repoSources';
import { tokenizeLines, TOKEN_CLASS } from '../lib/solidityTokens';
import { useStudio } from '../store';
import { Badge, Button, ButtonLink, EmptyState, Skeleton } from '../ui';
import { pinnedUrl } from '../workspace/model';

/** Inline `code` in guide prose. */
function Prose({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g);
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith('`') && part.endsWith('`') ? (
          <code key={i} className="rounded bg-s-raised px-1 py-0.5 font-mono text-[0.86em] text-s-text">
            {part.slice(1, -1)}
          </code>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

type Excerpt = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; lines: string[]; start: number };

const CONTEXT = 2;

function useExcerpt(url: string, step: GuideStep): Excerpt {
  const [state, setState] = useState<Excerpt>({ status: 'loading' });
  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    fetchPinned(url).then(
      (content) => {
        if (!live) return;
        const range = locateExcerpt(content, step.from, step.to);
        if (!range) {
          setState({ status: 'error', message: 'The excerpt is not in the pinned file.' });
          return;
        }
        const all = content.split('\n');
        const first = Math.max(1, range.start - CONTEXT);
        const last = Math.min(all.length, range.end + CONTEXT);
        setState({ status: 'ready', lines: all.slice(first - 1, last), start: first });
      },
      (error: unknown) => live && setState({ status: 'error', message: error instanceof Error ? error.message : String(error) })
    );
    return () => {
      live = false;
    };
  }, [url, step.from, step.to]);
  return state;
}

function CodeExcerpt({ url, step, githubUrl, onRetry }: { url: string; step: GuideStep; githubUrl: string; onRetry: () => void }) {
  const excerpt = useExcerpt(url, step);
  const tokens = useMemo(() => (excerpt.status === 'ready' ? tokenizeLines(excerpt.lines.join('\n')) : []), [excerpt]);
  const focus = excerpt.status === 'ready' ? { from: excerpt.start + CONTEXT, to: excerpt.start + excerpt.lines.length - 1 - CONTEXT } : null;

  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-s-line bg-s-sunken">
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-s-line px-3">
        <span className="truncate font-mono text-[12px] text-s-muted">{step.file}</span>
        <a href={githubUrl} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-[12px] text-s-faint hover:text-s-text">
          {focus ? `Lines ${focus.from} to ${focus.to}` : 'GitHub'}
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
      <div className="studio-scroll min-h-0 flex-1 overflow-auto py-2">
        {excerpt.status === 'loading' && (
          <div className="space-y-2 px-4 py-2">
            {[70, 55, 82, 40, 64, 48, 76].map((width, i) => (
              <div key={i} style={{ width: `${width}%` }}>
                <Skeleton className="h-3.5" />
              </div>
            ))}
          </div>
        )}
        {excerpt.status === 'error' && (
          <div className="p-4">
            <EmptyState
              title="Could not load the source"
              body={<>GitHub did not return {step.file}: {excerpt.message}</>}
              action={
                <Button size="sm" onClick={onRetry}>
                  <RotateCcw className="h-3.5 w-3.5" /> Try again
                </Button>
              }
            />
          </div>
        )}
        {excerpt.status === 'ready' && (
          <pre className="font-mono text-[12.5px] leading-[1.6]">
            {tokens.map((line, i) => {
              const n = excerpt.start + i;
              const inFocus = focus && n >= focus.from && n <= focus.to;
              return (
                <div key={n} className={cn('flex pr-4', inFocus ? 'bg-s-accent-soft/60' : 'opacity-45')}>
                  <span className={cn('w-12 shrink-0 select-none pr-3 text-right text-s-faint', inFocus && 'border-l-2 border-s-accent')}>{n}</span>
                  <code className="whitespace-pre text-s-text">
                    {line.length === 0 ? ' ' : line.map((t, j) => (
                      <span key={j} className={TOKEN_CLASS[t.kind]}>
                        {t.text}
                      </span>
                    ))}
                  </code>
                </div>
              );
            })}
          </pre>
        )}
      </div>
    </div>
  );
}

function Quiz({ step, picked, onPick }: { step: GuideStep; picked: number | null; onPick: (i: number) => void }) {
  const q = step.question;
  const answered = picked !== null;
  return (
    <fieldset className="rounded-xl border border-s-line bg-s-panel p-4">
      <legend className="sr-only">Check your understanding</legend>
      <p className="mb-3 text-[13px] font-medium text-s-muted">Check your understanding</p>
      <p className="mb-3 text-[15px] font-medium text-s-text">{q.prompt}</p>
      <div className="space-y-1.5" role="radiogroup">
        {q.choices.map((choice, i) => {
          const isAnswer = i === q.answer;
          const isPicked = i === picked;
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={isPicked}
              disabled={answered}
              onClick={() => onPick(i)}
              className={cn(
                'flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left text-[14px] transition-colors',
                !answered && 'border-s-line text-s-text hover:border-s-line-strong hover:bg-s-raised focus-visible:border-s-accent',
                answered && isAnswer && 'border-s-ok/50 bg-s-ok/10 text-s-text',
                answered && isPicked && !isAnswer && 'border-s-err/50 bg-s-err/10 text-s-text',
                answered && !isAnswer && !isPicked && 'border-s-line text-s-faint'
              )}
            >
              <span
                className={cn(
                  'mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border text-[10px]',
                  answered && isAnswer ? 'border-s-ok bg-s-ok text-white' : answered && isPicked ? 'border-s-err bg-s-err text-white' : 'border-s-line-strong'
                )}
              >
                {answered && isAnswer && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                {answered && isPicked && !isAnswer && <X className="h-2.5 w-2.5" strokeWidth={3} />}
              </span>
              <Prose text={choice} />
            </button>
          );
        })}
      </div>
      {answered && (
        <p className={cn('mt-3 text-[13.5px]', picked === q.answer ? 'text-s-ok' : 'text-s-muted')} role="status">
          <span className="font-medium">{picked === q.answer ? 'Correct. ' : 'Not quite. '}</span>
          <span className="text-s-muted">
            <Prose text={q.explain} />
          </span>
        </p>
      )}
    </fieldset>
  );
}

export default function GuidePage() {
  const { guideId = '' } = useParams();
  const guide = getGuide(guideId);
  const project = guide ? getProject(guide.projectId) : undefined;
  const [params, setParams] = useSearchParams();
  const setGuideProgress = useStudio((s) => s.setGuideProgress);
  const markSetup = useStudio((s) => s.markSetup);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [retry, setRetry] = useState(0);

  const total = guide?.steps.length ?? 0;
  const raw = Number(params.get('step') ?? '1');
  const index = Number.isInteger(raw) ? Math.min(Math.max(raw, 1), total + 1) - 1 : 0;
  const done = index >= total;

  useEffect(() => {
    if (!guide) return;
    document.title = `${guide.title} - Smart Contract Playground`;
    markSetup('tutorialStarted');
  }, [guide, markSetup]);

  useEffect(() => {
    if (guide) setGuideProgress(guide.id, index);
  }, [guide, index, setGuideProgress]);

  if (!guide || !project) {
    return (
      <div className="grid h-full place-items-center p-6">
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="No guide by that name"
          body="The tutorials page lists every guide."
          action={
            <ButtonLink to="/tutorials" variant="primary">
              Browse tutorials
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const go = (i: number) => setParams(i === 0 ? {} : { step: String(i + 1) });
  const correct = guide.steps.filter((s, i) => answers[i] === s.question.answer).length;
  const step = guide.steps[Math.min(index, total - 1)];
  const url = pinnedUrl(project, step.file);
  const githubUrl = `${project.url}/blob/${project.sha}/${[project.root, step.file].filter(Boolean).join('/')}`;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-s-line px-4 py-3 md:px-6">
        <Link to="/tutorials" className="inline-flex items-center gap-1.5 text-[13px] text-s-muted hover:text-s-text">
          <ArrowLeft className="h-3.5 w-3.5" /> Tutorials
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-s-text">{guide.title}</h1>
        <ol className="flex items-center gap-1" aria-label="Steps">
          {guide.steps.map((s, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => go(i)}
                aria-label={`Step ${i + 1}: ${s.title}`}
                aria-current={i === index ? 'step' : undefined}
                className={cn(
                  'h-1.5 w-6 rounded-full transition-colors',
                  i === index ? 'bg-s-accent' : answers[i] !== undefined ? 'bg-s-accent/45 hover:bg-s-accent/70' : 'bg-s-line-strong hover:bg-s-faint'
                )}
              />
            </li>
          ))}
        </ol>
        <span className="text-[12px] tabular-nums text-s-faint">{done ? 'Done' : `${index + 1} / ${total}`}</span>
      </header>

      {done ? (
        <div className="studio-scroll flex-1 overflow-y-auto">
          <div className="mx-auto max-w-xl px-6 py-16 text-center">
            <div className="mx-auto mb-5 grid h-12 w-12 place-items-center rounded-full bg-s-accent-soft text-s-accent">
              <GraduationCap className="h-6 w-6" />
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-s-text">You read {project.title}</h2>
            <p className="mt-2 text-[15px] text-s-muted">
              {Object.keys(answers).length === 0
                ? 'Now build it and deploy it to the EVM running in this tab.'
                : `${correct} of ${total} answered correctly. Now build it and deploy it to the EVM running in this tab.`}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <ButtonLink to={`/contracts/${project.id}`} variant="primary">
                Open in the workspace <ArrowRight className="h-4 w-4" />
              </ButtonLink>
              <Button onClick={() => { setAnswers({}); go(0); }}>
                <RotateCcw className="h-4 w-4" /> Start over
              </Button>
              <ButtonLink to="/tutorials" variant="ghost">
                More guides
              </ButtonLink>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(340px,440px)_1fr] lg:overflow-hidden">
          <section className="studio-scroll flex flex-col gap-5 p-5 md:p-6 lg:overflow-y-auto" aria-labelledby="step-title">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="accent">{guide.level}</Badge>
              <Badge>{project.title}</Badge>
            </div>
            <div>
              <p className="text-[12px] font-medium uppercase tracking-wide text-s-faint">Step {index + 1}</p>
              <h2 id="step-title" className="mt-1 text-xl font-semibold tracking-tight text-s-text">
                {step.title}
              </h2>
            </div>
            <div className="space-y-3 text-[14.5px] leading-relaxed text-s-muted">
              {step.body.map((p, i) => (
                <p key={i}>
                  <Prose text={p} />
                </p>
              ))}
            </div>
            <Quiz key={index} step={step} picked={answers[index] ?? null} onPick={(i) => setAnswers((a) => ({ ...a, [index]: i }))} />
            <div className="mt-auto flex items-center justify-between gap-2 pt-2">
              <Button variant="ghost" onClick={() => go(index - 1)} disabled={index === 0}>
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
              <Button variant={answers[index] !== undefined ? 'primary' : 'secondary'} onClick={() => go(index + 1)}>
                {index === total - 1 ? 'Finish' : answers[index] !== undefined ? 'Next' : 'Skip'} <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </section>
          <div className="flex min-h-[420px] flex-col p-4 pt-0 md:p-6 md:pt-0 lg:min-h-0 lg:pl-0 lg:pt-6">
            <CodeExcerpt key={`${url}:${retry}`} url={url} step={step} githubUrl={githubUrl} onRetry={() => setRetry((r) => r + 1)} />
          </div>
        </div>
      )}
    </div>
  );
}
