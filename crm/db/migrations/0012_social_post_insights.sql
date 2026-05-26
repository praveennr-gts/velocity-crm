-- 0012_social_post_insights.sql
--
-- Stores time-series engagement metrics for each published post-platform
-- combination. Populated by a periodic worker that polls each platform's
-- insights API. Used by the Analytics view to render:
--   • Headline KPIs strip (latest values per metric)
--   • Engagement time-series chart (rows ordered by captured_at)
--   • Per-platform comparison
--   • Aggregations across multiple posts (cross-post leaderboards in Tier 2)
--
-- One row per (post_id, platform, metric_name, captured_at).
-- captured_at is the time WE pulled the metric, not when the engagement
-- happened — platforms expose cumulative counters, so we compute deltas
-- between adjacent rows for hourly/daily breakdowns.
--
-- Common metric_name values (varies by platform):
--   instagram: impressions, reach, likes, comments, shares, saves,
--              video_views, profile_visits, follows
--   facebook:  post_impressions, post_impressions_unique, post_reactions_by_type_total,
--              post_clicks, post_video_views, post_video_avg_time_watched
--   tiktok:    video_views, like_count, comment_count, share_count,
--              reach, profile_views
--
-- We store metric_name as free text rather than enum to keep
-- platform-specific metrics flexible — the frontend whitelists which
-- ones to render so storing extras doesn't surface noise.

CREATE TABLE social_post_insights (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  post_id         uuid NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
  platform        text NOT NULL,                -- 'instagram' | 'facebook' | 'tiktok'
  metric_name     text NOT NULL,                -- platform-specific; see comment above
  metric_value    numeric NOT NULL,             -- always numeric; integers stored as numeric for flexibility
  -- Demographic / breakdown metrics (e.g., reach_by_age_25_34, reach_by_country_US)
  -- are stored as separate rows with metric_name encoding the dimension.
  -- For simple top-line counters, dimension fields below are NULL.
  dimension_name  text,                         -- e.g., 'age', 'gender', 'country'
  dimension_value text,                         -- e.g., '25-34', 'F', 'US'
  captured_at     timestamptz NOT NULL DEFAULT now(),

  -- Soft-delete not needed — insights aren't user data, just cached
  -- platform metrics. If a post is deleted, ON DELETE CASCADE clears these.
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- Most common query: latest value per metric per post per platform.
-- This index supports both that and time-series chart queries.
CREATE INDEX idx_insights_post_platform_captured
  ON social_post_insights (post_id, platform, captured_at DESC);

-- Cross-post aggregation (leaderboards, "top performing posts in last 30
-- days") — sorts by org + capture time so we can filter to a time window
-- then group by post.
CREATE INDEX idx_insights_org_captured
  ON social_post_insights (org_id, captured_at DESC);

-- Per-metric drilldowns (e.g., "show me all the reach_by_country_US
-- values across my posts") — supports the dimension breakdown queries.
CREATE INDEX idx_insights_metric_lookup
  ON social_post_insights (post_id, platform, metric_name, captured_at DESC)
  WHERE dimension_name IS NULL;
