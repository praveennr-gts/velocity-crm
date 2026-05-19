"""
Build VELOCITY_CRM_JEYA_ONBOARDING.pdf — technical onboarding for Jeya
(DB developer joining Monday). Run from project root:

    python docs/_build_jeya_onboarding_pdf.py

Output lands at project root so it's easy to email / drop in a chat.
"""
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib.colors import HexColor, black, white
from reportlab.lib.enums import TA_LEFT, TA_CENTER
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle,
    KeepTogether, ListFlowable, ListItem,
)

OUT = "VELOCITY_CRM_JEYA_ONBOARDING.pdf"

# ── styles ──────────────────────────────────────────────────────────
BRAND = HexColor("#5a52e0")
GOLD = HexColor("#f4bd58")
INK = HexColor("#0f1720")
MUTED = HexColor("#64748b")
BORDER = HexColor("#e2e8f0")
CODEBG = HexColor("#f1f5f9")

styles = getSampleStyleSheet()
h1 = ParagraphStyle("h1", parent=styles["Heading1"], fontName="Helvetica-Bold",
                    fontSize=22, leading=26, textColor=BRAND, spaceAfter=12, spaceBefore=6)
h2 = ParagraphStyle("h2", parent=styles["Heading2"], fontName="Helvetica-Bold",
                    fontSize=15, leading=19, textColor=INK, spaceAfter=8, spaceBefore=18)
h3 = ParagraphStyle("h3", parent=styles["Heading3"], fontName="Helvetica-Bold",
                    fontSize=12, leading=16, textColor=BRAND, spaceAfter=4, spaceBefore=10)
body = ParagraphStyle("body", parent=styles["BodyText"], fontName="Helvetica",
                      fontSize=10.5, leading=15, textColor=INK, spaceAfter=6, alignment=TA_LEFT)
muted = ParagraphStyle("muted", parent=body, textColor=MUTED, fontSize=9.5, leading=13)
code = ParagraphStyle("code", parent=body, fontName="Courier", fontSize=9, leading=12,
                      backColor=CODEBG, borderColor=BORDER, borderWidth=0.5,
                      borderPadding=6, spaceAfter=8, leftIndent=0, rightIndent=0)
title_big = ParagraphStyle("titleBig", parent=h1, fontSize=30, leading=34,
                           textColor=BRAND, spaceAfter=6, alignment=TA_LEFT)
title_sub = ParagraphStyle("titleSub", parent=body, fontSize=13, leading=17,
                           textColor=MUTED, spaceAfter=2)
bullet = ParagraphStyle("bullet", parent=body, leftIndent=14, bulletIndent=2, spaceAfter=3)
chip = ParagraphStyle("chip", parent=body, fontSize=9, leading=12, textColor=white,
                      backColor=BRAND, borderPadding=4, alignment=TA_CENTER)

def P(text, style=body):
    return Paragraph(text, style)

def C(text):
    """Code block — preserve whitespace via <font face='Courier'>."""
    safe = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    safe = safe.replace("\n", "<br/>").replace("  ", "&nbsp;&nbsp;")
    return Paragraph(safe, code)

def Hr():
    t = Table([[""]], colWidths=[6.5*inch], rowHeights=[0.5])
    t.setStyle(TableStyle([("BACKGROUND", (0,0), (-1,-1), BORDER)]))
    return t

def kv_table(rows, col_widths=None):
    """Two-column key/value table for compact reference."""
    if col_widths is None:
        col_widths = [1.6*inch, 4.9*inch]
    data = [[P(k, ParagraphStyle("k", parent=body, fontName="Helvetica-Bold", fontSize=9.5)),
             P(v, ParagraphStyle("v", parent=body, fontSize=9.5))] for k, v in rows]
    t = Table(data, colWidths=col_widths)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0,0), (0,-1), CODEBG),
        ("VALIGN", (0,0), (-1,-1), "TOP"),
        ("LINEBELOW", (0,0), (-1,-1), 0.4, BORDER),
        ("LEFTPADDING", (0,0), (-1,-1), 8),
        ("RIGHTPADDING", (0,0), (-1,-1), 8),
        ("TOPPADDING", (0,0), (-1,-1), 5),
        ("BOTTOMPADDING", (0,0), (-1,-1), 5),
    ]))
    return t

