/**
 * Where the Sandbox AI panel sends its requests.
 *
 * The hosted site is a Cloudflare Worker that only offers contract generation
 * (Workers AI at /api/generate-contract). Explain and test generation need the
 * optional Express backend in server/, which a build reaches through
 * VITE_API_URL. Development builds keep using the local backend.
 */

export function usesHostedAi(): boolean {
  return Boolean(import.meta.env.PROD) && !import.meta.env.VITE_API_URL;
}
