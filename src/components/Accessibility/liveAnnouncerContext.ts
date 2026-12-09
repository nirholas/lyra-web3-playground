import { createContext } from 'react';

export interface LiveAnnouncerContextType {
  announce: (message: string, priority?: 'polite' | 'assertive') => void;
}

export const LiveAnnouncerContext = createContext<LiveAnnouncerContextType | null>(null);
