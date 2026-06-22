# Resolving a Jira Ticket — Author Workflow

> The end-to-end process an engineer (or their Claude) follows to take a Jira
> ticket from "Open" to "PR raised". This is the **author** side; the
> **reviewer** side lives in [pr-review-process.md](pr-review-process.md).
> Update this doc when the process changes.

A ticket is a row in Jira like **CLM-19692 — "FE: Email signature persistence —
replace localStorage with API"**, usually under an epic (e.g. CLM-19682).

---

## TL;DR checklist

```
[ ] 1. Branch off develop with the Jira-key naming convention
[ ] 2. Implement the change; match surrounding code style
[ ] 3. Verify: tsc --noEmit + eslint (and live/browser when feasible)
[ ] 4. Commit (Conventional Commit + ticket-ref line + Co-Authored-By)
[ ] 5. If a Section-5 trigger path changed → write docs/PR/<number>.md
[ ] 6. Commit the notes: "docs: PR #<number> backend notes"; push the branch
[ ] 7. Open the PR into develop (flag design/styling changes in the body)
```

---

## Conventions reference

### Branch naming

```
<type>/<area>/<jira-key>-<kebab-title>
```

| Segment | Values | Notes |
|---|---|---|
| `type` | `feature` · `bugfix` · `hotfix` · `chore` | Maps to the ticket's intent |
| `area` | `fe` · `be` · `db` · `infra` | Where the work lands (frontend / backend / schema / infra) |
| `jira-key` | `clm-19692` | The ticket key, **lowercased** |
| `kebab-title` | `email-signature-persistence-replace-localstorage-with-api` | The ticket summary, kebab-cased |

**Example (CLM-19692):**
```
feature/fe/clm-19692-fe-email-signature-persistence-replace-localstorage-with-api
```

> Legacy branches use an author prefix (`alex/…`, `mike/…`) — fine for quick
> un-ticketed work, but **ticketed work should carry the Jira key** so the
> branch, PR, and ticket line up.

### Base branch

Always branch from and PR into **`develop`** — never `main`. `develop` already
carries the latest migrations and live endpoints; a stale base means conflicts
and untestable diffs.

```bash
git fetch origin develop
git checkout -b <branch-name> origin/develop
```

### Commit messages

