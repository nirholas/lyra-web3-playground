import type { ReactNode } from 'react';
import { BrowserRouter } from 'react-router-dom';

/**
 * All providers wrapper for testing
 */
interface AllProvidersProps {
  children: ReactNode;
}

export function AllProviders({ children }: AllProvidersProps) {
  return (
    <BrowserRouter>
      {children}
    </BrowserRouter>
  );
}
