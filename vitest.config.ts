/**
 * ✨ built by nich
 * 🌐 GitHub: github.com/nirholas
 * 💫 Small steps lead to big achievements 🏔️
 */

import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'src/test/',
        '**/*.config.{js,ts}',
        '**/dist/',
      ],
    },
    // The x402 facilitator is a standalone Node service with its own vitest
    // config (node environment, 30s timeout for the cold viem import). Run it as
    // its own project so the playground's jsdom environment and 5s default
    // timeout do not apply to it.
    projects: [
      {
        extends: true,
        test: {
          name: 'playground',
          globals: true,
          environment: 'jsdom',
          setupFiles: './src/test/setup.ts',
          exclude: [...configDefaults.exclude, 'x402-facilitator/**'],
        },
      },
      'x402-facilitator',
    ],
  },
})
