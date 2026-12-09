import { useContext } from 'react';
import { LiveAnnouncerContext } from './liveAnnouncerContext';

/**
 * Hook to announce messages to screen readers
 * Use 'polite' for non-urgent updates (default)
 * Use 'assertive' for important/urgent announcements
 */
export function useAnnounce() {
  const context = useContext(LiveAnnouncerContext);
  if (!context) {
    // Return a no-op function if used outside provider
    return { announce: () => {} };
  }
  return context;
}
