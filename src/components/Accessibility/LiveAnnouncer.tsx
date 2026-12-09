/**
 * ✨ built by nich
 * 🌐 GitHub: github.com/nirholas
 * 💫 Everyone deserves access to technology 🌍
 */

import { useState, type ReactNode, useCallback } from 'react';
import { LiveAnnouncerContext } from './liveAnnouncerContext';

interface LiveAnnouncerProviderProps {
  children: ReactNode;
}

/**
 * LiveAnnouncer Provider
 * Provides a way to announce dynamic content changes to screen readers
 * This is essential for SPAs where content updates without page reload
 */
export function LiveAnnouncerProvider({ children }: LiveAnnouncerProviderProps) {
  const [politeMessage, setPoliteMessage] = useState('');
  const [assertiveMessage, setAssertiveMessage] = useState('');

  const announce = useCallback((message: string, priority: 'polite' | 'assertive' = 'polite') => {
    if (priority === 'assertive') {
      setAssertiveMessage('');
      // Small delay to ensure the change is detected by screen readers
      setTimeout(() => setAssertiveMessage(message), 50);
    } else {
      setPoliteMessage('');
      setTimeout(() => setPoliteMessage(message), 50);
    }
  }, []);

  return (
    <LiveAnnouncerContext.Provider value={{ announce }}>
      {children}
      {/* Polite announcements (non-interruptive) */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {politeMessage}
      </div>
      {/* Assertive announcements (interruptive - use sparingly) */}
      <div
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        className="sr-only"
      >
        {assertiveMessage}
      </div>
    </LiveAnnouncerContext.Provider>
  );
}
