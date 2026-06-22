# PR Review Process — Velocity CRM

> Jeya follows these steps for every PR received from Mike or Alex.
> This is the canonical reference. Update it when the process changes.

---

## Step 1 — Confirm `docs/PR/<number>.md` exists on the branch

Pull the branch. Check for `docs/PR/<number>.md`.

If it is missing: send Mike/Alex the generation prompt (see below) and **stop — do not proceed until the file is committed to the branch**.

```
Before creating the PR, do the following:

1. Read BACKEND_BRIEF.md from the develop branch (not the current branch,
   to ensure you have the latest version):
   git show develop:docs/api/BACKEND_BRIEF.md
   Read the full output carefully.

2. Run `git diff develop...HEAD --stat` to see what files this branch changes.

3. Run `git diff develop...HEAD` to get the full diff.

4. Determine the PR number by running `gh pr list` or checking with me.

5. Using the template at docs/PR/_TEMPLATE.md and the guidance in Section 5
   of BACKEND_BRIEF.md, create docs/PR/<number>.md covering:
   - Every API endpoint added, modified, or removed
   - Every DB migration in this branch
   - nginx routing changes (if any)
   - Frontend ↔ Backend contract changes (new fields, envelope shape)
   - Auth / CORS impact
   - Fill the full backend checklist — no item left blank

6. Commit the file to this branch:
   git add docs/PR/<number>.md
   git commit -m "docs: PR #<number> backend notes"
   git push

7. Only then create the PR.

Jeya will not begin review until docs/PR/<number>.md exists on the branch.
```

---

## Step 2 — Verify the branch is based on current `develop`

```bash
git log develop..origin/<branch> --oneline
git log origin/<branch>..develop --oneline  # how many commits behind
```

If the branch is significantly behind `develop` (missing migrations, major merges):
flag it to Mike/Alex and ask them to rebase or merge `develop` before review continues.
A stale base means conflicts, missing schema changes, and untestable diffs.

---

## Step 3 — Read the PR doc

Open `docs/PR/<number>.md` and read it fully.

This is the review frame — it tells you what the PR claims to change:
API endpoints, DB migrations, contract shapes, nginx impact, auth scope.
Everything in the subsequent steps is measured against this doc.

---

## Step 4 — Run `/review <number>`

Runs the code review skill against the PR diff.

Cross-reference what the diff actually does against what the PR doc says.
Flag any gap: endpoint listed in the doc but missing from the diff, or vice versa.
Flag any tech stack violations found in the diff (see Step 11).

---

## Step 5 — Identify all required backend work

From the PR doc's **API changes** and **Database changes** sections, produce a
concrete list of everything that needs to be built on the backend:

- New Fastify routes (file, method, path, response shape)
- New .NET controller actions
- New migrations (table, columns, constraints, indexes, trigger)
- Nginx location blocks (if a new path must route to a different service)
- Response shape changes the frontend already expects

Do not start implementation until this list is agreed and complete.

---

## Step 6 — Move Jira sub-task to In Progress

Find the relevant `DB:` or `BE:` sub-task under the module Epic in CLM.
Move it to **In Progress** before writing any code.
This keeps the board accurate and avoids duplicate work if someone else looks.

---

## Step 7 — Implement the backend

Build everything from the Step 5 list. Standards that must be met on every change:

- UUIDs for all primary keys
- `timestamptz` for all timestamps
- `org_id` scoping on every multi-tenant table and query
- Named constraints (`chk_`, `uq_`, `fk_`)
- Indexes on all FK columns
- `IF NOT EXISTS` on all DDL
- `set_updated_at` trigger on every table with `updated_at`
- Migration wrapped in `BEGIN; ... COMMIT;`, version inserted into `schema_migrations`
- Audit logging (`recordAudit`) on all create / update / delete mutations
- Fail loudly — return clear 4xx errors with actionable messages; no silent fallbacks

---

## Step 8 — Update and reorganise docs

After implementation, go through all docs and make them current:

- Update any file that references the changed area (status, endpoints, data ownership)
- Update `docs/api/BACKEND_BRIEF.md` — Quick Reference Card, data ownership table,
  nginx routing table, trigger conditions — it is the doc Mike's Claude reads every session
- Update `docs/process/backend-punchlist.md` — mark completed items, add new gaps found
- Move docs into a better folder if the structure warrants it
- Add a new doc where a topic now deserves its own file
- Delete or merge docs that are redundant or fully superseded
- Update memory files in `.claude/projects/h--CRM/memory/` to reflect any
  architectural decisions, process changes, or new project context

---

## Step 9 — Deploy and verify

```bash
# commit + push
git add <files>
git commit -m "feat/fix: <description>"
git push origin develop

# deploy (triggers migration + rebuild automatically)
# via deploy skill or plink directly
```

After deploy:
- Confirm the migration applied cleanly (check deploy output for `COMMIT`)
- Hit each new endpoint with a real JWT token
- Confirm the response shape matches what the PR doc says the frontend expects
- Spot-check a DB row to confirm the write landed correctly

---

## Step 10 — Walk the backend checklist

Go through every item in the PR doc's backend checklist:

- [ ] JWT Bearer accepted on new endpoints
- [ ] CORS preflight (OPTIONS) returns 204
- [ ] `contactId` is `string?` not `Guid?` on any new .NET endpoint
- [ ] `DateOnly` fields use the registered Dapper handler
- [ ] Response envelope matches `unwrapList()` expectations (`{items}` / `{data}` / bare array)
- [ ] Migration uses `BEGIN/COMMIT`, `IF NOT EXISTS`, inserts into `schema_migrations`
- [ ] No cross-service writes to tables owned by the other service

**Listings-specific (when touching listing pages or listing-crm endpoints):**
- [ ] `media.photos` treated as `string[]` — NOT `{ url: string }[]`
- [ ] Listing detail uses ES `_id` string, not a UUID
- [ ] No direct ES calls from the frontend
- [ ] CRM annotation endpoints use `listing_id TEXT`
- [ ] Wildcard alias queries use `_search` with `ids` query

---

## Step 11 — Check tech stack flags

Scan the diff regardless of backend scope:

- [ ] No `<script src="http...">` CDN tags
- [ ] No illegal `window.*` globals in `.tsx`/`.ts` files
- [ ] No `as any` overuse (> 3 in a new file — flag)
- [ ] No new files > 800 lines
- [ ] No hardcoded IP addresses or absolute API URLs in fetch calls
- [ ] New npm packages declared in PR doc with rationale

---

## Step 12 — Notify Mike/Alex that the backend is ready

Send a short message confirming:
- Which endpoints are live on staging
- Any gaps or caveats (e.g. email signature persistence still pending)
- Anything they need to test specifically

This unblocks them from testing without having to ask.
Update the Jira sub-task to **Done** (or **In Review** if awaiting their sign-off).

---

## Step 13 — Approve or request changes

If everything checks out — approve and merge to `develop`.

**Merge commit message format:**
- If the PR is linked to a Jira ticket: `CLM-XXXXX: Merge PR #N — short description`
- If the PR has no Jira ticket: `Merge PR #N — short description`

If something is wrong — comment on the PR with specific line references and
what needs to change. Do not approve until the issue is resolved.

---

*Last updated: 2026-06-22 — Jeya*
