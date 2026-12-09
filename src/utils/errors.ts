/**
 * Helpers for working with caught values, which are `unknown` in TypeScript.
 */

function hasMessage(value: unknown): value is { message: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'message' in value &&
    typeof value.message === 'string'
  );
}

/**
 * Extract a human readable message from anything that can be thrown.
 * Handles Error instances, plain objects with a message (for example Supabase
 * and wallet provider errors) and strings. Falls back when nothing usable exists.
 */
export function getErrorMessage(error: unknown, fallback = 'Unknown error'): string {
  if (hasMessage(error) && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return fallback;
}

/**
 * Extract a provider or system error code (for example 4001 for a rejected
 * wallet request, or 'ACTION_REJECTED' from ethers) from a caught value.
 */
export function getErrorCode(error: unknown): string | number | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const { code } = error;
    if (typeof code === 'string' || typeof code === 'number') return code;
  }
  return undefined;
}