[Conventional Commits](https://www.conventionalcommits.org/): `type(scope): subject`,
a body explaining **what & why**, then the **Jira reference line**, then the
co-author trailer.

```
feat(email): persist email signature via API instead of localStorage

Replace the localStorage-backed email signature store with the server-side
.NET endpoints (GET/PUT /dotnet-api/api/email/signature, JWT-gated):
- client.ts: add vDotnetApi.getSignature/setSignature over dotnetFetch
- ...

CLM-19692 FE: Email signature persistence - replace localStorage with API

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>
```

| Element | Rule |
|---|---|
| `type` | `feat` · `fix` · `docs` · `refactor` · `chore` · `test` |
| `scope` | The subsystem, e.g. `email`, `contacts`, `sync`, `auth` |
| Ticket-ref line | `CLM-XXXXX <Area>: <ticket summary>` — last line before trailers |
| Backend-notes commit | exactly `docs: PR #<number> backend notes` |
| Co-author trailer | always the final line |

### PR

| Field | Rule |
|---|---|
| Base | `develop` |
| Title | Human-readable summary (not the raw ticket title); the body references the key |
| Body must include | What/why · file-level changes · **🎨 design/styling flag** if any · behavioral notes for the backend · verification · link to `docs/PR/<number>.md` · Claude Code footer |
| Design changes | **Always flag explicitly** in the body — reviewers gate on this |

---

## Step-by-step

### 1. Read the ticket, then branch

Read the Jira ticket fully — description, the epic it sits under, any endpoints
or contracts it names, and the InVision/Figma link if present. Then create the
branch off `develop` using the [naming convention](#branch-naming) above.

> Work happens in a git worktree (`.claude/worktrees/…`). `git checkout -b … origin/develop`
> sets the upstream to `origin/develop`; **do not `git push` bare** or you'll
> target develop. Push with an explicit refspec — see step 6.

### 2. Implement

- Find the existing code first; match the file's local style (quotes, indent,
  comment density). Don't reformat untouched lines.
- Confirm scope: this CRM repo holds multiple apps (`velocity-nextjs/` is the
  current Next.js app; `crm/app/` is the older Vite app; `crm/js/` legacy). A
  "FE" ticket almost always means `velocity-nextjs/`.
- Reuse the shared clients (`vApi`, `vDotnetApi`, `vPortfolioApi` in
  `velocity-nextjs/lib/crm/client.ts`) — never hardcode IPs or absolute URLs.

### 3. Verify

| Check | Command | Bar |
|---|---|---|
| Types | `npx tsc --noEmit` (or `node_modules/.bin/tsc`) | **No errors in the files you changed** (the repo has pre-existing errors in legacy files — filter to your files) |
| Lint | `eslint <changed files> -c .eslintrc.json` | **0 non-fixable issues** in your files (most rules are auto-fixable style that also fires on untouched code — don't run `--fix` across the whole file and balloon the diff) |
| Behavior | preview / dev server | Run it when the change is browser-observable **and** the backing service is reachable. If it isn't (no installed deps, endpoint only on the tunnelled backend), say so honestly and list a live-verification follow-up — don't claim it was tested. |

> `node_modules` may be absent in a fresh worktree. The main checkout
> (`/Users/<you>/Dev/velocity-crm/velocity-nextjs/node_modules`) can be symlinked
> in temporarily to run `tsc`/`eslint`, then removed to keep the worktree clean.

### 4. Commit

Stage only the files for this ticket and commit using the
[message convention](#commit-messages).

### 5. Backend notes — the BACKEND_BRIEF gate

**Before opening the PR**, if the branch touches any Section-5 **trigger path**,
you MUST produce `docs/PR/<number>.md`. Trigger paths (see
[BACKEND_BRIEF §5](../api/BACKEND_BRIEF.md)):

- `crm/api/src/routes/**`, `crm/api/src/workers/**`
- `dotnet-api/src/**`, `dotnet-api/src/VelocityCRM.Data/Migrations/**`
- `velocity-nextjs/lib/crm/client.ts`, `velocity-nextjs/lib/crm/api.ts`
- `crm/db/migrations/**`
- nginx config (`docs/velocity-domain.conf`)

Process:

1. `git show develop:docs/api/BACKEND_BRIEF.md` — read it (always from develop, not your branch).
2. `git diff develop...HEAD --stat` then `git diff develop...HEAD` — know exactly what changed.
3. Determine the **PR number**: it's the next number after the highest existing
   PR **or** issue (`gh pr list --state all --limit 5` and
   `gh api 'repos/{owner}/{repo}/issues?state=all&sort=created&direction=desc'`).
   The number is only final once the PR is created — verify it matches afterwards.
4. Copy [`docs/PR/_TEMPLATE.md`](../PR/_TEMPLATE.md) to `docs/PR/<number>.md` and fill
   **every** field per BACKEND_BRIEF §5 — API changes, DB migrations, nginx,
   FE↔BE contract, auth/CORS, the full checklist, and the Section-6 frontend
   tech-stack self-check. Never leave a field blank; write `n/a — <reason>` when
   it genuinely doesn't apply. (A frontend-only PR that merely *consumes* an
   existing endpoint still gets a full block — see [PR #44](../PR/44.md) and
   [PR #45](../PR/45.md) for the "consumes existing endpoint" pattern.)

> A repo hook gate fires **once per PR** on `gh pr create` and blocks until the
> notes exist. Satisfy it first; the retry of the same command is then allowed.

### 6. Commit the notes and push

```bash
git add docs/PR/<number>.md
git commit -m "docs: PR #<number> backend notes"

# Push WITHOUT touching develop — explicit refspec, reset the upstream:
git push -u origin HEAD:<branch-name>
```

> `gh` must be authenticated as **`asolomon-gts`** (the GTS-org account), not a
> personal account — `gh auth status` should show it as active.

### 7. Open the PR

```bash
gh pr create --base develop --head <branch-name> \
  --title "<human-readable summary>" \
  --body "<...>"
```

Body should reference the ticket (`CLM-XXXXX`), summarise the change and
file-level edits, **flag any design/styling change**, call out behavioral notes
the backend reviewer needs (e.g. data that won't migrate), state how it was
verified, link to `docs/PR/<number>.md`, and end with the Claude Code footer.
After creation, confirm the PR number matches the `docs/PR/<number>.md` filename.

---

## Related docs

- [PR Review Process](pr-review-process.md) — what Jeya does on the receiving end
- [Backend Brief](../api/BACKEND_BRIEF.md) — architecture, conventions, §5 notes template
- [PR Notes Template](../PR/_TEMPLATE.md)
- [Develop Setup](sync-develop-setup.md)
