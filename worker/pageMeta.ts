/**
 * Per-route head rewriting for the HTML a crawler receives.
 *
 * index.html is the same shell for every route, so without this step every URL
 * would announce the home page's title, description and canonical. The Worker
 * reads the built shell, calls `resolvePage` for the request path and
 * `applyPageMeta` to write the result into the head. Both are pure string
 * functions so they are unit-tested without a Worker runtime.
 */

import { SITE_NAME, canonicalUrl, matchRoute, type RouteDef } from './routes';

export interface PageMeta {
  /** 200 for a real route, 404 for a path that matches none. */
  status: 200 | 404;
  title: string;
  description: string;
  /** Null for a 404 page, which has no canonical URL. */
  canonical: string | null;
  noindex: boolean;
}

const NOT_FOUND_DESCRIPTION = 'This page does not exist. Open the Smart Contract Playground home page to write, compile and deploy Solidity in your browser.';

export function resolvePage(pathname: string, routes?: readonly RouteDef[]): PageMeta {
  const route = matchRoute(pathname, routes);
  if (!route) {
    return {
      status: 404,
      title: `Page not found | ${SITE_NAME}`,
      description: NOT_FOUND_DESCRIPTION,
      canonical: null,
      noindex: true,
    };
  }
  return {
    status: 200,
    title: route.title ? `${route.title} | ${SITE_NAME}` : '',
    description: route.description,
    canonical: canonicalUrl(pathname),
    noindex: route.indexable === false,
  };
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function metaPattern(attr: 'name' | 'property', key: string): RegExp {
  return new RegExp(`<meta\\s+${attr}="${key.replace(/[:.]/g, '\\$&')}"\\s+content="[^"]*"\\s*/?>`);
}

function setMeta(html: string, attr: 'name' | 'property', key: string, content: string): string {
  return html.replace(metaPattern(attr, key), () => `<meta ${attr}="${key}" content="${escapeAttr(content)}" />`);
}

function removeMeta(html: string, attr: 'name' | 'property', key: string): string {
  return html.replace(metaPattern(attr, key), '');
}

const CANONICAL = /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/;

/**
 * Write a route's title, description and canonical into the shell's head.
 * The home page (empty title) keeps the hand-written head in index.html.
 * A tag that is missing from the shell is left alone rather than invented.
 */
export function applyPageMeta(html: string, meta: PageMeta): string {
  let out = html;

  if (meta.title) {
    out = out.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escapeText(meta.title)}</title>`);
    out = setMeta(out, 'property', 'og:title', meta.title);
    out = setMeta(out, 'name', 'twitter:title', meta.title);
  }
  if (meta.description) {
    out = setMeta(out, 'name', 'description', meta.description);
    out = setMeta(out, 'property', 'og:description', meta.description);
    out = setMeta(out, 'name', 'twitter:description', meta.description);
  }

  if (meta.canonical) {
    const url = meta.canonical;
    out = out.replace(CANONICAL, () => `<link rel="canonical" href="${escapeAttr(url)}" />`);
    out = setMeta(out, 'property', 'og:url', url);
    out = setMeta(out, 'name', 'twitter:url', url);
  } else {
    out = out.replace(CANONICAL, '');
    out = removeMeta(out, 'property', 'og:url');
    out = removeMeta(out, 'name', 'twitter:url');
  }

  if (meta.noindex && !/<meta\s+name="robots"/.test(out)) {
    out = out.replace('</head>', () => '    <meta name="robots" content="noindex" />\n  </head>');
  }
  return out;
}
