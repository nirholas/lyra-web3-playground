import { Link, useLocation } from 'react-router-dom';
import { useSEO } from '@/hooks/useSEO';

/** Shown for any path that matches no route. The Worker answers these with HTTP 404. */
export default function NotFoundPage() {
  const { pathname } = useLocation();

  useSEO({
    title: 'Page not found',
    description: 'This page does not exist. Open the Smart Contract Playground home page to write, compile and deploy Solidity in your browser.',
  });

  return (
    <section className="container mx-auto px-4 py-24 text-center" aria-labelledby="not-found-title">
      <p className="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Error 404</p>
      <h1 id="not-found-title" className="mt-2 text-4xl font-bold text-gray-900 dark:text-white">
        Page not found
      </h1>
      <p className="mx-auto mt-4 max-w-xl text-gray-600 dark:text-gray-400">
        Nothing lives at <code className="break-all rounded bg-gray-100 px-1.5 py-0.5 text-sm dark:bg-white/10">{pathname}</code>.
        Check the address, or pick up from one of these.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          to="/"
          className="rounded-lg bg-gray-900 px-5 py-2.5 font-semibold text-white transition-colors hover:bg-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
        >
          Home
        </Link>
        <Link
          to="/ide"
          className="rounded-lg border border-gray-300 px-5 py-2.5 font-semibold text-gray-900 transition-colors hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-white/20 dark:text-white dark:hover:bg-white/10"
        >
          Open the IDE
        </Link>
        <Link
          to="/tutorials"
          className="rounded-lg border border-gray-300 px-5 py-2.5 font-semibold text-gray-900 transition-colors hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-white/20 dark:text-white dark:hover:bg-white/10"
        >
          Browse tutorials
        </Link>
      </div>
    </section>
  );
}