def section_table(headers, rows, col_widths):
    """Generic data table with brand header."""
    header_cells = [P(f"<b>{h}</b>", ParagraphStyle('th', parent=body, textColor=white, fontSize=9.5)) for h in headers]
    body_cells = [[P(c, ParagraphStyle('td', parent=body, fontSize=9.5, leading=12)) for c in row] for row in rows]
    data = [header_cells] + body_cells
    t = Table(data, colWidths=col_widths, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0,0), (-1,0), BRAND),
        ("TEXTCOLOR", (0,0), (-1,0), white),
        ("VALIGN", (0,0), (-1,-1), "TOP"),
        ("LINEBELOW", (0,0), (-1,-1), 0.4, BORDER),
        ("LEFTPADDING", (0,0), (-1,-1), 6),
        ("RIGHTPADDING", (0,0), (-1,-1), 6),
        ("TOPPADDING", (0,0), (-1,-1), 5),
        ("BOTTOMPADDING", (0,0), (-1,-1), 5),
        ("ROWBACKGROUNDS", (0,1), (-1,-1), [white, CODEBG]),
    ]))
    return t

# ── content ─────────────────────────────────────────────────────────
story = []

# Cover
story.append(Spacer(1, 0.4*inch))
story.append(P("Velocity CRM", title_big))
story.append(P("Technical Onboarding — Database Integration", title_sub))
story.append(Spacer(1, 14))
story.append(Hr())
story.append(Spacer(1, 14))
story.append(P("<b>Audience:</b> Jeya (DB developer), joining Monday", body))
story.append(P("<b>Author:</b> Mike + Claude (engineering pair)", body))
story.append(P("<b>Repo state:</b> branch <font face='Courier'>add-social-publishing</font>", body))
story.append(P("<b>Date:</b> 2026-05-15", body))
story.append(Spacer(1, 18))
story.append(P("This document is a technical brief — not a marketing/business overview. "
               "It covers what's in the repo today, the schema as it stands, what's "
               "temporary vs. production, and what we need from you to integrate Velocity "
               "CRM with the rest of the platform (production listings DB, user / "
               "permission layer, schema review).", body))
story.append(Spacer(1, 10))
story.append(P("There's a short section at the end on how to brief Claude in your own "
               "chat session so you can come up to speed without us walking you through "
               "every file.", body))

story.append(PageBreak())

# 1. Product (technical) description
story.append(P("1. Product — Technical Description", h1))
story.append(P("Velocity is a multi-tenant real-estate CRM with a built-in social "
               "marketing studio. Three logical applications share one repository so "
               "they can be deployed independently when needed:", body))
story.append(Spacer(1, 4))
story.append(section_table(
    ["Folder", "Application", "Status"],
    [
        ["crm/",       "CRM (contacts, activities, leads, social posts)", "Active — primary"],
        ["website/",   "Public website (sim. only)",                     "Dev placeholder"],
        ["portfolio/", "Saved-search / alerts service",                  "Scoping"],
        ["listings/",  "MLS-mirror read-only consumer",                  "Scoping"],
        ["docs/",      "Out-of-band documentation",                      "Reference"],
    ],
    [1.0*inch, 3.5*inch, 2.0*inch],
))
story.append(Spacer(1, 10))
story.append(P("<b>What the CRM actually does, end-to-end:</b>", body))
story.append(P("• Agents manage contacts (with multi-person households via <font face='Courier'>people[]</font> sub-records), "
               "activities (Call/Tour/Meeting/Email/Text/Web/Chat), and inbound leads.", bullet))
story.append(P("• Two-way sync with Gmail / Outlook contacts (provider IDs stored on contact rows; "
               "dismissed records tracked in a server-side blocklist).", bullet))
story.append(P("• Social Marketing Studio (most recent work): pick a listing → AI generates caption "
               "+ narration script → in-house Remotion render pipeline produces a 9:16 video → "
               "publish to Instagram / Facebook / LinkedIn / TikTok via per-platform OAuth.", bullet))
story.append(P("• Full audit log of every mutation; every table has soft-delete; every query is "
               "scoped by <font face='Courier'>(org_id, agent_id)</font>.", bullet))

