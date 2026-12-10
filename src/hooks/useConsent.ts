import { useState } from 'react';

const CONSENT_KEY = 'playground_terms_accepted';
const CONSENT_VERSION = '1.0.0';

export type ConsentTrigger = 'wallet' | 'project' | 'account';

// Hook to check/set consent status
export function useConsent() {
  const [hasConsented, setHasConsented] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const stored = localStorage.getItem(CONSENT_KEY);
    if (!stored) return false;
    try {
      const parsed = JSON.parse(stored);
      return parsed.version === CONSENT_VERSION && parsed.accepted === true;
    } catch {
      return false;
    }
  });

  const acceptTerms = () => {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({
      accepted: true,
      version: CONSENT_VERSION,
      timestamp: new Date().toISOString()
    }));
    setHasConsented(true);
  };

  const requireConsent = (callback: () => void): (() => void) | null => {
    if (hasConsented) {
      callback();
      return null;
    }
    return callback;
  };

  return { hasConsented, acceptTerms, requireConsent };
}
