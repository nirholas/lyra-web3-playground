import { useContext } from 'react';
import { HighContrastContext } from './highContrastContext';

/**
 * useHighContrast Hook
 * 
 * Detects and manages high contrast mode for users with low vision.
 * 
 * WCAG 2.1 Requirements:
 * - 1.4.3 Contrast (Minimum): 4.5:1 for text (AA)
 * - 1.4.6 Contrast (Enhanced): 7:1 for text (AAA)
 * - 1.4.11 Non-text Contrast: 3:1 for UI components
 * 
 * @example
 * function MyComponent() {
 *   const { isHighContrast } = useHighContrast();
 *   return (
 *     <button className={isHighContrast ? 'border-2 border-black' : 'border'}>
 *       Click me
 *     </button>
 *   );
 * }
 */
export function useHighContrast() {
  return useContext(HighContrastContext);
}
