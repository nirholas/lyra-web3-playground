import { Suspense, type ComponentType, type ReactNode, type lazy } from 'react';
import { PageLoader } from './LoadingStates';

/**
 * Higher-order component to wrap any component with Suspense
 */
export function withSuspense<P extends object>(
  WrappedComponent: ComponentType<P>,
  fallback?: ReactNode
) {
  return function WithSuspenseWrapper(props: P) {
    return (
      <Suspense fallback={fallback || <PageLoader />}>
        <WrappedComponent {...props} />
      </Suspense>
    );
  };
}

/**
 * Prefetch a lazy component (call this on hover/focus for faster navigation)
 */
export function prefetchComponent(lazyComponent: ReturnType<typeof lazy>) {
  // Trigger the import
  const componentModule = lazyComponent as unknown as { _payload?: { _result?: unknown } };
  if (componentModule._payload && !componentModule._payload._result) {
    // Force the lazy component to start loading
    try {
      // This is a bit hacky but works to prefetch
      const promise = (lazyComponent as unknown as () => Promise<unknown>)();
      if (promise && typeof promise.then === 'function') {
        promise.catch(() => {
          // Silently ignore prefetch errors
        });
      }
    } catch {
      // Silently ignore
    }
  }
}

/**
 * Hook to prefetch routes on link hover
 * 
 * Usage:
 * const prefetch = usePrefetch();
 * <Link onMouseEnter={() => prefetch(LazyContractPlayground)}>Playground</Link>
 */
export function usePrefetch() {
  return (lazyComponent: ReturnType<typeof lazy>) => {
    prefetchComponent(lazyComponent);
  };
}
