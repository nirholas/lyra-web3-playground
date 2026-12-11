import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { LeftPanelHost } from '../src/studio/workspace/LeftPanelHost';

type Listener = (e: MediaQueryListEvent) => void;

/** A matchMedia whose width can be changed mid-test, firing change listeners like a real resize. */
function stubWidth(initial: number) {
  let width = initial;
  const queries: { min: number; listeners: Set<Listener>; mql: MediaQueryList }[] = [];
  vi.stubGlobal('matchMedia', (query: string) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0);
    const listeners = new Set<Listener>();
    const mql = {
      media: query,
      get matches() {
        return width >= min;
      },
      addEventListener: (_: string, l: Listener) => listeners.add(l),
      removeEventListener: (_: string, l: Listener) => listeners.delete(l),
    } as unknown as MediaQueryList;
    queries.push({ min, listeners, mql });
    return mql;
  });
  return (next: number) => {
    width = next;
    for (const q of queries) for (const l of q.listeners) l({ matches: width >= q.min } as MediaQueryListEvent);
  };
}

const Panel = () => <textarea aria-label="Ask the assistant" />;

afterEach(() => vi.unstubAllGlobals());

describe('LeftPanelHost', () => {
  it('mounts the panel once on a wide screen, with no overlay', () => {
    stubWidth(1440);
    render(
      <LeftPanelHost open onClose={() => {}}>
        <Panel />
      </LeftPanelHost>
    );
    expect(screen.getAllByLabelText('Ask the assistant')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Hide panel' })).toBeNull();
  });

  it('mounts the panel once as an overlay on a narrow screen, and the backdrop closes it', () => {
    stubWidth(390);
    const onClose = vi.fn();
    render(
      <LeftPanelHost open onClose={onClose}>
        <Panel />
      </LeftPanelHost>
    );
    expect(screen.getAllByLabelText('Ask the assistant')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Hide panel' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('keeps a single panel when the window crosses the breakpoint', () => {
    const resize = stubWidth(1440);
    render(
      <LeftPanelHost open onClose={() => {}}>
        <Panel />
      </LeftPanelHost>
    );
    act(() => resize(390));
    expect(screen.getAllByLabelText('Ask the assistant')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Hide panel' })).toBeInTheDocument();
  });

  it('renders nothing when closed', () => {
    stubWidth(1440);
    const { container } = render(
      <LeftPanelHost open={false} onClose={() => {}}>
        <Panel />
      </LeftPanelHost>
    );
    expect(container).toBeEmptyDOMElement();
  });
});
