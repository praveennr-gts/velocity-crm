# Platform Approvals Checklist — Social Marketing

**Owner:** Bala (systems lead, coordinator) with contributions from Alex (product knowledge for demos) and founder (privacy policy + business verification sign-off).

**Goal:** Get Velocity CRM approved by Meta, TikTok, and LinkedIn to publish posts on behalf of connected agent accounts. None of this code-side work blocks; we ship the infrastructure with mocks, then drop in real OAuth credentials when approvals come through.

**Realistic timeline if started immediately:** Meta 2-6 weeks, TikTok 2-4 weeks, LinkedIn 1-3 weeks. **Start all three this week so the slowest queue (Meta) isn't gating launch.**

---

## Prerequisites (do BEFORE starting platform applications)

These are reused across all three platforms — knock them out first:

### 1. Public privacy policy URL
- Drafted by legal counsel. Must explicitly cover:
  - What data we collect from connected social accounts (display name, posts, audience metrics)
  - How long we retain access tokens (rotation policy)
  - User's right to disconnect and delete data
  - Contact email for privacy questions
- Hosted at a public URL (e.g., `velocity-crm.com/privacy`). Cannot be behind a login.

### 2. Public Terms of Service URL
- Standard SaaS terms drafted by legal counsel. Hosted publicly.

### 3. Data deletion endpoint URL (Meta requires; others nice-to-have)
- A public URL that, given a user identifier, deletes their data. Meta requires this even if user data is minimal.

### 4. Business verification documents (Meta requires)
- LLC formation documents OR business registration certificate
- Business address proof
- Tax ID (EIN)
- Phone number that Meta can call to verify

### 5. Demo videos (5-7 min each)
For each platform, a screen recording showing:
- An agent connecting their social account (full OAuth flow)
- An agent composing a post in the Velocity composer
- The agent clicking publish
- The post appearing in the agent's connected account
- The agent disconnecting their account

**Filming notes:** Use a real test account. Record at 1080p. Narrate clearly. Showcase the use case in obvious terms ("Velocity is a CRM for real estate agents that helps them post listings to social media").

### 6. App icon assets
- 1024×1024 PNG (Meta + TikTok)
- 100×100 PNG (LinkedIn)
- Should be the Velocity logo

---

## Meta (Instagram + Facebook) — 2-6 weeks

**Why slow:** Meta hand-reviews every app that posts on behalf of users. Standard permissions auto-approve in days; advanced permissions for content publishing take much longer.

### Steps

1. **Create Meta Business Account** at business.facebook.com (if not already)
2. **Create a Meta Developer Account** at developers.facebook.com
3. **Verify your business** at business.facebook.com/settings/security
   - Submit LLC documents, EIN, business address
   - Meta calls the listed phone number to confirm
   - Allow 3-5 business days
4. **Create a new Meta App** with App Type = "Business"
5. **Add Instagram Graph API** product to the app
6. **Add Facebook Login for Business** product to the app
7. **Configure OAuth redirect URI**: `https://api.velocity-crm.com/social-auth/meta/callback` (or wherever the production CRM API will live)
8. **Submit for App Review** requesting these permissions:
   - `instagram_basic` (read connected IG account)
   - `instagram_content_publish` ⭐ **the critical one — Advanced Access required**
   - `pages_show_list` (list FB pages the agent manages)
   - `pages_manage_posts` (post to FB pages)
   - `pages_read_engagement` (analytics — optional for v1)
   - `business_management` (for the business verification flow)
9. **App Review submission requires:**
   - Demo video URL (the one filmed above)
   - Test Instagram Business / Creator account credentials
   - Test Facebook Page credentials
   - Written justification per permission (1-2 sentences each — explain WHY Velocity needs this and HOW the user benefits)
   - Privacy policy URL
   - Data deletion URL
   - App icon

### Expected review outcomes

- First submission: ~50% likely to come back with revision requests. Common feedback: "demo video doesn't clearly show why you need X permission" or "use case unclear."
- Don't be discouraged — revise and resubmit. Each round takes ~5-10 business days.

### Resources

- App Review docs: https://developers.facebook.com/docs/app-review
- Instagram Content Publishing docs: https://developers.facebook.com/docs/instagram-api/guides/content-publishing
- Sample submission templates: https://developers.facebook.com/docs/app-review/submission-process

---

## TikTok — 2-4 weeks

**Why slow:** Content Posting API is in restricted access. TikTok manually approves every app, and the review is mostly about ensuring the use case is legitimate (not spam, not fake engagement boosting, etc.).

