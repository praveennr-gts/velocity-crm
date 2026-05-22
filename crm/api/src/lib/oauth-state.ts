/**
 * OAuth `state` parameter — CSRF protection for the OAuth dance.
 *
 * Without a state parameter, an attacker could trick a logged-in agent
 * into completing an OAuth callback that links the ATTACKER's social
 * account to the agent's CRM record. The state binding makes that
 * impossible because:
 *
 *   1. /oauth/<platform>/start mints a random opaque token, stores
 *      {agent_id, org_id, return_to} keyed by that token in Redis with
 *      a 5-minute TTL, and includes the token in the OAuth redirect.
 *   2. The platform redirects the user back to /oauth/<platform>/callback
 *      with `?state=<token>&code=<auth code>`.
 *   3. The callback does an atomic GETDEL on the Redis key. If the key
 *      doesn't exist (replayed callback, expired, never issued, or wrong
 *      token), the callback rejects with 403.
 *   4. The retrieved record's `agent_id` MUST match the agent currently
 *      authenticated. If it doesn't (e.g., attacker stole a state token
 *      and is using it in their own session), the callback rejects.
 *
 * Atomic GETDEL is critical — without it, a concurrent attacker could
 * replay the same state token in two parallel callback requests.
 *
 * ── Token format ─────────────────────────────────────────────────────────
 * 32 bytes of CSPRNG output, base64url-encoded. ~43 chars. Embedded in
 * OAuth redirect URL as `&state=<token>`. Opaque to the platform — they
 * just round-trip it back to us.
 *
 * Not signed (HMAC) intentionally. Signing would let us validate without
 * a Redis round-trip, but then a leaked state token is replayable
 * forever. Redis-with-TTL gives us automatic expiry + one-use semantics.
 */

import { randomBytes } from 'node:crypto';
import { getRedisClient } from './redis-client.js';

/**
 * Payload bound to a state token. Stored as JSON in Redis.
 *
 * agentId / orgId — who the connection is being made for. Verified
 *   against the authenticated user on the callback so attackers can't
 *   issue a state for one agent and complete it in another's session.
 * returnTo       — URL to redirect to after a successful callback (the
 *   page that initiated the OAuth, e.g., /connected-accounts).
 * platform       — defensive cross-check; rejects a state issued for
 *   instagram from being used to complete a tiktok callback.
 * issuedAt       — for log forensics; not enforced (TTL handles expiry).
 */
export interface OAuthStatePayload {
  agentId:       string;
  orgId:         string;
  platform:      string;
  returnTo:      string;
  issuedAt:      number;     // ms since epoch
  /** PKCE code_verifier — required by TikTok and any other platform
   *  that mandates PKCE on the authorization code flow. The verifier
   *  is bound to the state token so the callback can present it back
   *  to the token endpoint without trusting URL params. Optional for
   *  platforms that don't use PKCE (Meta's classic OAuth doesn't). */
  codeVerifier?: string;
}

/** 15 minutes. The 5-min original was too tight — Meta's multi-step
 *  consent flow (Continue → Choose Pages → Choose Businesses → final
 *  review) plus any reading/screenshotting easily blows past 5 min.
 *  15 min still bounds the replay window and the token is single-use
 *  via GETDEL, so the practical security impact of the extension is
 *  negligible. */
const STATE_TTL_SECONDS = 15 * 60;

/** Redis key prefix — keeps state keys distinct from rate-limit buckets,
 *  single-flight locks, BullMQ data, etc. */
const KEY_PREFIX = 'oauth:state:';

/**
 * Mint a fresh state token. Returns the token string to embed in the
 * OAuth redirect URL. Stores the payload in Redis with a 5-minute TTL.
 *
 * Throws if Redis is unreachable — callers should treat that as a
 * 503 to the agent: "Can't start OAuth right now, try again."
 */
export async function issueState(payload: Omit<OAuthStatePayload, 'issuedAt'>): Promise<string> {
  // 32 bytes ≈ 43 base64url chars. Cryptographically random.
  const token = randomBytes(32).toString('base64url');
  const stored: OAuthStatePayload = { ...payload, issuedAt: Date.now() };
  const redis = getRedisClient();
  // SET with NX so we never collide with an existing key (1-in-2^256 odds
  // make this paranoid, but reviewers will flag the missing NX). EX sets
  // the TTL in one round-trip.
  const result = await redis.set(
    KEY_PREFIX + token,
    JSON.stringify(stored),
    'EX', STATE_TTL_SECONDS,
    'NX',
  );
  if (result !== 'OK') {
    // Vanishingly unlikely collision — retry with a new token.
    return issueState(payload);
  }
  return token;
}

/**
 * Atomically read + delete the state payload. Returns null if:
 *   - the token doesn't exist (expired, never issued, or already used)
 *   - the stored JSON is malformed (shouldn't happen but defensive)
 *
 * Use the return value to:
 *   - 403 the callback if null
 *   - cross-check `agentId` against the authenticated session
 *   - cross-check `platform` against the callback's platform
 *   - redirect to `returnTo` after the callback finishes
 *
 * `GETDEL` is a single atomic op in Redis 6.2+ — two parallel callbacks
 * can't both succeed.
 */
export async function consumeState(token: string): Promise<OAuthStatePayload | null> {
  if (!token || typeof token !== 'string') return null;
  const redis = getRedisClient();
  const raw = await redis.getdel(KEY_PREFIX + token);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as OAuthStatePayload;
    // Minimal shape check — rejects tampered payloads (unlikely since
    // attacker would need Redis write access, but cheap defence).
    if (
      typeof parsed.agentId === 'string' &&
      typeof parsed.orgId === 'string' &&
      typeof parsed.platform === 'string' &&
      typeof parsed.returnTo === 'string' &&
      typeof parsed.issuedAt === 'number'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
