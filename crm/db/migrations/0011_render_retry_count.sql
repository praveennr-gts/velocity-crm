-- 0011_render_retry_count.sql
--
-- Adds render_retry_count to social_posts so the Create Failed card can
-- drive the same progressive escalation UI as Post Failed (1st retry →
-- 2nd attempt → Contact Support). Mirrors the existing
-- social_post_publishes.retry_count semantics:
--   • 0 = never manually retried
--   • 1 = retried once
--   • 2+ = escalate to Contact Support state
-- Distinct from BullMQ's internal auto-retry counter — this only
-- increments on user-initiated retries via the render-post route.
-- Reset to 0 whenever the render succeeds (so a successful render
-- followed by a later failed re-render starts from 0 again).

ALTER TABLE social_posts
  ADD COLUMN render_retry_count integer NOT NULL DEFAULT 0;