# Tech stack
story.append(P("Stack", h2))
story.append(section_table(
    ["Layer", "Tech"],
    [
        ["Frontend", "React 18 + ReactDOM via CDN, Babel-standalone in-browser JSX (no build step). Inline CSS, no framework."],
        ["API",      "Fastify (Node 20), Drizzle ORM, Zod validation, pino logging, helmet, CORS."],
        ["DB",       "Postgres 16 — three logical DBs: velocity, velocity_listings, velocity_portfolio."],
        ["Queues",   "BullMQ on Redis 7. Two queues: social-renders and social-publishes."],
        ["Render",   "Remotion 4.x (React-driven video composition) running in a worker container."],
        ["Auth",     "Dev mode: X-Dev-Org-Id / X-Dev-Agent-Id headers. Prod: JWT with JWKS endpoint."],
        ["Storage",  "Local docker volume (dev) or Cloudflare R2 (prod) — flag-driven."],
        ["External", "Azure Speech (voice synthesis), Anthropic Claude (caption/narration AI), Meta Graph API v21.0 (publishing)."],
    ],
    [0.9*inch, 5.6*inch],
))

# 2. Architecture
story.append(PageBreak())
story.append(P("2. Architecture at a Glance", h1))
story.append(P("Five containers running locally under <font face='Courier'>docker compose</font>:", body))
story.append(Spacer(1, 6))
story.append(section_table(
    ["Service", "Image", "Role"],
    [
        ["postgres",      "postgres:16",       "Hosts all three logical DBs. Persistent volume velocity-pg-data."],
        ["redis",         "redis:7-alpine",    "BullMQ backend for render + publish queues. Ephemeral."],
        ["api",           "velocity-api",      "Fastify HTTP server on :3000. Hosts in-process social-publish-worker."],
        ["render-worker", "velocity-render",   "BullMQ consumer. Remotion render pipeline. Horizontally scalable."],
        ["frontend",      "nginx:alpine",      "Serves CRM static files + rendered MP4s on :8000."],
    ],
    [1.2*inch, 1.4*inch, 3.9*inch],
))
story.append(Spacer(1, 10))
story.append(P("Data + render flow", h3))
story.append(C(
"Browser  ──HTTP──►  api:3000  ──SQL──►  postgres\n"
"                       │\n"
"                       ├──BullMQ──►  render-worker  ──MP4──►  volume\n"
"                       │\n"
"                       └──BullMQ──►  social-publish-worker  ──Meta Graph API──►  Instagram/FB\n\n"
"frontend:8000  ──serves──►  /static MP4s + crm/*.html + js/*.jsx"
))

# 3. Repo layout
story.append(P("3. Repo Layout (What Lives Where)", h2))
story.append(section_table(
    ["Path", "Purpose"],
    [
        ["crm/velocity_crm.html",           "Frontend app shell — loads React/Babel + mounts <App/>."],
        ["crm/js/*.jsx",                    "Page components — contacts, social-marketing, sync-board, etc."],
        ["crm/js/data.js",                  "TEMPORARY hardcoded listings dataset (see §6)."],
        ["crm/api/src/server.ts",           "Fastify boot. Registers all routes + workers."],
        ["crm/api/src/routes/",             "REST handlers — one file per resource (12 files today)."],
        ["crm/api/src/db/schema.ts",        "Drizzle table definitions (mirrors SQL migrations)."],
        ["crm/api/src/lib/publishers/",     "Strategy pattern for social platforms (Meta, mock; LinkedIn/TikTok pending)."],
        ["crm/api/src/workers/",            "social-publish-worker (in-process BullMQ consumer)."],
        ["crm/db/migrations/*.sql",         "Plain SQL migrations, applied sequentially (0001 → 0010)."],
        ["crm/db/seed/",                    "Seed converter that turns data.js into SQL INSERTs."],
        ["crm/render/",                     "Remotion composition + render worker (separate Docker image)."],
        ["crm/docker-compose.yml",          "Local dev stack."],
        ["docs/",                           "Architecture notes (SOCIAL_PUBLISHING_ARCHITECTURE.md, etc)."],
        ["CLAUDE.md",                       "Repo-wide context file Claude reads on every session."],
        ["SESSION_HANDOFF.md",              "Latest live work-in-progress notes (read first when picking up)."],
    ],
    [2.2*inch, 4.3*inch],
))

# 4. Schema overview
story.append(PageBreak())
story.append(P("4. Database Schema Overview", h1))
story.append(P("All migrations are plain SQL, applied in order. The Drizzle schema in "
               "<font face='Courier'>crm/api/src/db/schema.ts</font> mirrors them. Below is the full "
               "migration trail and what each one did.", body))
