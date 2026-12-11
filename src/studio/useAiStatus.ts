/**
 * Whether the hosted assistant is reachable: one /api/health check per page
 * load, shared by every component that asks.
 */

import { useEffect, useState } from 'react';
import { useStudio } from './store';

export type AiStatus = 'checking' | 'on' | 'off';

let request: Promise<AiStatus> | null = null;

function checkHealth(): Promise<AiStatus> {
  request ??= fetch('/api/health', { headers: { Accept: 'application/json' } })
    .then(async (r) => {
      if (!r.ok) return 'off' as const;
      const body = (await r.json()) as { ok?: boolean; ai?: boolean };
      return body.ok && body.ai ? ('on' as const) : ('off' as const);
    })
    .catch(() => 'off' as const);
  return request;
}

export function useAiStatus(): AiStatus {
  const enabled = useStudio((s) => s.settings.assistantEnabled);
  const markSetup = useStudio((s) => s.markSetup);
  const [status, setStatus] = useState<AiStatus>('checking');
  useEffect(() => {
    let live = true;
    checkHealth().then((s) => {
      if (!live) return;
      setStatus(s);
      if (s === 'on') markSetup('assistantChecked');
    });
    return () => {
      live = false;
    };
  }, [markSetup]);
  return enabled ? status : 'off';
}