### Steps

1. **Create a TikTok for Developers account** at developers.tiktok.com
2. **Create a new app** in the developer dashboard
3. **Request access to the Content Posting API**
   - This is a separate request beyond just creating the app
   - Documented at: https://developers.tiktok.com/products/content-posting-api/
4. **Add Login Kit** for OAuth (TikTok's OAuth product)
5. **Configure OAuth redirect URI**: `https://api.velocity-crm.com/social-auth/tiktok/callback`
6. **Submit for app review**, providing:
   - Demo video showing post creation through Velocity
   - Privacy policy URL
   - ToS URL
   - Written use case description
   - App icon
   - Test TikTok account credentials

### Expected review outcomes

- First submission: 5-10 business days for initial response
- Often comes with clarifying questions before full approval
- Don't request all scopes at once — start with the minimum needed for posting and add more later

### Resources

- TikTok dev portal: https://developers.tiktok.com/
- Content Posting API docs: https://developers.tiktok.com/doc/content-posting-api-get-started
- Login Kit docs: https://developers.tiktok.com/doc/login-kit-web

---

## LinkedIn — 1-3 weeks

**Why slow:** LinkedIn restricts the Marketing Developer Platform to legitimate marketing tools. Approval gate is real but lighter than Meta or TikTok.

### Steps

1. **Create a LinkedIn Developer account** at linkedin.com/developers
2. **Create a new app** linked to your company's LinkedIn Company Page (have one ready)
3. **Add OAuth 2.0 settings**
   - Configure redirect URI: `https://api.velocity-crm.com/social-auth/linkedin/callback`
4. **Request access to the Marketing Developer Platform**
   - Submit application at linkedin.com/developers/apps/<app-id>/marketing-developer-platform
   - Provide:
     - Company description
     - Use case description (focus on "marketing automation for real estate agents")
     - Privacy policy URL
     - Demo video (same one as Meta works)
5. **Request specific scopes**:
   - `r_liteprofile` (read user profile)
   - `r_emailaddress` (read user email)
   - `w_member_social` (post on behalf of the member)
   - `w_organization_social` (post on behalf of a company page — optional v1)

### Resources

- LinkedIn dev portal: https://www.linkedin.com/developers/
- Marketing Developer Platform: https://learn.microsoft.com/en-us/linkedin/marketing/

---

## YouTube — easiest (free, fast)

Not in Phase 2 (saved for the Listing Videos / YouTube product), but for the record:

1. **Google Cloud Console**: console.cloud.google.com → create project
2. **Enable YouTube Data API v3**
3. **Configure OAuth consent screen** + add scopes (`youtube.upload`)
4. **Get OAuth credentials**

YouTube has a free quota (10,000 quota units/day, ~6 uploads). For production scale, request a quota increase — usually approved in days.

---

## Tracking template

Suggest Bala maintains a tracking sheet with these columns:

| Platform | Step | Status | Owner | Submitted | Approved | Notes |
|---|---|---|---|---|---|---|
| Meta | Business Verification | | Bala+founder | | | |
| Meta | App Created | | Bala | | | |
| Meta | App Review Submitted | | Bala+Alex | | | |
| Meta | instagram_content_publish | | | | | |
| TikTok | Account Created | | Bala | | | |
| TikTok | Content Posting API Access | | | | | |
| LinkedIn | Account + App | | Bala | | | |
| LinkedIn | Marketing Platform | | | | | |

---

## What we'll need from each approval (so dev can wire up)

Once each approval lands, hand these to dev (eventually goes into the CRM API's secrets manager):

**Meta:**
- `META_APP_ID`
- `META_APP_SECRET`
- `META_REDIRECT_URI`

**TikTok:**
- `TIKTOK_CLIENT_KEY`
- `TIKTOK_CLIENT_SECRET`
- `TIKTOK_REDIRECT_URI`

**LinkedIn:**
- `LINKEDIN_CLIENT_ID`
- `LINKEDIN_CLIENT_SECRET`
- `LINKEDIN_REDIRECT_URI`

---

## Alternative: contractor option

If the team can't dedicate cycles to this, agencies specialize in Meta / TikTok / LinkedIn app approvals — typical cost $500-1500 for the full submission package for all three platforms. Search "social media API app approval consultant" or check Upwork. Pros: faster, more likely to pass on first submission. Cons: cost, less internal knowledge of the process.

Recommend internal coordination (Bala) for the first round and using contractors as a backup if a submission gets bogged down in revisions.
