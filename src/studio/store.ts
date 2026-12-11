/**
 * Studio state kept in this browser: saved projects, the setup checklist and
 * settings. Nothing here leaves the browser.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ProjectKind = 'repo' | 'local';

export interface SavedProject {
  id: string;
  name: string;
  kind: ProjectKind;
  /** Catalog id for repo projects. */
  repoId?: string;
  /** Edited or created files, by unit path. Repo projects store only the files the user changed. */
  files: Record<string, string>;
  /** File shown when the project opens. */
  openFile: string;
  createdAt: number;
  updatedAt: number;
}

export interface StudioSettings {
  editorFontSize: number;
  wordWrap: boolean;
  minimap: boolean;
  compilerOverride: string;
  optimizerRunsOverride: number | null;
  assistantEnabled: boolean;
  autoOpenConsole: boolean;
  confirmBeforeApply: boolean;
}

export interface SetupState {
  assistantChecked: boolean;
  compiled: boolean;
  deployed: boolean;
  tutorialStarted: boolean;
}

/** How the new-project dialog opens: which option is selected and any prompt already typed. */
export interface NewProjectSeed {
  kind: 'blank' | 'counter' | 'erc20' | 'erc721' | 'repo' | 'ai';
  prompt?: string;
  repoId?: string;
}

interface StudioState {
  projects: SavedProject[];
  settings: StudioSettings;
  setup: SetupState;
  newProjectOpen: boolean;
  newProjectSeed: NewProjectSeed | null;
  /** Guide progress: guide id to the index of the furthest step reached. */
  guideProgress: Record<string, number>;
  setNewProjectOpen: (open: boolean, seed?: NewProjectSeed) => void;
  createProject: (p: Omit<SavedProject, 'id' | 'createdAt' | 'updatedAt'>) => SavedProject;
  updateProject: (id: string, patch: Partial<Omit<SavedProject, 'id'>>) => void;
  writeFile: (id: string, path: string, content: string) => void;
  deleteProject: (id: string) => void;
  updateSettings: (patch: Partial<StudioSettings>) => void;
  markSetup: (key: keyof SetupState) => void;
  setGuideProgress: (guideId: string, step: number) => void;
}

export const DEFAULT_SETTINGS: StudioSettings = {
  editorFontSize: 13,
  wordWrap: false,
  minimap: false,
  compilerOverride: '',
  optimizerRunsOverride: null,
  assistantEnabled: true,
  autoOpenConsole: true,
  confirmBeforeApply: true,
};

function slugId(name: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'project';
  return `${base}-${Math.random().toString(36).slice(2, 7)}`;
}

export const useStudio = create<StudioState>()(
  persist(
    (set) => ({
      projects: [],
      settings: DEFAULT_SETTINGS,
      setup: { assistantChecked: false, compiled: false, deployed: false, tutorialStarted: false },
      newProjectOpen: false,
      newProjectSeed: null,
      guideProgress: {},
      setNewProjectOpen: (open, seed) => set({ newProjectOpen: open, newProjectSeed: open ? seed ?? null : null }),
      createProject: (p) => {
        const now = Date.now();
        const project: SavedProject = { ...p, id: slugId(p.name), createdAt: now, updatedAt: now };
        set((s) => ({ projects: [project, ...s.projects] }));
        return project;
      },
      updateProject: (id, patch) =>
        set((s) => ({
          projects: s.projects.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p)),
        })),
      writeFile: (id, path, content) =>
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === id ? { ...p, files: { ...p.files, [path]: content }, updatedAt: Date.now() } : p
          ),
        })),
      deleteProject: (id) => set((s) => ({ projects: s.projects.filter((p) => p.id !== id) })),
      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      markSetup: (key) => set((s) => (s.setup[key] ? s : { setup: { ...s.setup, [key]: true } })),
      setGuideProgress: (guideId, step) =>
        set((s) => ({ guideProgress: { ...s.guideProgress, [guideId]: Math.max(step, s.guideProgress[guideId] ?? 0) } })),
    }),
    {
      name: 'studio-v1',
      partialize: (s) => ({ projects: s.projects, settings: s.settings, setup: s.setup, guideProgress: s.guideProgress }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<StudioState>;
        return { ...current, ...p, settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) } };
      },
    }
  )
);
