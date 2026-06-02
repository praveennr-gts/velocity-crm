# Velocity CRM — Dev Setup for Mike

Hey Claude — please get Mike set up on the shared development branch. Follow these steps in order.

---

## 1. Switch branch

Check for uncommitted changes first:
```
git status
```
Stash or commit anything pending, then switch:
```
git fetch origin
git checkout jeya-dotnet-api
git pull origin jeya-dotnet-api
```

## 2. Install dependencies
```
cd crm/app
npm install
```

## 3. Configure the API proxy

Copy the env template (only needed once):
```
cp crm/app/.env.local.example crm/app/.env.local
```
This points all three APIs (contacts/ES, portfolio, .NET tasks/notes/deals) at the shared
staging server — no local database or backend services needed.

## 4. Start the dev server
```
cd crm/app
npm run dev
```
Opens on **http://localhost:5174**

## 5. Login

Use the shared test account:
- **URL:** http://velocity.gabriels.net (staging) or http://localhost:5174 (local dev)
- **Email:** jeyamurugank@gabriels.net
- **Password:** Velocity@2026

---

## Day-to-day workflow

- Always branch off `jeya-dotnet-api` for new work:
  ```
  git checkout jeya-dotnet-api
  git checkout -b mike/<feature-name>
  ```
- Open PRs targeting `jeya-dotnet-api` (not main)
- Design changes are reviewed before merging — flag any styling/layout changes in the PR description

## Rollback

To return to main at any time:
```
git checkout main
```

---

## What Mike does NOT need to worry about

- Running database migrations
- Elasticsearch or PostgreSQL setup
- The .NET API locally
- Deployment scripts (not in this branch)

All backend services run on the shared staging server and are maintained separately.
