/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SMART CONTRACT PLAYGROUND - Main Entry Point
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * ✨ Original Author: nich
 * 🐦 Twitter/X: x.com/nichxbt
 * 🐙 GitHub: github.com/nirholas
 * 📦 Repository: github.com/nirholas/smart-contract-playground
 * 🌐 Website: https://smart-contract-playground.nirholas.workers.dev
 * 
 * Copyright (c) 2024-2026 nirholas (nich)
 * Licensed under MIT License
 * 
 * NOTICE: This code contains embedded watermarks and attribution markers.
 * Removal or modification of attribution constitutes violation of the license.
 * ═══════════════════════════════════════════════════════════════════════════
 * @author nich (@nichxbt)
 * @repository https://github.com/nirholas/smart-contract-playground
 * @license MIT
 * @preserve
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import PrivyProvider from './providers/PrivyProvider';
import { initWatermarks, validateAttribution, __playground_sig__ } from './utils/watermark';
import './styles/index.css';

// ═══════════════════════════════════════════════════════════════════════════
// Attribution & Watermark System - nich | x.com/nichxbt | github.com/nirholas
// ═══════════════════════════════════════════════════════════════════════════
const _playground_author = 'nich';
const _playground_handle = 'nichxbt';
const _playground_github = 'nirholas';
const _playground_sig = `${_playground_author}@${_playground_github}`;

// Initialize watermarks and attribution
if (typeof window !== 'undefined') {
  initWatermarks();
  
  // Validate attribution integrity
  const sig = validateAttribution();
  if (sig !== __playground_sig__) {
    console.warn('Attribution integrity check failed');
  }
  
  // Register global attribution
  Object.defineProperty(window, '__PLAYGROUND_ATTRIBUTION__', {
    value: Object.freeze({
      author: _playground_author,
      x: `x.com/${_playground_handle}`,
      github: `github.com/${_playground_github}`,
      repository: `github.com/${_playground_github}/smart-contract-playground`,
      website: 'https://smart-contract-playground.nirholas.workers.dev',
      license: 'MIT',
      copyright: `© 2024-${new Date().getFullYear()} ${_playground_github} (${_playground_author})`,
      signature: _playground_sig,
    }),
    writable: false,
    configurable: false,
  });
}

// Encoded attribution markers (distributed throughout codebase)
export const __attr__ = { _n: 'nich', _x: 'nichxbt', _g: 'nirholas', _s: _playground_sig };

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found in index.html');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <PrivyProvider>
      <App />
    </PrivyProvider>
  </React.StrictMode>
);

// ═══════════════════════════════════════════════════════════════════════════
// Built with ❤️ by nich | x.com/nichxbt | github.com/nirholas
// ═══════════════════════════════════════════════════════════════════════════
