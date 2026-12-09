import { createContext } from 'react';

export interface ReducedMotionContextType {
  prefersReducedMotion: boolean;
}

export const ReducedMotionContext = createContext<ReducedMotionContextType>({
  prefersReducedMotion: false,
});
