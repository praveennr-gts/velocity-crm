# Velocity CRM — Team Documentation

Internal architecture, onboarding, and process documentation for the Velocity CRM development team.

*Last updated: 2026-06-19*

---

## Onboarding (start here)

| Document | Audience |
|---|---|
| [Database guide](onboarding/database.md) | DB developers — schema, migrations, SQL patterns, security |
| [Backend guide](onboarding/backend.md) | Backend developers — .NET, Fastify, auth, JWT, endpoints, deployment |
| [Frontend guide](onboarding/frontend.md) | Frontend developers — Next.js, TanStack, auth flow, API clients, styling |

---

## API Reference

| Document | Contents |
|---|---|
| [Backend Brief](api/BACKEND_BRIEF.md) | **Master briefing doc** — architecture, nginx routing, data ownership, PR notes template. Feed to Claude at session start. |
| [Contact Results Requirements](api/contact-results-requirements.md) | Contact list response contract |
| [Contact Tabs Backend Needs](api/CONTACT_TABS_BACKEND_NEEDS.md) | Per-tab backend requirements |

---

## Feature Specs

Per-feature design decisions, backend contracts, and status.

| Document | Status |
|---|---|
| [Recycle Bin](features/recycle-bin.md) | ✅ Backend complete — deployed 2026-06-19 |
| [Email Send + Outbox](features/email-send-outbox.md) | ✅ Core complete — signature persistence pending |
| [Google OAuth (server-side)](features/google-oauth.md) | ⏳ Code complete — prod Web client not yet created |
| [Contact Sync](features/sync.md) | ✅ Canonical spec — full pull working |
| [Sync Backend Handoff](features/sync-backend.md) | ⏳ Incremental syncToken + delete detection pending |
| [Listings Module](features/listings.md) | ✅ ES-backed read-only listing search + CRM annotations |

---

## Process & Status

| Document | Contents |
|---|---|
| [PR Review Process](process/pr-review-process.md) | **13-step checklist** for every PR from Mike or Alex |
| [Backend Punchlist](process/backend-punchlist.md) | Ordered list of backend work that unblocks frontend |
| [Feature Status](process/feature-status.md) | What's testable vs. backend-blocked right now |
| [URL State Convention](process/url-state-convention.md) | How list-screen state lives in the URL |
| [Sync Dev Setup](process/sync-develop-setup.md) | Getting contact sync working locally on develop |
| [Sync Modal Copy](process/sync-howto.md) | User-facing sync modal text |

---

## Architecture

| Document | Contents |
|---|---|
| [User Account Structure](architecture/user-account-structure.md) | User / org / agent / role model |
| [BWS Onboarding](architecture/bws-onboarding.md) | Self-registration, MLS data relationships, tenancy model |
| [Migration Decisions](architecture/migration-decisions.md) | Schema migration history and rationale |
| [archive/contact-sync-proposal.md](architecture/archive/contact-sync-proposal.md) | ARCHIVED — target sync design (superseded by current impl) |
| [archive/social-publishing.md](architecture/archive/social-publishing.md) | PAUSED — social publishing deep spec |

---

## Schema Reference

| Document | Contents |
|---|---|
| [Schema README](schema/README.md) | Index of all schema docs |
| [Organizations](schema/organizations.md) | Organizations table |
| [User schema](schema/user/) | app_user, contexts, roles, auth tables |

---

## Deploy & Infrastructure

| Document | Contents |
|---|---|
| [nginx config](deploy/nginx/velocity-domain.conf) | Production nginx location blocks |
| [Google Production Checklist](deploy/google-production-checklist.md) | Pre-launch verification runbook |
| [Portfolio Notes](deploy/portfolio-notes.md) | Portfolio service deployment notes |

---

## Microservices

| Document | Contents |
|---|---|
| [Mailer README](microservices/mailer/README.md) | Mailer service overview |
| [Mailer Architecture](microservices/mailer/architecture.md) | Queue design, worker flow |
| [Mailer Schema](microservices/mailer/schema.md) | DB tables used by the mailer |
| [Mailer Queues](microservices/mailer/queues.md) | All queue workers, status codes, retry/backoff, scheduled jobs |
| [Mailer Routes](microservices/mailer/routes.md) | HTTP endpoints — SendGrid webhooks, notifications |
| [Mailer Config](microservices/mailer/config.md) | All environment variables with defaults |
| [Mailer Email Transport](microservices/mailer/email-transport.md) | SMTP config switching per environment, tenant SMTP, mailcatcher, SendGrid |

---

## PR Notes

Per-PR backend notes — one file per PR. Required before review starts.

| Document | Contents |
|---|---|
| [Template](PR/_TEMPLATE.md) | Blank template for new PR notes |
| PR #12–#40 | Historical PR backend notes |

---

## Team Handoffs

Cross-team notes, per-person setup guides, and pending work items.

| Document | Contents |
|---|---|
| [Jeya — Auth Data Structure](team/jeya-auth-data-structure.md) | Migration 0035 auth changes for Mike's Claude |
| [Mike — Dev Setup](team/mike-setup.md) | SSH tunnels, .env.local, shared-data gotcha |
| [Alex — CDN Cleanup](team/alex-cdn-cleanup.md) | Pending: replace CDN window.L with npm import |
| [Mike — Border Review](team/mike-border-review.md) | Design QA notes |
| [Migration Handoff](team/migration-handoff.md) | Schema migration notes for review |
| [from-alex/](team/from-alex/) | Alex's clarification responses, local run notes |

---

## Claude Instructions

Role-specific Claude Code instruction files. Copy the relevant one to `CLAUDE.md` at the repo root — Claude Code loads it automatically at session start.

| File | Team |
|---|---|
| [CLAUDE-database.md](claude/CLAUDE-database.md) | Database developer |
| [CLAUDE-backend.md](claude/CLAUDE-backend.md) | Backend developer |
| [CLAUDE-frontend.md](claude/CLAUDE-frontend.md) | Frontend developer |

---

## Git Workflow

- Branch from `develop`: `feature/db/...`, `feature/be/...`, `feature/fe/...`
- One branch per task — never commit to `develop` or `main` directly
- PR targets `develop` — reviewed and merged by Jeya only
- `docs/PR/<number>.md` must exist on the branch before review starts
- See [PR Review Process](process/pr-review-process.md) for the full 13-step checklist