story.append(Spacer(1, 4))
story.append(section_table(
    ["#", "Migration", "What it does"],
    [
        ["0001", "init",                          "Core tables: contacts, people, activities, leads, plus catalog tables (tags, groups, sources, contact_types). FTS via search_tsv generated column."],
        ["0002", "org_scoping",                   "Adds organizations table + org_id UUID NOT NULL FK to every row. Composite indexes lead with org_id."],
        ["0003", "soft_deletes_and_audit",        "Adds deleted_at to every user-facing table. Adds audit_events table (append-only). Hot indexes partial WHERE deleted_at IS NULL."],
        ["0004", "dismissed_provider_contacts",   "Per-agent sync blocklist — replaces the localStorage syncDismissed set."],
        ["0005", "social_fields",                 "Adds social + social_type columns to contacts and people."],
        ["0006", "status_allow_empty",            "Allow empty-string status as 'None' sentinel."],
        ["0007", "activities_web_type",           "Adds 'Web' activity type + 'portfolio' source (for the Portfolio service)."],
        ["0008", "activities_chat_type",          "Adds 'Chat' type + direction column (inbound/outbound). Burst-collapse index."],
        ["0009", "social_marketing",              "social_accounts, social_posts, social_post_publishes tables for the Social Studio."],
        ["0010", "social_post_volumes",           "Adds music_volume + voice_volume preference columns on social_posts."],
    ],
    [0.4*inch, 1.7*inch, 4.4*inch],
))

story.append(P("Tables by domain", h2))
story.append(P("<b>Multi-tenancy spine</b>", h3))
story.append(P("<font face='Courier'>organizations</font> → <font face='Courier'>agents</font> (id, org_id, external_id, email, name). "
               "<i>external_id</i> is the foothold for the production identity provider — see §7.", body))

story.append(P("<b>Contacts domain</b>", h3))
story.append(P("• <font face='Courier'>contacts</font> — top-level record. Stores syncId / resourceName / syncSource (JSONB snapshot of provider record) so we can re-push to Gmail/Outlook.", bullet))
story.append(P("• <font face='Courier'>people</font> — sub-records within a contact (spouse, family, etc.). Same sync columns at this level too. Dedup must walk both levels.", bullet))
story.append(P("• <font face='Courier'>tags</font> / <font face='Courier'>groups</font> / <font face='Courier'>sources</font> / <font face='Courier'>contact_types</font> — per-agent catalogs. Uniqueness: (org_id, agent_id, label).", bullet))

story.append(P("<b>Activities + leads</b>", h3))
story.append(P("• <font face='Courier'>activities</font> — Call/Tour/Meeting/Email/Text/Web/Chat. BRIN index on dt (time-series friendly). external_id + external_etag bind to calendar provider events.", bullet))
story.append(P("• <font face='Courier'>leads</font> — inbound web/form leads. Status: new/matched/converted/dismissed.", bullet))

story.append(P("<b>Sync</b>", h3))
story.append(P("• <font face='Courier'>dismissed_provider_contacts</font> — per-agent blocklist keyed on (provider, provider_id).", bullet))

story.append(P("<b>Social marketing</b>", h3))
story.append(P("• <font face='Courier'>social_accounts</font> — one row per OAuth-connected platform account. access_token + refresh_token are encrypted at the application layer (AES-256-GCM, versioned v1: prefix) — see §10.", bullet))
story.append(P("• <font face='Courier'>social_posts</font> — drafts + published posts. listing_id is currently a TEXT logical reference (no FK) since listings come from a separate DB. Holds the rendered MP4 URL + narration audio URL once render finishes.", bullet))
story.append(P("• <font face='Courier'>social_post_publishes</font> — fanout row per (post, platform). Stores external_post_id + external_permalink after a successful publish. Status: pending/rendering/uploading/posted/failed.", bullet))

story.append(P("<b>Audit</b>", h3))
story.append(P("• <font face='Courier'>audit_events</font> — append-only, no FKs (so it survives deletions). Captures action, entity_type, entity_id, before/after JSONB, metadata (request ID, IP, route).", bullet))

