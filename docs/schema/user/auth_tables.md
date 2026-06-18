# auth.* Tables — Credentials and Session Management

**Schema:** `auth` (owned exclusively by the .NET API — Fastify does not write here)

These tables manage login credentials, active sessions, and all token-based flows (password reset, invite, impersonation).

---

## auth.credentials

Stores hashed login credentials. One row per Velocity user — one-to-one with `public.app_user`.

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NOT NULL | `gen_random_uuid()` | PK |
| `app_user_id` | UUID | NOT NULL | — | FK → `public.app_user.id` |
| `user_id` | UUID | YES | — | FK → `public.app_users.id` (legacy profile mirror). Populated for legacy direct-client users only. NULL for new invite/BWS users who have no legacy profile. Used by the login query to resolve `id_app_user_context` for the JWT. |
| `email` | TEXT | NOT NULL | — | Login email (denormalized from `app_user.email`) |
| `password_hash` | TEXT | NOT NULL | — | bcrypt `$2b$12$` (work factor 12) — never returned via API |
| `email_verified` | BOOLEAN | NOT NULL | `false` | |
| `active` | BOOLEAN | NOT NULL | `true` | |
| `created_at` | TIMESTAMPTZ | NOT NULL | `now()` | |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `now()` | |

**Constraints:**

| Name | Type | Definition |
|---|---|---|
| `uq_credentials_email` | UNIQUE | `lower(email)` |
| *(unnamed)* | FOREIGN KEY | `app_user_id → public.app_user(id)` |

**Known gaps:**

