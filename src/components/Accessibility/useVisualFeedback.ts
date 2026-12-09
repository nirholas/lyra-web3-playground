import { useContext } from 'react';
import { VisualFeedbackContext } from './visualFeedbackContext';

/**
 * Hook to show visual toast notifications
 * Essential for deaf users who cannot hear audio cues
 */
export function useVisualFeedback() {
  const context = useContext(VisualFeedbackContext);
  if (!context) {
    return { showToast: () => {} };
  }
  return context;
}
