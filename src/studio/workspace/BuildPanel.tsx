/**
 * Build stage: what was compiled, with which settings, how big each contract
 * is against the 24 KiB limit, and every diagnostic with a jump to its line.
 */

import { AlertTriangle, CheckCircle2, Hammer, Loader2, Sparkles, XCircle } from 'lucide-react';
import type { CompileError } from '../../services/solidityCompiler';
import { cn } from '../../utils/helpers';
import { Badge, Button, EmptyState, Kbd } from '../ui';
import type { BuildState } from './types';

const SIZE_LIMIT = 24_576;

function bytes(hex: string) {
  return Math.max(0, hex.replace(/^0x/, '').length / 2);
}

export function BuildPanel({
  build,
  stale,
  entry,
  settings,
  onBuild,
  onJump,
  canJump,
  onAskFix,
  onDeploy,
  aiOn,
}: {
  build: BuildState;
  stale: boolean;
  entry: string;
  settings: { label: string; value: string }[];
  onBuild: () => void;
  onJump: (error: CompileError) => void;
  /** Whether a diagnostic's file is in the project tree, so it can be opened. */
  canJump: (file: string) => boolean;
  onAskFix: () => void;
  onDeploy: () => void;
  aiOn: boolean;
}) {
  const busy = build.status === 'loading' || build.status === 'compiling';
  const output = build.output;
  const diagnostics = [...(output?.errors ?? []), ...(output?.warnings ?? [])];

  return (
    <div className="studio-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-[860px] px-6 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold text-s-text">Build</h2>
            <p className="mt-0.5 truncate font-mono text-[12.5px] text-s-muted">{entry}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-[12px] text-s-faint sm:inline">
              <Kbd>Ctrl+S</Kbd> in the editor
            </span>
            <Button variant="primary" onClick={onBuild} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Hammer className="h-4 w-4" />}
              {busy ? build.progress ?? 'Building' : output ? 'Build again' : 'Build'}
            </Button>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-s-line bg-s-line sm:grid-cols-4">
          {settings.map((s) => (
            <div key={s.label} className="bg-s-panel px-3.5 py-2.5">
              <dt className="text-[11.5px] text-s-faint">{s.label}</dt>
              <dd className="mt-0.5 truncate font-mono text-[13px] text-s-text">{s.value}</dd>
            </div>
          ))}
        </dl>

        {busy && (
          <div className="mt-6 space-y-2" aria-busy="true">
            <div className="s-skeleton h-14 w-full" />
            <div className="s-skeleton h-14 w-full" />
          </div>
        )}

        {!busy && !output && (
          <div className="mt-6">
            <EmptyState
              icon={<Hammer className="h-5 w-5" />}
              title="Not built yet"
              body="Building fetches every import at its pinned commit, picks the solc release the pragmas accept, and compiles in your browser."
              action={
                <Button variant="primary" onClick={onBuild}>
                  Build {entry.split('/').pop()}
                </Button>
              }
            />
          </div>
        )}

        {!busy && output && (
          <>
            <div
              className={cn(
                'mt-6 flex items-start gap-3 rounded-xl border px-4 py-3',
                output.success ? 'border-s-ok/30 bg-s-ok/5' : 'border-s-err/30 bg-s-err/5'
              )}
            >
              {output.success ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-s-ok" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-s-err" />}
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium text-s-text">
                  {output.success
                    ? `${output.contracts.length} contract${output.contracts.length === 1 ? '' : 's'} built${output.compilerVersion ? ` with solc ${output.compilerVersion.split('+')[0]}` : ''}`
                    : `${output.errors.length} error${output.errors.length === 1 ? '' : 's'} stopped the build`}
                  {build.finishedAt && build.startedAt && (
                    <span className="ml-2 text-[12.5px] font-normal text-s-faint">{((build.finishedAt - build.startedAt) / 1000).toFixed(1)}s</span>
                  )}
                </p>
                {stale && <p className="mt-0.5 text-[12.5px] text-s-warn">Files changed since this build. Build again before deploying.</p>}
              </div>
              {output.success ? (
                <Button size="sm" variant="primary" onClick={onDeploy} disabled={stale}>
                  Deploy
                </Button>
              ) : (
                aiOn && (
                  <Button size="sm" onClick={onAskFix}>
                    <Sparkles className="h-3.5 w-3.5" />
                    Ask the assistant
                  </Button>
                )
              )}
            </div>

            {output.contracts.length > 0 && (
              <div className="mt-5 overflow-hidden rounded-xl border border-s-line">
                <table className="w-full text-left text-[13px]">
                  <thead className="bg-s-raised/60 text-[11.5px] text-s-faint">
                    <tr>
                      <th className="px-4 py-2 font-medium">Contract</th>
                      <th className="px-4 py-2 font-medium">Runtime size</th>
                      <th className="hidden px-4 py-2 font-medium sm:table-cell">Functions</th>
                      <th className="hidden px-4 py-2 font-medium md:table-cell">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-s-line bg-s-panel">
                    {output.contracts.map((c) => {
                      const size = bytes(c.deployedBytecode);
                      const pct = Math.min(100, (size / SIZE_LIMIT) * 100);
                      const deployable = bytes(c.bytecode) > 0;
                      return (
                        <tr key={`${c.source}:${c.name}`}>
                          <td className="px-4 py-2.5">
                            <span className="font-medium text-s-text">{c.name}</span>
                            {!deployable && <Badge className="ml-2">abstract or interface</Badge>}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <span className="w-20 font-mono text-[12.5px] text-s-muted">{size.toLocaleString()} B</span>
                              <span className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-s-raised sm:block" title={`${pct.toFixed(0)}% of the 24 KiB limit`}>
                                <span className={cn('block h-full rounded-full', size > SIZE_LIMIT ? 'bg-s-err' : pct > 80 ? 'bg-s-warn' : 'bg-s-ok')} style={{ width: `${pct}%` }} />
                              </span>
                            </div>
                          </td>
                          <td className="hidden px-4 py-2.5 text-s-muted sm:table-cell">{c.abi.filter((a) => a.type === 'function').length}</td>
                          <td className="hidden max-w-[260px] truncate px-4 py-2.5 font-mono text-[12px] text-s-faint md:table-cell">{c.source}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {build.missing.length > 0 && (
              <div className="mt-5 rounded-xl border border-s-warn/30 bg-s-warn/5 px-4 py-3">
                <p className="text-[13px] font-medium text-s-text">{build.missing.length} import{build.missing.length === 1 ? '' : 's'} could not be fetched</p>
                <ul className="mt-1.5 space-y-1 font-mono text-[12px] text-s-muted">
                  {build.missing.slice(0, 12).map((m) => (
                    <li key={m.unit}>
                      {m.unit} <span className="text-s-faint">from {m.importer}: {m.message}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {diagnostics.length > 0 && (
              <ul className="mt-5 space-y-2">
                {diagnostics.map((d, i) => (
                  <li key={i} className="overflow-hidden rounded-xl border border-s-line bg-s-panel">
                    <div className="flex items-center gap-2 border-b border-s-line px-3.5 py-2">
                      {d.type === 'error' ? <XCircle className="h-4 w-4 shrink-0 text-s-err" /> : <AlertTriangle className="h-4 w-4 shrink-0 text-s-warn" />}
                      <span className="min-w-0 flex-1 truncate text-[13px] text-s-text">{d.message}</span>
                      {d.sourceLocation?.file && !canJump(d.sourceLocation.file) && (
                        <span className="shrink-0 font-mono text-[11.5px] text-s-faint" title={d.sourceLocation.file}>
                          {d.sourceLocation.file.split('/').pop()}
                        </span>
                      )}
                      {d.sourceLocation?.file && canJump(d.sourceLocation.file) && (
                        <button type="button" onClick={() => onJump(d)} className="shrink-0 rounded-md px-2 py-0.5 font-mono text-[11.5px] text-s-accent hover:bg-s-accent-soft">
                          {d.sourceLocation.file.split('/').pop()}
                        </button>
                      )}
                    </div>
                    {d.formattedMessage && <pre className="studio-scroll overflow-x-auto px-3.5 py-2.5 font-mono text-[11.5px] leading-relaxed text-s-muted">{d.formattedMessage.trim()}</pre>}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
