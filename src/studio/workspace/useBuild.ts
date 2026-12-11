/**
 * Build the open file of a workspace and record the result in its session:
 * build state, terminal lines and the setup checklist.
 */

import { useCallback } from 'react';
import { buildProject, BuildError } from '../lib/buildProject';
import { catalog } from '../catalog';
import { useStudio } from '../store';
import type { WorkspaceModel } from './model';
import { fingerprint, useSessions } from './session';
import { errorsAsText } from './types';

export function buildFingerprint(model: WorkspaceModel, entry: string, compilerOverride: string, runs: number | null): string {
  return fingerprint(model.overrides, `${model.key}|${entry}|${compilerOverride}|${runs ?? ''}`);
}

export function useBuild(model: WorkspaceModel) {
  const settings = useStudio((s) => s.settings);
  const markSetup = useStudio((s) => s.markSetup);

  return useCallback(
    async (entry: string) => {
      const { patch, log, sessions } = useSessions.getState();
      const key = model.key;
      if (sessions[key]?.build.status === 'loading' || sessions[key]?.build.status === 'compiling') return;
      const print = buildFingerprint(model, entry, settings.compilerOverride, settings.optimizerRunsOverride);
      const startedAt = Date.now();
      patch(key, (s) => ({
        build: { status: 'loading', progress: 'Resolving imports', missing: [], startedAt, target: entry },
        consoleOpen: settings.autoOpenConsole ? true : s.consoleOpen,
      }));
      log(key, 'info', `Building ${entry}`);
      try {
        const result = await buildProject({
          project: model.source,
          dependencies: catalog.dependencies,
          settings: model.settings,
          entries: [entry],
          overrides: model.overrides,
          compilerOverride: settings.compilerOverride || null,
          runsOverride: settings.optimizerRunsOverride,
          onProgress: (progress) =>
            patch(key, (s) => ({
              build: { ...s.build, status: progress.startsWith('Compiling') ? 'compiling' : 'loading', progress },
            })),
        });
        const { output } = result;
        const finishedAt = Date.now();
        const seconds = ((finishedAt - startedAt) / 1000).toFixed(1);
        patch(key, {
          build: { status: output.success ? 'done' : 'failed', output, missing: result.missing, startedAt, finishedAt, target: entry, progress: undefined },
          builtFingerprint: output.success ? print : null,
        });
        for (const w of output.warnings.slice(0, 20)) log(key, 'warn', w.message, w.formattedMessage);
        if (output.success) {
          markSetup('compiled');
          const names = output.contracts.map((c) => c.name).join(', ');
          log(
            key,
            'ok',
            `Built ${output.contracts.length} contract${output.contracts.length === 1 ? '' : 's'} with solc ${result.version}${result.viaIR ? ' via IR' : ''} in ${seconds}s`,
            `${names}\n${result.sourceCount} sources${result.evmVersion ? `, EVM ${result.evmVersion}` : ''}`
          );
        } else {
          log(key, 'err', `Build failed with ${output.errors.length} error${output.errors.length === 1 ? '' : 's'}`, errorsAsText(output.errors, result.missing));
        }
      } catch (error) {
        const message = error instanceof BuildError || error instanceof Error ? error.message : String(error);
        patch(key, {
          build: { status: 'failed', missing: [], startedAt, finishedAt: Date.now(), target: entry, progress: undefined, output: { success: false, contracts: [], errors: [{ type: 'error', severity: 'error', message, formattedMessage: message }], warnings: [], compilerVersion: '' } },
          builtFingerprint: null,
        });
        log(key, 'err', 'Build could not start', message);
      }
    },
    [model, settings, markSetup]
  );
}
