/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SMART CONTRACT PLAYGROUND - Code Attribution & Watermark System
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * ✨ Original Author: nich
 * 🐦 Twitter/X: x.com/nichxbt
 * 🐙 GitHub: github.com/nirholas
 * 📦 Repository: github.com/nirholas/smart-contract-playground
 * 
 * Copyright (c) 2024-2026 nirholas (nich)
 * Licensed under MIT License
 * 
 * NOTICE: This code contains embedded watermarks and attribution markers.
 * Removal or modification of attribution constitutes violation of the license.
 * ═══════════════════════════════════════════════════════════════════════════
 */

// Encoded attribution - Multiple layers of obfuscation
const _0x4e6963 = [110, 105, 99, 104]; // nich
const _0x6e6972 = [110, 105, 114, 104, 111, 108, 97, 115]; // nirholas
const _0x786274 = [110, 105, 99, 104, 120, 98, 116]; // nichxbt
const _0x73697465 = [115, 109, 97, 114, 116, 45, 99, 111, 110, 116, 114, 97, 99, 116, 45, 112, 108, 97, 121, 103, 114, 111, 117, 110, 100, 46, 110, 105, 114, 104, 111, 108, 97, 115, 46, 119, 111, 114, 107, 101, 114, 115, 46, 100, 101, 118]; // smart-contract-playground.nirholas.workers.dev

// Base64 encoded attribution strings
const _attr_primary = 'bmljaCB8IHguY29tL25pY2h4YnQgfCBnaXRodWIuY29tL25pcmhvbGFz';
const _attr_secondary = 'U21hcnQgQ29udHJhY3QgUGxheWdyb3VuZCBieSBuaWNoIC0gaHR0cHM6Ly9zbWFydC1jb250cmFjdC1wbGF5Z3JvdW5kLm5pcmhvbGFzLndvcmtlcnMuZGV2';
const _attr_tertiary = 'Q29weXJpZ2h0IChjKSAyMDI0LTIwMjYgbmlyaG9sYXMgKG5pY2gpIC0gTUlUIExpY2Vuc2U=';

// Checksum for integrity verification
const _integrity_hash = 'playground_nich_nirholas_nichxbt_2024_mit';

// Decode utilities
const _d = (arr: number[]): string => String.fromCharCode(...arr);
const _b64 = (str: string): string => {
  try {
    return typeof atob !== 'undefined' ? atob(str) : Buffer.from(str, 'base64').toString();
  } catch {
    return str;
  }
};

// Attribution data structure
export interface Attribution {
  author: string;
  handle: string;
  github: string;
  repository: string;
  website: string;
  license: string;
  copyright: string;
  signature: string;
}

// Get attribution (used throughout the app)
export const getAttribution = (): Attribution => ({
  author: _d(_0x4e6963),
  handle: `x.com/${_d(_0x786274)}`,
  github: `github.com/${_d(_0x6e6972)}`,
  repository: `github.com/${_d(_0x6e6972)}/smart-contract-playground`,
  website: `https://${_d(_0x73697465)}`,
  license: 'MIT',
  copyright: `© 2024-${new Date().getFullYear()} ${_d(_0x6e6972)} (${_d(_0x4e6963)})`,
  signature: _integrity_hash,
});

// Verify code integrity
export const verifyIntegrity = (): boolean => {
  const attr = getAttribution();
  return (
    attr.author === 'nich' &&
    attr.github.includes('nirholas') &&
    attr.signature === _integrity_hash
  );
};

// Console watermark (shows on app load)
export const printWatermark = (): void => {
  const attr = getAttribution();
  const styles = {
    header: 'color: #8B5CF6; font-size: 20px; font-weight: bold;',
    subheader: 'color: #A78BFA; font-size: 14px;',
    link: 'color: #60A5FA; font-size: 12px;',
    copyright: 'color: #9CA3AF; font-size: 11px;',
  };

  console.warn(
    [
      '%c⚡ Smart Contract Playground',
      `%c✨ Built by ${attr.author}`,
      `%c🐦 ${attr.handle}`,
      `%c🐙 ${attr.github}`,
      `%c🌐 ${attr.website}`,
      `%c${attr.copyright} - ${attr.license} License`,
      '%c' + '─'.repeat(50),
    ].join('\n'),
    styles.header,
    styles.subheader,
    styles.link,
    styles.link,
    styles.link,
    styles.copyright,
    'color: #374151;'
  );
};

// DOM watermark injection
export const injectDOMWatermark = (): void => {
  if (typeof document === 'undefined') return;
  
  const attr = getAttribution();
  
  // Hidden attribution in DOM
  const watermark = document.createElement('div');
  watermark.id = '_playground_attr';
  watermark.style.cssText = 'position:absolute;left:-9999px;opacity:0;pointer-events:none;';
  watermark.setAttribute('data-author', attr.author);
  watermark.setAttribute('data-github', attr.github);
  watermark.setAttribute('data-x', attr.handle);
  watermark.setAttribute('data-sig', _integrity_hash);
  watermark.innerHTML = `<!-- ${_b64(_attr_primary)} -->`;
  document.body.appendChild(watermark);
  
  // Meta tags
  const metaAuthor = document.createElement('meta');
  metaAuthor.name = 'author';
  metaAuthor.content = `${attr.author} (${attr.handle})`;
  document.head.appendChild(metaAuthor);
  
  const metaCreator = document.createElement('meta');
  metaCreator.name = 'creator';
  metaCreator.content = attr.github;
  document.head.appendChild(metaCreator);
};

// Export encoded strings for use in other files (hard to search/replace)
export const _ATTR = {
  _a: _attr_primary,
  _b: _attr_secondary,
  _c: _attr_tertiary,
  _h: _integrity_hash,
  _v: () => _b64(_attr_primary),
};

// Runtime signature check
export const __playground_sig__ = `${_d(_0x4e6963)}@${_d(_0x6e6972)}`;

// Anti-tamper: This function is called in multiple places
export const validateAttribution = (): string => {
  const check = _d(_0x4e6963) + _d(_0x786274) + _d(_0x6e6972);
  return check.length === 19 ? __playground_sig__ : '';
};

// CSS watermark generator
export const getCSSWatermark = (): string => `
/* ═══════════════════════════════════════════════════════════════════════════
 * Smart Contract Playground - https://smart-contract-playground.nirholas.workers.dev
 * Author: nich | x.com/nichxbt | github.com/nirholas
 * Copyright (c) 2024-${new Date().getFullYear()} nirholas - MIT License
 * ═══════════════════════════════════════════════════════════════════════════ */
`;

// Initialize watermarks
export const initWatermarks = (): void => {
  if (typeof window !== 'undefined') {
    printWatermark();
    injectDOMWatermark();
    
    // Add to window for verification
    (window as unknown as Record<string, unknown>).__playground__ = {
      author: 'nich',
      x: 'nichxbt',
      github: 'nirholas',
      verify: verifyIntegrity,
    };
  }
};

export default {
  getAttribution,
  verifyIntegrity,
  printWatermark,
  injectDOMWatermark,
  initWatermarks,
  validateAttribution,
  _ATTR,
  __playground_sig__,
};
