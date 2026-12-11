import { useEffect, useState, type ReactNode } from 'react';

/** Tailwind's `md` breakpoint: at and above it the panel sits beside the editor. */
const WIDE = '(min-width: 768px)';

function useWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const mql = window.matchMedia(WIDE);
    const onChange = (e: MediaQueryListEvent) => setWide(e.matches);
    setWide(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return wide;
}

/**
 * Places the workspace's left panel: inline beside the editor on wide screens,
 * as an overlay on narrow ones. Exactly one copy is mounted, so the file tree
 * and the assistant conversation keep a single state.
 */
export function LeftPanelHost({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const wide = useWide();
  if (!open) return null;
  if (wide) return <div className="shrink-0">{children}</div>;
  return (
    <div className="absolute inset-0 z-30 flex">
      <div className="h-full shadow-2xl">{children}</div>
      <button type="button" className="flex-1 bg-black/40" aria-label="Hide panel" onClick={onClose} />
    </div>
  );
}
