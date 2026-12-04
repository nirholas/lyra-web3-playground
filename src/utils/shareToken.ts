const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const TOKEN_LENGTH = 12;
// 62 * 4 = 248: bytes at or above it are redrawn so every character is equally likely.
const UNBIASED_LIMIT = 256 - (256 % ALPHABET.length);

/**
 * A share token is the only secret guarding an unlisted project link, so it is
 * drawn from the CSPRNG (about 71 bits). Math.random is predictable from a few
 * observed outputs, which would let anyone enumerate other people's links.
 */
export function generateShareToken(): string {
  let token = '';
  const buf = new Uint8Array(TOKEN_LENGTH * 2);
  while (token.length < TOKEN_LENGTH) {
    globalThis.crypto.getRandomValues(buf);
    for (const byte of buf) {
      if (byte >= UNBIASED_LIMIT) continue;
      token += ALPHABET[byte % ALPHABET.length];
      if (token.length === TOKEN_LENGTH) break;
    }
  }
  return token;
}
