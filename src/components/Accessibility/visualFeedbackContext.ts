import { createContext } from 'react';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface VisualFeedbackContextType {
  showToast: (message: string, type?: ToastType, duration?: number) => void;
}

export const VisualFeedbackContext = createContext<VisualFeedbackContextType | null>(null);