# 5. Multi-tenancy + audit pattern
story.append(PageBreak())
story.append(P("5. Patterns You'll See Everywhere", h1))
story.append(P("Three rules that hold across the entire schema:", body))
story.append(Spacer(1, 4))
story.append(P("<b>(a) Every query is org+agent-scoped.</b>", h3))
story.append(C("WHERE org_id = $1 AND agent_id = $2 AND deleted_at IS NULL"))
story.append(P("Composite indexes lead with org_id. The route handler pulls org_id and agent_id from the request scope (JWT claim or dev header) and passes them into the query builder. No raw SQL bypasses this.", body))

story.append(P("<b>(b) Soft delete via <font face='Courier'>deleted_at</font>.</b>", h3))
story.append(P("Hard deletes are reserved for compliance/right-to-erasure flows (not yet implemented). Hot indexes are partial: <font face='Courier'>WHERE deleted_at IS NULL</font>. The DELETE endpoint sets the timestamp; a restore endpoint clears it.", body))

story.append(P("<b>(c) Every mutation writes <font face='Courier'>audit_events</font>.</b>", h3))
story.append(P("Done at the route layer (not via DB trigger) so the actor + request metadata travel with the entry. The table has no FKs so deleted entities still appear in their audit history.", body))

# 6. Listings — what's temporary
story.append(P("6. Listings — Temporary vs. Production", h1))
story.append(P("This is the most important integration task on your plate.", body))
story.append(Spacer(1, 4))
story.append(P("<b>Today:</b> the frontend reads listings from a hard-coded JS file at "
               "<font face='Courier'>crm/js/data.js</font> (variable <font face='Courier'>LISTING_DATA</font>). "
               "There is no <font face='Courier'>listings</font> table in the velocity DB yet. The "
               "<font face='Courier'>velocity_listings</font> Postgres DB exists in compose but is "
               "currently empty — we created it as a placeholder.", body))
story.append(Spacer(1, 6))
story.append(P("<b>Current listing record shape (from <font face='Courier'>data.js</font>):</b>", body))
story.append(C(
"{\n"
"  id:       string  // stable UUID derived from address\n"
"  addr:     string  // '16075 Tuscany Estates Drive'\n"
"  city:     string  // 'Southampton, NY'\n"
"  price:    number\n"
"  beds:     number\n"
"  baths:    number\n"
"  sqft:     number\n"
"  type:     'Condominium' | 'Single Family' | ...\n"
"  status:   'Listed' | 'Reduced' | 'Contract' | ...\n"
"  photos:   string[]   // 8-10 photo URLs\n"
"  // plus activity-bound fields not relevant to listings DB:\n"
"  label, icon, date, subtype\n"
"}"
))
story.append(P("<b>Foreign-key story:</b>", body))
story.append(P("• <font face='Courier'>social_posts.listing_id</font> is TEXT today (logical FK only). After your integration, this should point at production <font face='Courier'>listings.id</font>.", bullet))
story.append(P("• Activities/leads reference listings only by free-text address — no FK. We can tighten that later but it's not blocking.", bullet))
story.append(P("<b>What we'd like from you:</b>", body))
story.append(P("• Schema for production <font face='Courier'>listings</font> in <font face='Courier'>velocity_listings</font> DB.", bullet))
story.append(P("• A read-only API surface (or direct DB connection from velocity-api) for the frontend's listing picker.", bullet))
story.append(P("• Photo URL strategy — today photos are external HTTPS URLs the render worker fetches and re-encodes via sharp. Production listings should expose the same shape.", bullet))

# 7. Auth + permissions
story.append(PageBreak())
story.append(P("7. Auth &amp; Permissions — Current State", h1))
story.append(P("Auth is intentionally simple in dev and stub-y in prod. The plan is to "
               "wire it to your platform's identity provider — that's your call to design.", body))
story.append(Spacer(1, 4))
story.append(P("<b>Dev mode (today's default)</b>", h3))
story.append(P("Every request must include two headers:", body))
story.append(C("X-Dev-Org-Id:    <uuid>\nX-Dev-Agent-Id:  <uuid>"))
story.append(P("The frontend reads the active agent from localStorage and includes these on every fetch via <font face='Courier'>window.vApi</font>.", body))

story.append(P("<b>Production mode (stubbed, not wired yet)</b>", h3))
story.append(P("JWT validation against a JWKS endpoint. Env vars:", body))
story.append(C(
"JWT_JWKS_URL=https://your-idp/.well-known/jwks.json\n"
"JWT_ISSUER=https://your-idp/\n"
"JWT_ORG_CLAIM=org      # default 'org'\n"
"JWT_AGENT_CLAIM=sub    # default 'sub'"
))
story.append(P("Token decoded → org_id + agent_id attached to <font face='Courier'>request.scope</font> → every route filters by those.", body))

