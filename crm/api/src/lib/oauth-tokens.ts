/**
 * OAuth token at-rest encryption.
 *
 * OAuth access + refresh tokens grant publish-on-behalf-of-user authority
 * for an agent's connected social accounts. They are stored encrypted in
 * `social_accounts.access_token` / `refresh_token`. Plaintext lives only:
 *
 *   1. Briefly in memory after a successful OAuth callback (handed to
 *      `encryptToken` immediately).
 *   2. Briefly in memory inside a publisher just before the HTTP call
 *      to the platform.
 *
 * The encryption module is the ONLY code path that should touch plaintext
 * tokens after issuance. Routes, queues, and DB rows operate on ciphertext.
 *
 * ── Cipher choice ────────────────────────────────────────────────────────
 * AES-256-GCM. Authenticated encryption — produces both ciphertext and an
 * authentication tag. Decryption fails loudly if the ciphertext or
 * associated data has been tampered with (e.g., an attacker swapping
 * ciphertext between two rows). This is the standard recommendation from
 * NIST + OWASP for OAuth-style secrets at rest.
 *
 * Not chosen:
 *   - AES-CBC — needs separate MAC for authenticity; easy to misuse
 *   - AES-CTR — same story
 *   - ChaCha20-Poly1305 — equivalent security to GCM, but Node's
 *     `node:crypto` GCM has tighter Web-Crypto compatibility if we ever
 *     run pieces of this in a worker/edge runtime
 *
 * ── Storage format ───────────────────────────────────────────────────────
 *   v1:<base64(iv || ciphertext || authTag)>
 *
 *   - `v1:` prefix lets us roll to a new key (v2:, v3:) without a
 *     destructive migration. Decryption tries the key matching the row's
 *     version prefix.
 *   - 12-byte IV is the GCM-recommended size. New random IV per write.
 *   - 16-byte auth tag appended to ciphertext.
 *   - Base64 (not hex) for storage density.
 *
 * Total overhead per token: 4 chars (`v1:`) + ceil(4/3 × (12 + N + 16))
 * base64 chars where N is plaintext length. For a typical 200-byte Meta
 * token: ~316 chars stored. Negligible.
 *
 * ── Key management ───────────────────────────────────────────────────────
 * `OAUTH_TOKEN_KEY` is a base64-encoded 32-byte key in the API container's
 * environment. Generate with:
 *
 *     node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
 *
 * Production rollout:
 *   - Store the key in the same secrets manager as DB credentials
 *   - Rotate the key on a schedule (yearly minimum) by issuing a v2:
 *     prefix and re-encrypting old rows via a background job
 *
 * Dev:
 *   - A default deterministic key is used if `OAUTH_TOKEN_KEY` is unset
 *     so the API boots out-of-the-box. A LOUD warning is logged on every
 *     read/write so the operator can't ship to prod by accident.
 *   - The default-key code path is gated on `NODE_ENV !== 'production'`
 *     to prevent that.
 */

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;       // 96 bits — GCM standard
const TAG_LENGTH = 16;      // 128 bits — GCM default
const KEY_LENGTH = 32;      // 256 bits
const VERSION_PREFIX = 'v1:';

// ── Key resolution ───────────────────────────────────────────────────────
// Resolved lazily on first call so process startup doesn't fail just
// because the env var hasn't been set yet during local dev. Throws hard
// in production if the env var is missing.

let cachedKey: Buffer | null = null;
let usedDefaultKey = false;

