/**
 * The workspace's view of a project. A catalog repository opened from
 * /contracts/:id is read straight from its pinned commit; a saved project
 * (/workspace/:id) layers the user's edits over that commit, or holds its own
 * files when it was started in the browser.
 */

import { useEffect, useMemo, useState } from 'react';
import { getProject, type CatalogProject } from '../catalog';
import { fetchPinned } from '../lib/repoSources';
import type { BuildSettings } from '../lib/buildProject';
import type { ProjectSourceInfo } from '../lib/importResolver';
import { useStudio, type SavedProject } from '../store';

export interface WorkspaceModel {
  /** Session key: the saved project id, or catalog:<id> for a pinned view. */
  key: string;
  title: string;
  catalogProject?: CatalogProject;
  saved?: SavedProject;
  source: ProjectSourceInfo;
  settings: BuildSettings;
  /** Every file the tree shows, sorted. */
  paths: string[];
  /** Files written in the browser, by path. */
  overrides: Record<string, string>;
  openFile: string;
}

const RAW = 'https://raw.githubusercontent.com';

export function pinnedUrl(project: ProjectSourceInfo, path: string): string {
  const full = [project.root, path].filter(Boolean).join('/').replace(/\/+/g, '/');
  return `${RAW}/${project.repo}/${project.sha}/${full}`;
}

const LOCAL_SETTINGS: BuildSettings = { solc: null, evmVersion: null, viaIR: false, optimizer: true, runs: 200 };

export function useWorkspaceModel(kind: 'catalog' | 'saved', id: string): WorkspaceModel | null {
  const saved = useStudio((s) => (kind === 'saved' ? s.projects.find((p) => p.id === id) : undefined));
  return useMemo(() => {
    if (kind === 'catalog') {
      const project = getProject(id);
      if (!project) return null;
      return {
        key: `catalog:${project.id}`,
        title: project.title,
        catalogProject: project,
        source: project,
        settings: project.settings,
        paths: project.files.map((f) => f.path).sort(),
        overrides: {},
        openFile: project.main,
      };
    }
    if (!saved) return null;
    const project = saved.kind === 'repo' && saved.repoId ? getProject(saved.repoId) : undefined;
    if (project) {
      const paths = new Set(project.files.map((f) => f.path));
      for (const p of Object.keys(saved.files)) paths.add(p);
      return {
        key: saved.id,
        title: saved.name,
        catalogProject: project,
        saved,
        source: project,
        settings: project.settings,
        paths: [...paths].sort(),
        overrides: saved.files,
        openFile: saved.openFile,
      };
    }
    const files = Object.keys(saved.files);
    return {
      key: saved.id,
      title: saved.name,
      saved,
      source: {
        repo: '',
        sha: '',
        root: '',
        remappings: [],
        mounts: {},
        files: files.map((path) => ({ path, size: saved.files[path].length, kind: 'src' as const })),
      },
      settings: LOCAL_SETTINGS,
      paths: files.sort(),
      overrides: saved.files,
      openFile: saved.openFile,
    };
  }, [kind, id, saved]);
}

export type FileContent = { status: 'loading' } | { status: 'ready'; content: string } | { status: 'error'; message: string };

/** The text of one workspace file: the browser copy when there is one, else the pinned commit's. */
export function useFileContent(model: WorkspaceModel | null, path: string | null): FileContent {
  const override = model && path ? model.overrides[path] : undefined;
  const [remote, setRemote] = useState<{ key: string; state: FileContent } | null>(null);
  const remoteKey = model && path && override === undefined && model.source.repo ? pinnedUrl(model.source, path) : null;

  useEffect(() => {
    if (!remoteKey) return;
    let cancelled = false;
    setRemote({ key: remoteKey, state: { status: 'loading' } });
    fetchPinned(remoteKey).then(
      (content) => !cancelled && setRemote({ key: remoteKey, state: { status: 'ready', content } }),
      (error: unknown) =>
        !cancelled &&
        setRemote({ key: remoteKey, state: { status: 'error', message: error instanceof Error ? error.message : String(error) } })
    );
    return () => {
      cancelled = true;
    };
  }, [remoteKey]);

  if (!model || !path) return { status: 'error', message: 'No file is open.' };
  if (override !== undefined) return { status: 'ready', content: override };
  if (!remoteKey) return { status: 'error', message: `${path} is not in this project.` };
  if (remote?.key === remoteKey) return remote.state;
  return { status: 'loading' };
}

/** Read a file's current text without a hook, for builds and the assistant. */
export async function readWorkspaceFile(model: WorkspaceModel, path: string): Promise<string> {
  const override = model.overrides[path];
  if (override !== undefined) return override;
  if (!model.source.repo) throw new Error(`${path} is not in this project.`);
  return fetchPinned(pinnedUrl(model.source, path));
}
