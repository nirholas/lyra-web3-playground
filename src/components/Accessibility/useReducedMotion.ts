import { useContext } from 'react';
import { ReducedMotionContext } from './reducedMotionContext';

/**
 * useReducedMotion Hook
 * 
 * Detects if the user has requested reduced motion in their OS settings.
 * Essential for users with vestibular disorders who get motion sick from animations.
 * 
 * WCAG 2.1 Requirements:
 * - 2.3.3 Animation from Interactions (AAA): Disable motion if requested
 * 
 * @example
 * function AnimatedComponent() {
 *   const { prefersReducedMotion } = useReducedMotion();
 *   return (
 *     <div className={prefersReducedMotion ? '' : 'animate-bounce'}>
 *       Content
 *     </div>
 *   );
 * }
 */
export function useReducedMotion() {
  return useContext(ReducedMotionContext);
}
