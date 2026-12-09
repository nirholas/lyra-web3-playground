import { createContext } from 'react';

export type ContrastMode = 'normal' | 'more' | 'less' | 'custom';

export interface HighContrastContextType {
  /** Current contrast mode */
  contrastMode: ContrastMode;
  /** Whether system prefers high contrast (forced-colors) */
  systemHighContrast: boolean;
  /** Set contrast mode manually */
  setContrastMode: (mode: ContrastMode) => void;
  /** Whether contrast is currently enhanced */
  isHighContrast: boolean;
}

export const HighContrastContext = createContext<HighContrastContextType>({
  contrastMode: 'normal',
  systemHighContrast: false,
  setContrastMode: () => {},
  isHighContrast: false,
});