story.append(P("<b>What's missing (your domain)</b>", h3))
story.append(P("• No <font face='Courier'>users</font> / <font face='Courier'>roles</font> tables yet. <font face='Courier'>agents.external_id</font> is the hook for binding to your platform's user identity.", bullet))
story.append(P("• No row-level security policies. App-level scoping is the only enforcement today. RLS can be layered on top without schema changes.", bullet))
story.append(P("• No permission model — every agent can see everything within their org. Multi-role (broker vs. agent vs. assistant) will need design work.", bullet))
story.append(P("• Cross-tenant admin tooling is unscoped (intentionally — we want your design input).", bullet))

# 8. API surface
story.append(P("8. API Surface (12 route files)", h1))
story.append(P("Route handlers live in <font face='Courier'>crm/api/src/routes/</font>. Each is a Fastify plugin registered in <font face='Courier'>server.ts</font>.", body))
story.append(Spacer(1, 4))
story.append(section_table(
    ["File", "Prefix", "Notes"],
    [
        ["contacts.ts",         "/contacts",         "GET (list+FTS), GET/:id, POST, PATCH, DELETE (soft)"],
        ["people.ts",           "/people",           "Nested under contacts; mass replace on contact PATCH"],
        ["activities.ts",       "/activities",       "Time-series filtered. Includes Web + Chat types."],
        ["leads.ts",            "/leads",            "Inbound web/form lead CRUD"],
        ["agents.ts",           "/agents",           "Per-org agent directory (read-only for now)"],
        ["dismissed.ts",        "/dismissed",        "Sync blocklist CRUD"],
        ["listings.ts",         "/listings",         "Read-only proxy — needs YOUR backing DB"],
        ["social-posts.ts",     "/social-posts",     "Posts CRUD + /:id/render, /:id/publish, /:id/publish-status, /:id/synthesize-voice, /:id/generate-caption, etc."],
        ["social-accounts.ts",  "/social-accounts",  "Connected platform CRUD (token encryption at write boundary)"],
        ["oauth.ts",            "/oauth/meta/...",   "Meta OAuth start + callback (CSRF-protected state, Redis-backed)"],
        ["events.ts",           "/events",           "Render webhook callback (unauthenticated)"],
        ["admin.ts",            "/admin",            "Dev-only utility endpoints (DB ping, etc.)"],
    ],
    [1.5*inch, 1.7*inch, 3.3*inch],
))

# 9. Render pipeline
story.append(PageBreak())
story.append(P("9. Render Pipeline (Brief)", h1))
story.append(P("Not central to your work, but you'll see references to it. Here's the gist:", body))
story.append(P("• Frontend POSTs <font face='Courier'>/social-posts/:id/render</font> → API enqueues a BullMQ job on the <font face='Courier'>social-renders</font> queue.", bullet))
story.append(P("• render-worker (separate Docker image) pulls the job, fetches photos, lanczos3-upscales them via sharp, composes a 9:16 Remotion timeline with Ken Burns motion, mixes voice + music, and outputs an MP4.", bullet))
story.append(P("• MP4 lands on a shared docker volume; frontend nginx serves it at <font face='Courier'>:8000/renders/...</font>", bullet))
story.append(P("• Worker writes <font face='Courier'>rendered_video_url</font> back onto the social_posts row.", bullet))

# 10. Social publishing
story.append(P("10. Social Publishing — Phase A (what just landed)", h1))
story.append(P("Most recent feature; relevant because it touches the encryption / multi-tenancy story.", body))
story.append(P("• Per-agent OAuth (broker-level deferred). Tokens encrypted with AES-256-GCM, versioned <font face='Courier'>v1:</font> prefix, key from <font face='Courier'>OAUTH_TOKEN_KEY</font> env var.", bullet))
story.append(P("• Encryption boundary is the routes layer (encrypt before INSERT/UPDATE, decrypt before publisher use). DB stores ciphertext.", bullet))
story.append(P("• Publish flow: POST <font face='Courier'>/social-posts/:id/publish</font> → enqueue one BullMQ job per platform with idempotency key (postId:platform:accountId). Worker calls Meta Graph API v21.0 (3-step IG Reels: create container → poll status → publish). 5 attempts with exponential backoff.", bullet))
story.append(P("• Token refresh: single-flight Redis lock (30s TTL), 7-day buffer before expiry.", bullet))
story.append(P("• Strategy pattern: <font face='Courier'>SocialPublisher</font> interface + <font face='Courier'>MetaPublisher</font> implementation + <font face='Courier'>MockPublisher</font> for tests. LinkedIn + TikTok publishers TBD.", bullet))
story.append(P("Full design doc: <font face='Courier'>docs/SOCIAL_PUBLISHING_ARCHITECTURE.md</font>", body))

