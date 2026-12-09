import { useContext, useEffect } from 'react';
import { AnnouncerContext } from './announcerContext';

export function useAnnouncer() {
  const context = useContext(AnnouncerContext);
  if (!context) {
    // Return a no-op if not within provider
    return { announce: () => {} };
  }
  return context;
}

/**
 * Hook for announcing page transitions
 */
export function useAnnouncePageChange(pageName: string) {
  const { announce } = useAnnouncer();
  
  useEffect(() => {
    announce(`Navigated to ${pageName}`);
  }, [pageName, announce]);
}
