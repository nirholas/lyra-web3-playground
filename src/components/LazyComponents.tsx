/**
 * ✨ built by nich
 * 🌐 GitHub: github.com/nirholas
 * 💫 Load only what you need, when you need it ⚡
 */

import { lazy, Suspense, type ReactNode } from 'react';
import { PageLoader, EditorSkeleton } from './LoadingStates';
import { withSuspense, prefetchComponent, usePrefetch } from './lazyUtils';

/**
 * Lazy-loaded page components with code splitting
 * These components are loaded only when the route is visited
 */

// Heavy pages
export const LazyContractPlayground = lazy(() => import('@/pages/ContractPlayground'));
export const LazySandboxPage = lazy(() => import('@/pages/SandboxPage'));
export const LazyFullStackDemoPage = lazy(() => import('@/pages/FullStackDemoPage'));
export const LazyInteractiveLearningPlayground = lazy(() => import('@/pages/InteractiveLearningPlayground'));
export const LazyMarketsPage = lazy(() => import('@/pages/MarketsPage'));

// Innovation pages (experimental features)
export const LazyInnovationShowcase = lazy(() => import('@/pages/InnovationShowcase'));
export const LazyAICodeWhispererPage = lazy(() => import('@/pages/innovation/AICodeWhispererPage'));
export const LazyContractTimeMachinePage = lazy(() => import('@/pages/innovation/ContractTimeMachinePage'));
export const LazyExploitLabPage = lazy(() => import('@/pages/innovation/ExploitLabPage'));

// Documentation pages
export const LazyDocsPage = lazy(() => import('@/pages/DocsPage'));
export const LazyApiReferencePage = lazy(() => import('@/pages/ApiReferencePage'));

// Community pages
export const LazyCommunityPage = lazy(() => import('@/pages/CommunityPage'));
export const LazyExplorePage = lazy(() => import('@/pages/ExplorePage'));

/**
 * Suspense wrapper with default loading state
 */
interface SuspenseWrapperProps {
  children: ReactNode;
  fallback?: ReactNode;
}

export function SuspenseWrapper({ children, fallback }: SuspenseWrapperProps) {
  return (
    <Suspense fallback={fallback || <PageLoader />}>
      {children}
    </Suspense>
  );
}

/**
 * Suspense wrapper specifically for editor components
 */
export function EditorSuspense({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<EditorSkeleton className="h-[500px]" />}>
      {children}
    </Suspense>
  );
}

export default {
  // Lazy components
  LazyContractPlayground,
  LazySandboxPage,
  LazyFullStackDemoPage,
  LazyInteractiveLearningPlayground,
  LazyMarketsPage,
  LazyInnovationShowcase,
  LazyDocsPage,
  LazyApiReferencePage,
  LazyCommunityPage,
  LazyExplorePage,
  
  // Utilities
  SuspenseWrapper,
  EditorSuspense,
  withSuspense,
  prefetchComponent,
  usePrefetch,
};
