/**
 * The route table for the single-page app: one entry per <Route> in
 * src/App.tsx. The Worker uses it to answer 404 for paths that match no route
 * and to put each route's own title, description and canonical URL into the
 * HTML a crawler receives. The sitemap is rendered from the same table, and
 * tests/routes.test.ts fails when the table, App.tsx or public/sitemap.xml
 * drift apart.
 *
 * Pure module: no Worker or DOM globals, so it runs under Vitest unchanged.
 */

import { TUTORIAL_IDS } from './tutorialIds.ts';

export const SITE_URL = 'https://smart-contract-playground.nirholas.workers.dev';
export const SITE_NAME = 'Smart Contract Playground';

export interface RouteDef {
  /** Same pattern syntax as the <Route path> in src/App.tsx. */
  pattern: string;
  /** Page title without the site suffix. Empty for the home page, which keeps the title in index.html. */
  title: string;
  description: string;
  /** False for per-user pages that should not be indexed. Defaults to true. */
  indexable?: boolean;
  /** Include in sitemap.xml. Only static, indexable routes qualify. */
  sitemap?: boolean;
  /** Parameters that only accept a known set of values; any other value does not match the route. */
  paramValues?: Record<string, readonly string[]>;
}

export const ROUTES: RouteDef[] = [
  { pattern: '/', title: '', description: '', sitemap: true },
  { pattern: '/ide', title: 'IDE - Online Solidity & Web Development', description: 'Free browser-based IDE for Solidity and web development. Compile smart contracts, deploy to testnets, and build full-stack dApps with live preview.', sitemap: true },
  { pattern: '/playground', title: 'AI Contract Playground', description: 'Describe a smart contract in plain English. AI writes the Solidity, the real solc compiler checks it, and the IDE deploys it to an in-browser EVM or your wallet.', sitemap: true },
  { pattern: '/tutorials', title: 'Tutorials', description: 'Learn blockchain development with interactive tutorials. From Solidity basics and ethers.js to React hooks and NFT minting.', sitemap: true },
  { pattern: '/examples', title: 'Examples', description: 'Explore working code examples for Web3 development. Token swaps, NFT minting, DAO governance, wallet connections, and more - all with live previews.', sitemap: true },
  { pattern: '/learn', title: 'Interactive Learning Playground', description: 'Master blockchain development with interactive tutorials, coding challenges, and progressive difficulty levels. Learn Solidity and Web3 step-by-step.', sitemap: true },
  { pattern: '/sandbox', title: 'Full-Stack Sandbox', description: 'A smart contract plus its frontend in one browser workspace, with Solidity compilation and live preview.', sitemap: true },
  { pattern: '/fullstack-demo', title: 'Full-Stack Web3 Demo', description: 'Interactive full-stack Web3 demo with editable React components, smart contract integration, and live preview. Experience blockchain development hands-on.', sitemap: true },
  { pattern: '/innovation', title: 'Innovation Lab', description: 'Experimental concept demos: AI Code Whisperer, Contract Time Machine, Exploit Lab, Gas Pattern Scanner, and Cross-Chain DreamWeaver.', sitemap: true },
  { pattern: '/markets', title: 'Crypto Markets - Live Prices & DeFi Data', description: 'Real-time cryptocurrency prices, DeFi protocol TVL, yield farming APY, and cross-chain analytics. Track the top coins by market cap from CoinGecko and protocol TVL from DefiLlama.', sitemap: true },
  { pattern: '/explore', title: 'Explore Projects', description: 'Discover community-built smart contracts, dApps, and tutorials. Browse, fork, and learn from real Web3 projects built on Smart Contract Playground.', sitemap: true },
  { pattern: '/community', title: 'Community', description: 'Join the Smart Contract Playground community. Share projects, get help from fellow developers, and shape the future of blockchain education.', sitemap: true },
  { pattern: '/docs', title: 'Documentation', description: 'Comprehensive documentation for Smart Contract Playground. Learn Solidity, smart contract development, DeFi protocols, NFT standards, and more.', sitemap: true },
  { pattern: '/docs/api', title: 'API Reference', description: 'Complete API documentation for Smart Contract Playground. Compilation, deployment, template, and project sharing endpoints with examples.', sitemap: true },
  { pattern: '/faq', title: 'FAQ - Frequently Asked Questions', description: 'Get answers to common questions about Solidity development, smart contract security, gas optimization, wallet integration, and blockchain deployment.', sitemap: true },
  { pattern: '/about', title: 'About Smart Contract Playground', description: 'Smart Contract Playground is a free Web3 learning platform. Our mission is to make blockchain development accessible to everyone through interactive tutorials and hands-on coding.', sitemap: true },
  { pattern: '/projects', title: 'Roadmap & Projects', description: "See what we're building at Smart Contract Playground. Live features, current development, and planned updates. Transparent project roadmap for the Web3 community.", sitemap: true },
  { pattern: '/changelog', title: 'Changelog', description: 'View the latest updates, new features, and improvements to Smart Contract Playground. Stay up to date with our development progress.', sitemap: true },
  { pattern: '/contribute', title: 'Contribute', description: 'Help improve Smart Contract Playground. Report bugs, suggest features, or propose tutorials and translations. Every report helps.', sitemap: true },
  { pattern: '/privacy', title: 'Privacy Policy', description: 'Smart Contract Playground privacy policy. Learn how we protect your data, handle wallet connections, and respect your privacy in our blockchain development platform.', sitemap: true },
  { pattern: '/terms', title: 'Terms of Service', description: 'Smart Contract Playground terms of service. Understand your rights and responsibilities when using our blockchain development and smart contract learning platform.', sitemap: true },
  { pattern: '/innovation/ai-whisperer', title: 'AI Code Whisperer', description: 'AI Code Whisperer is an experimental tool in the Smart Contract Playground innovation lab.' },
  { pattern: '/innovation/time-machine', title: 'Contract Time Machine', description: 'Contract Time Machine is an experimental tool in the Smart Contract Playground innovation lab.' },
  { pattern: '/innovation/exploit-lab', title: 'Ethical Exploit Laboratory', description: 'Ethical Exploit Laboratory is an experimental tool in the Smart Contract Playground innovation lab.' },
  { pattern: '/innovation/arena', title: 'Collaborative Arena', description: 'Collaborative Arena is an experimental tool in the Smart Contract Playground innovation lab.' },
  { pattern: '/innovation/gas-oracle', title: 'Gas Pattern Scanner', description: 'Gas Pattern Scanner is an experimental tool in the Smart Contract Playground innovation lab. It matches gas-heavy patterns in Solidity and lists the usual fixes.' },
  { pattern: '/innovation/cross-chain', title: 'Cross-Chain Dream Weaver', description: 'Cross-Chain Dream Weaver is an experimental tool in the Smart Contract Playground innovation lab.' },
  { pattern: '/example/:exampleId', title: 'Example', description: 'A runnable Web3 example with live preview and source code, from Smart Contract Playground.' },
  { pattern: '/tutorial/:tutorialId', title: 'Tutorial', description: 'A step-by-step Web3 and Solidity tutorial from Smart Contract Playground.', paramValues: { tutorialId: TUTORIAL_IDS } },
  { pattern: '/docs/:categoryId', title: 'Documentation', description: 'Documentation for Smart Contract Playground: Solidity, smart contract development, DeFi protocols and NFT standards.' },
  { pattern: '/docs/:categoryId/:articleId', title: 'Documentation', description: 'Documentation for Smart Contract Playground: Solidity, smart contract development, DeFi protocols and NFT standards.' },
  { pattern: '/sandbox/:shareId', title: 'Shared Sandbox', description: 'A sandbox workspace shared from Smart Contract Playground.', indexable: false },
  { pattern: '/shared/:token', title: 'Shared Project', description: 'A project shared from Smart Contract Playground.', indexable: false },
];


