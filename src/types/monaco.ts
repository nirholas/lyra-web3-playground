import type { OnMount } from '@monaco-editor/react';

/** The standalone Monaco editor instance handed to an Editor `onMount` callback. */
export type MonacoEditor = Parameters<OnMount>[0];