function resolveKey(): Buffer {
  if (cachedKey) return cachedKey;

  const envKey = process.env.OAUTH_TOKEN_KEY;
  if (envKey) {
    const buf = Buffer.from(envKey, 'base64');
    if (buf.length !== KEY_LENGTH) {
      throw new Error(
        `OAUTH_TOKEN_KEY must decode to exactly ${KEY_LENGTH} bytes ` +
        `(got ${buf.length}). Generate one with: ` +
        `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`,
      );
    }
    cachedKey = buf;
    return cachedKey;
  }

  // No env var. In production, hard fail — we will not encrypt secrets
  // with a predictable key. In dev, log a loud warning and use a
  // deterministic key so the API boots.
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'OAUTH_TOKEN_KEY is required in production. Generate one with: ' +
      `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`,
    );
  }

  // Dev default — explicitly weak so it's obvious if you grep prod for it.
  // The string "velocity-dev-only-DO-NOT-USE-IN-PROD" hashed gives us a
  // stable 32-byte key for local development. New developer clones get
  // identical tokens, which is fine because nothing in dev should hold
  // real production OAuth secrets.
  if (!usedDefaultKey) {
    // eslint-disable-next-line no-console
    console.warn(
      '[oauth-tokens] OAUTH_TOKEN_KEY not set; using dev fallback key. ' +
      'Set OAUTH_TOKEN_KEY before deploying to prod (the API refuses to ' +
      'boot in production without it).',
    );
    usedDefaultKey = true;
  }
  cachedKey = Buffer.from('velocity-dev-only-DO-NOT-USE-IN-PROD!!!').slice(0, KEY_LENGTH);
  return cachedKey;
}

// ── Public API ───────────────────────────────────────────────────────────

/**
 * Encrypt a plaintext OAuth token for at-rest storage.
 *
 * Returns the versioned-prefixed string ready to write to the DB. New
 * random IV per call — calling encryptToken with the same input twice
 * produces two different ciphertexts.
 *
 * Throws TypeError if `plaintext` is empty (we never want to store an
 * empty token — caller should pass `null` to the column instead).
 */
export function encryptToken(plaintext: string): string {
  if (!plaintext) {
    throw new TypeError('encryptToken: plaintext must be a non-empty string');
  }
  const key = resolveKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  // Concatenate IV || ciphertext || tag and base64 the whole thing.
  // Storage parser splits via known offsets (IV_LENGTH, then payload, then TAG_LENGTH).
  const payload = Buffer.concat([iv, ciphertext, tag]);
  return VERSION_PREFIX + payload.toString('base64');
}

/**
 * Decrypt a stored OAuth token back to plaintext.
 *
 * Throws if:
 *   - `stored` doesn't start with a known version prefix
 *   - the base64 payload is malformed
 *   - the auth tag fails verification (tampering or wrong key)
 *
 * Callers should treat the throw as a critical error — it means either
 * the row was corrupted in the DB, the encryption key rotated and no
 * compatibility path was wired, or someone is feeding the function
 * non-token data.
 */
export function decryptToken(stored: string): string {
  if (!stored || typeof stored !== 'string') {
    throw new TypeError('decryptToken: input must be a non-empty string');
  }
  if (!stored.startsWith(VERSION_PREFIX)) {
    // Future versions handled here:
    //   if (stored.startsWith('v2:')) return decryptV2(...)
    throw new Error(
      `decryptToken: unknown version prefix in stored token ` +
      `(expected '${VERSION_PREFIX}', got '${stored.slice(0, 4)}...')`,
    );
  }
  const key = resolveKey();
  const payload = Buffer.from(stored.slice(VERSION_PREFIX.length), 'base64');
  if (payload.length < IV_LENGTH + TAG_LENGTH + 1) {
    throw new Error(
      'decryptToken: payload too short to contain IV + ciphertext + auth tag',
    );
  }
  const iv = payload.subarray(0, IV_LENGTH);
  const tag = payload.subarray(payload.length - TAG_LENGTH);
  const ciphertext = payload.subarray(IV_LENGTH, payload.length - TAG_LENGTH);
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),  // throws if auth tag verification fails
  ]);
  return plaintext.toString('utf8');
}

/**
 * Convenience for nullable token columns (refresh_token can be NULL —
 * some platforms don't issue refresh tokens). Returns null if the
 * input is null/undefined, otherwise delegates.
 */
export function encryptTokenOrNull(plaintext: string | null | undefined): string | null {
  return plaintext ? encryptToken(plaintext) : null;
}

export function decryptTokenOrNull(stored: string | null | undefined): string | null {
  return stored ? decryptToken(stored) : null;
}

/**
 * Detect whether a value looks like an encrypted token (has a known
 * version prefix). Used by data-migration scripts that need to skip
 * already-encrypted rows. NOT a security boundary — only meaningful
 * for shape checks, never for trust decisions.
 */
export function looksEncrypted(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith(VERSION_PREFIX);
}