/** Strip a trailing slash so /about/ and /about are the same route. */
export function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') || '/' : pathname;
}

function matches(route: RouteDef, pathname: string): boolean {
  const { pattern } = route;
  if (pattern === '/' || pathname === '/') return pattern === pathname;
  const want = pattern.split('/').slice(1);
  const have = pathname.split('/').slice(1);
  if (want.length !== have.length) return false;
  return want.every((part, i) => {
    if (have[i] === '') return false;
    if (!part.startsWith(':')) return part === have[i];
    const allowed = route.paramValues?.[part.slice(1)];
    return !allowed || allowed.includes(have[i]);
  });
}

/** First route whose pattern matches. Literal routes are listed before parameterized ones. */
export function matchRoute(pathname: string, routes: readonly RouteDef[] = ROUTES): RouteDef | null {
  const path = normalizePath(pathname);
  for (const route of routes) {
    if (matches(route, path)) return route;
  }
  return null;
}

/** Absolute canonical URL for a request path: no trailing slash, no query, no fragment. */
export function canonicalUrl(pathname: string): string {
  const path = normalizePath(pathname);
  return path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`;
}

/** sitemap.xml for every route flagged `sitemap`. */
export function renderSitemap(routes: readonly RouteDef[] = ROUTES): string {
  const urls = routes
    .filter((r) => r.sitemap)
    .map((r) => `  <url><loc>${canonicalUrl(r.pattern)}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

