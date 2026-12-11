// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { GUIDES, locateExcerpt } from '../src/studio/guides/data';
import { getProject } from '../src/studio/catalog';
import { pinnedUrl } from '../src/studio/workspace/model';

describe('guides', () => {
  it('have unique ids and point at catalog files', () => {
    expect(new Set(GUIDES.map((g) => g.id)).size).toBe(GUIDES.length);
    for (const guide of GUIDES) {
      const project = getProject(guide.projectId);
      if (!project) throw new Error(`${guide.id}: no catalog project ${guide.projectId}`);
      const paths = new Set(project.files.map((f) => f.path));
      for (const step of guide.steps) {
        expect(paths.has(step.file), `${guide.id}: ${step.file}`).toBe(true);
        expect(step.question.answer).toBeGreaterThanOrEqual(0);
        expect(step.question.answer).toBeLessThan(step.question.choices.length);
      }
    }
  });

  it('never use the banned dash characters', () => {
    expect(JSON.stringify(GUIDES)).not.toMatch(/[–—]/);
  });

  it('locates an excerpt by its first and last lines', () => {
    const text = 'a\nfunction f() {\n  x;\n}\nfunction g() {\n}';
    expect(locateExcerpt(text, 'function f()', '}')).toEqual({ start: 2, end: 4 });
    expect(locateExcerpt(text, 'missing', '}')).toBeNull();
  });

  it('every step anchor resolves in the pinned file', async () => {
    const files = new Map<string, Promise<string>>();
    for (const guide of GUIDES) {
      const project = getProject(guide.projectId);
      if (!project) throw new Error(`${guide.id}: no catalog project ${guide.projectId}`);
      for (const step of guide.steps) {
        const url = pinnedUrl(project, step.file);
        let pending = files.get(url);
        if (!pending) {
          pending = fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`${r.status} ${url}`))));
          files.set(url, pending);
        }
        const content = await pending;
        const range = locateExcerpt(content, step.from, step.to);
        if (!range) throw new Error(`${guide.id} / ${step.title}: excerpt anchors not found in ${step.file}`);
        expect(range.end - range.start, `${guide.id} / ${step.title}`).toBeLessThan(60);
      }
    }
  }, 30_000);
});