- `email` is denormalized from `app_user.email`. If a user's email is updated in `app_user`, `credentials.email` is not automatically updated unless explicitly synced by the application. → [CLM-19659](https://workflow.gabriels.net/browse/CLM-19659)
- No MFA columns (`totp_secret`, `mfa_enabled`). → [CLM-19659](https://workflow.gabriels.net/browse/CLM-19659)
- `user_id` not populated for new users (invite/BWS registration). Acceptable behaviour — new users have no legacy context. See [app_user_contexts.md](app_user_contexts.md) §Active Context Strategy.

---

## auth.refresh_tokens

Active session tokens. One row per active session per device/client.

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NOT NULL | `gen_random_uuid()` | PK |
| `agent_id` | UUID | NOT NULL | — | FK → `public.app_user.id` |
| `org_id` | UUID | NOT NULL | — | Session org context |
| `token_hash` | TEXT | NOT NULL | — | SHA-256 hex of the opaque token (raw token is never stored) |
| `expires_at` | TIMESTAMPTZ | NOT NULL | — | |
| `revoked_at` | TIMESTAMPTZ | NULL | — | NULL = still valid |
| `ip_address` | TEXT | NULL | — | |
| `user_agent` | TEXT | NULL | — | |
| `created_at` | TIMESTAMPTZ | NOT NULL | `now()` | |

**Constraints & Indexes:**

| Name | Type | Definition |
|---|---|---|
| `uq_refresh_token_hash` | UNIQUE | `token_hash` |
| `idx_refresh_tokens_active` | PARTIAL INDEX | `(agent_id) WHERE revoked_at IS NULL` |

**Known gaps:**

- No `id_app_user_context` column — sessions don't record which context was active when the token was issued. Required for proper multi-context support (switching orgs without re-login). → [CLM-19652](https://workflow.gabriels.net/browse/CLM-19652)
- No cleanup mechanism documented for expired/revoked rows. Table will grow unbounded. → [CLM-19659](https://workflow.gabriels.net/browse/CLM-19659)

---

## auth.password_reset_tokens

Short-lived tokens for password reset flows. Hash-only storage — raw token is emailed to the user and never persisted.

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NOT NULL | `gen_random_uuid()` | PK |
| `agent_id` | UUID | NOT NULL | — | FK → `public.app_user.id` |
| `token_hash` | TEXT | NOT NULL | UNIQUE | SHA-256 hex |
| `expires_at` | TIMESTAMPTZ | NOT NULL | — | |
| `used_at` | TIMESTAMPTZ | NULL | — | NULL = not yet used |
| `created_at` | TIMESTAMPTZ | NOT NULL | `now()` | |

**Known gaps:** No documented cleanup job for expired rows. Minor.

---

## auth.invite_tokens

Pending user invitations. 7-day TTL.

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NOT NULL | `gen_random_uuid()` | PK |
| `target_app_user_id` | UUID | NOT NULL | — | FK → `public.app_user.id` |
| `token_hash` | TEXT | NOT NULL | UNIQUE | SHA-256 hex |
| `expires_at` | TIMESTAMPTZ | NOT NULL | — | 7-day TTL |
| `used_at` | TIMESTAMPTZ | NULL | — | NULL = pending |
| `created_at` | TIMESTAMPTZ | NOT NULL | `now()` | |

**Known gaps:**

- No `invited_by_app_user_id UUID` — no record of who sent the invite. Needed for audit trail. → [CLM-19655](https://workflow.gabriels.net/browse/CLM-19655)
- No `org_id` — invite is not scoped to an org. A user could accept an invite intended for a different org context. → [CLM-19655](https://workflow.gabriels.net/browse/CLM-19655)
- No `role_id` — the intended role is not captured at invite time. Accepting the invite cannot auto-assign the right role. → [CLM-19638](https://workflow.gabriels.net/browse/CLM-19638)
- No `email` column — the invited email address is not captured. If `target_app_user_id` is wrong, there is no secondary check. → [CLM-19655](https://workflow.gabriels.net/browse/CLM-19655)

---

## auth.impersonate_tokens

Admin impersonation sessions. 24-hour TTL.

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NOT NULL | `gen_random_uuid()` | PK |
| `target_app_user_id` | UUID | NOT NULL | — | FK → `public.app_user.id` — who is being impersonated |
| `created_by_app_user_id` | UUID | NOT NULL | — | FK → `public.app_user.id` — admin who initiated |
| `token_hash` | TEXT | NOT NULL | UNIQUE | SHA-256 hex |
| `expires_at` | TIMESTAMPTZ | NOT NULL | — | 24-hour TTL |
| `used_at` | TIMESTAMPTZ | NULL | — | NULL = not yet used |
| `created_at` | TIMESTAMPTZ | NOT NULL | `now()` | |

**Known gaps:**

- No `reason` or `audit_note` field — impersonation is not audited with a stated reason. Compliance risk for regulated environments. → [CLM-19669](https://workflow.gabriels.net/browse/CLM-19669)

---

---

## auth.email_verification_tokens

One-time tokens for the BWS self-registration email verification flow. Added in migration `0025_email_verification_tokens`.

Only `registered` org users go through this flow. `direct` client users are pre-verified through the onboarding process and never have tokens created.

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NOT NULL | `gen_random_uuid()` | PK |
| `user_id` | UUID | NOT NULL | — | FK → `public.app_user(id) ON DELETE CASCADE` |
| `token` | TEXT | NOT NULL | — | UNIQUE — securely generated random string (application produces; e.g. 32-byte hex). Never re-used. |
| `expires_at` | TIMESTAMPTZ | NOT NULL | — | Recommended TTL: 24 hours from creation |
| `used_at` | TIMESTAMPTZ | NULL | — | NULL = not yet consumed. NOT NULL = already used — cannot reuse. |
| `created_at` | TIMESTAMPTZ | NOT NULL | `now()` | |

**Constraints & Indexes:**

| Name | Type | Definition |
|---|---|---|
| `email_verification_tokens_pkey` | PRIMARY KEY | `id` |
| `fk_email_verification_tokens_user` | FOREIGN KEY | `user_id → public.app_user(id) ON DELETE CASCADE` |
| `uq_email_verification_tokens_token` | UNIQUE | `token` |
| `idx_email_verification_tokens_user_id` | INDEX | `user_id` |
| `idx_email_verification_tokens_active` | PARTIAL INDEX | `token WHERE used_at IS NULL` — fast lookup for valid tokens only |

**Verification flow:**

1. User registers → `app_user.status = 'pending_verification'`, token row created, email sent
2. User clicks link → token looked up by `token` (partial index on active tokens)
3. Token validated: `used_at IS NULL` AND `expires_at > now()`
4. On success: `token.used_at = now()`, `credentials.email_verified = true`, `app_user.email_verified_at = now()`, `app_user.status = 'active'`

**Known gaps:**

- No cleanup job for expired unused tokens. Table will grow over time. A pg_cron or application-level purge on `expires_at < now() AND used_at IS NULL` is recommended. No ticket yet.
- No `re_send_count` — no rate-limiting at the DB level for token re-sends. Should be enforced at the application level.

---

## Proposed Changes

*DB team: fill this section in on your review branch (`db/schema-user`). Expected proposals: `auth.invite_tokens` additions (`invited_by`, `org_id`, `role_id`), `auth.refresh_tokens` context column, MFA columns on `auth.credentials`.*

---

## Open Questions

1. Should `auth.credentials.email` be kept in sync with `public.app_user.email` via a DB trigger, or should it be removed (and joined when needed)?
2. Should refresh tokens record the active `id_app_user_context` to support context-aware session restoration?
3. Should invite tokens be org-scoped? What happens when a user is invited to multiple orgs?
4. Is MFA (TOTP) in scope for the near term? If so, `auth.credentials` needs `totp_secret TEXT` and `mfa_enabled BOOLEAN`.
5. Should there be a cleanup/purge policy for expired tokens (cron job, pg_cron extension, or application-level)?