# 11. Local dev
story.append(P("11. Local Development", h1))
story.append(P("From the project root:", body))
story.append(C(
"cd crm\n"
"docker compose up -d                  # starts pg, redis, api, worker, frontend\n"
"docker compose logs -f api            # tail API logs\n"
"docker compose logs -f render-worker  # tail render worker\n\n"
"# Apply migrations (idempotent — re-run safe):\n"
"docker exec -i velocity-pg psql -U postgres -d velocity \\\n"
"    < db/migrations/0001_init.sql\n"
"# (Repeat for 0002 ... 0010, or use db/migrate.sh if present)\n\n"
"# Seed from data.js → SQL:\n"
"node db/seed/convert.js > /tmp/seed.sql\n"
"docker exec -i velocity-pg psql -U postgres -d velocity < /tmp/seed.sql\n\n"
"# Open the app:\n"
"open http://localhost:8000/crm/velocity_crm.html"
))
story.append(P("<b>Wipe + restart from clean state:</b>", body))
story.append(C("docker compose down -v   # nukes volumes (DB + renders)\ndocker compose up -d"))

# 12. Git workflow
story.append(PageBreak())
story.append(P("12. Git Workflow", h1))
story.append(P("Lightweight by design — we don't gate on CI yet, but the conventions matter:", body))
story.append(P("• <b>Branches:</b> kebab-case, descriptive. Examples: <font face='Courier'>add-social-publishing</font>, <font face='Courier'>add-social-marketing-db</font>, <font face='Courier'>fix-saved-search-modal</font>. Verbs prefix: <i>add-</i>, <i>fix-</i>, <i>refactor-</i>.", bullet))
story.append(P("• <b>Base branch:</b> <font face='Courier'>main</font>. Feature branches live until merged.", bullet))
story.append(P("• <b>Commits:</b> One-line subject, optional body. Pattern observed: <i>Area: what changed — why if non-obvious</i>. Examples:", bullet))
story.append(C(
"Render: fix music-path bug — use track.file, not track.id\n"
"Social Publishing Phase A — BullMQ publish queue + in-process worker\n"
"Fix duplicate POST /social-posts/:id/publish route — API was crash-looping"
))
story.append(P("• <b>PRs:</b> Merged via merge commit (not squash). Merge commit subject mentions branch + PR #. Example: <font face='Courier'>Merge: affinity-search-results (Alex PR #8)</font>.", bullet))
story.append(P("• <b>Co-author trailers:</b> When Claude pairs on a commit, the commit message ends with: <font face='Courier'>Co-Authored-By: Claude Opus 4.7 (1M context) &lt;noreply@anthropic.com&gt;</font>. Optional but appreciated.", bullet))
story.append(P("• <b>CI:</b> none yet. No GitHub Actions, no pre-commit hooks. We rely on human review.", bullet))
story.append(P("• <b>Force-pushing main:</b> never. Force-pushing feature branches is fine if no one else is on them.", bullet))
story.append(P("• <b>Don't commit:</b> <font face='Courier'>.env</font>, anything under <font face='Courier'>node_modules/</font>, render output volumes, or vendor binaries.", bullet))

# 13. How to brief Claude
story.append(P("13. Getting Up to Speed with Claude in Your Own Chat", h1))
story.append(P("You'll likely want a Claude session running in this repo on your own machine. "
               "A few notes on how Claude (Code or otherwise) reads this project:", body))
story.append(Spacer(1, 4))
story.append(P("<b>Canonical context files (Claude reads these on every session)</b>", h3))
story.append(P("• <font face='Courier'>CLAUDE.md</font> (project root) — high-level repo context, conventions, gotchas. Always loaded.", bullet))
story.append(P("• <font face='Courier'>SESSION_HANDOFF.md</font> (project root) — live work-in-progress notes. <i>Read this first</i> if picking up someone else's in-progress conversation.", bullet))
story.append(P("• <font face='Courier'>docs/SOCIAL_PUBLISHING_ARCHITECTURE.md</font> — detailed design for the publishing layer.", bullet))
story.append(P("• <font face='Courier'>docs/SYNC_HELP_NOTES.md</font> — canonical contact-sync semantics.", bullet))
story.append(P("• <font face='Courier'>docs/LISTING_VIDEOS_PRODUCT_BRIEF.md</font> — the render pipeline brief.", bullet))

story.append(P("<b>A good first prompt for your new chat</b>", h3))
story.append(P("Paste this verbatim — it'll save you 30 minutes of back-and-forth:", body))
story.append(C(
"I'm Jeya, the DB developer joining this project. My focus areas are:\n"
"  1. Replacing the temporary listings (in crm/js/data.js) with our\n"
"     production listings DB.\n"
"  2. Building the user / permissions layer on top of the existing\n"
"     org_id + agent_id scoping.\n"
"  3. Reviewing the current schema and proposing adjustments.\n\n"
"Please read in this order:\n"
"  - CLAUDE.md\n"
"  - SESSION_HANDOFF.md (if it exists)\n"
"  - crm/db/migrations/0001_init.sql through 0010_social_post_volumes.sql\n"
"  - crm/api/src/db/schema.ts\n"
"  - crm/api/src/routes/listings.ts and social-posts.ts\n"
"  - docs/SOCIAL_PUBLISHING_ARCHITECTURE.md\n\n"
"Then give me a one-page summary of the schema as it stands today,\n"
"and your initial take on the three integration tasks above. Don't\n"
"write code yet."
))

story.append(P("<b>Tips for working with Claude on this repo</b>", h3))
story.append(P("• Claude will respect <font face='Courier'>CLAUDE.md</font>'s conventions automatically — you don't need to remind it.", bullet))
story.append(P("• Use <font face='Courier'>/memory</font> in Claude Code to persist team-wide facts that should outlive a single session (e.g., 'production listings DB is at host X').", bullet))
story.append(P("• Ask Claude to use the <i>Explore</i> agent for codebase research (faster + protects main context).", bullet))
story.append(P("• When changing the schema, ALWAYS add a new migration file (<font face='Courier'>00NN_description.sql</font>) — never edit an existing migration.", bullet))
story.append(P("• Mirror schema changes in <font face='Courier'>crm/api/src/db/schema.ts</font> at the same time. Drizzle is the source of truth for the API.", bullet))

# 14. What's open
story.append(P("14. What's Open / What We Need From You First", h1))
story.append(P("In rough priority order:", body))
story.append(P("<b>(1) Production listings DB integration</b> — schema, photo URL strategy, read API or direct DB connection from velocity-api.", body))
story.append(P("<b>(2) User &amp; permissions layer</b> — design call: separate <font face='Courier'>users</font> table linked to agents via external_id, or extend agents directly? Multi-role support (broker / agent / assistant)? Cross-org admin?", body))
story.append(P("<b>(3) Schema review</b> — indexes, constraints, CHECK enums — anything you'd tighten before the platform team's review.", body))
story.append(P("<b>(4) Production secrets management</b> — today <font face='Courier'>OAUTH_TOKEN_KEY</font> and platform creds live in <font face='Courier'>.env</font>. We need a KMS / Vault story.", body))
story.append(P("<b>(5) Audit retention</b> — append-only table will grow unbounded. Reaper / archival policy?", body))
story.append(P("<b>(6) RLS</b> — currently app-level scoping only. RLS policies on top would be belt-and-braces.", body))

story.append(Spacer(1, 14))
story.append(Hr())
story.append(Spacer(1, 8))
story.append(P("<i>Questions land in our Monday session, or DM Mike anytime.</i>", muted))
story.append(P("<i>Document version 1.0 — 2026-05-15</i>", muted))

# Build
doc = SimpleDocTemplate(
    OUT, pagesize=letter,
    leftMargin=0.7*inch, rightMargin=0.7*inch,
    topMargin=0.7*inch, bottomMargin=0.7*inch,
    title="Velocity CRM — Technical Onboarding for Jeya",
    author="Velocity CRM",
)
doc.build(story)
print(f"Wrote {OUT}")
