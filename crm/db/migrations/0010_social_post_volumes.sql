-- ============================================================================
-- 0010_social_post_volumes.sql
-- Persist the agent's preview-time volume settings so the rendered MP4
-- matches what they heard in the composer.
--
-- Why: the social post composer lets the agent dial music_volume +
-- voice_volume via a 3-step slider (low / medium / high). Until now,
-- those values lived only in localStorage as a session preference —
-- they never reached the server, so the render route used a hardcoded
-- default volume for every post. Two agents who picked different
-- volumes got identical-loudness videos. Agent feedback:
--   "So when agent previews and sets the volume the MP4 won't match?"
--
-- Fix: store both as text on the post row. Discrete strings (not a
-- numeric column) for two reasons:
--   1. The UI is a 3-step slider, not a continuous control — storing
--      "high" reads more cleanly than 0.40 in psql.
--   2. The HTML5-audio→Shotstack mapping isn't 1:1 (different volume
--      curves). Keeping the discrete label on the row + a server-side
--      mapping function means we can re-tune Shotstack levels without
--      a data migration.
-- ============================================================================

ALTER TABLE social_posts
  ADD COLUMN music_volume text NOT NULL DEFAULT 'medium',
  ADD COLUMN voice_volume text NOT NULL DEFAULT 'medium';

-- Constrain to the three allowed values. Future expansion (e.g., a
-- 5-step slider with 'mute' + 'soft' + 'normal' + 'loud' + 'max')
-- swaps this constraint, no column change required.
ALTER TABLE social_posts
  ADD CONSTRAINT social_posts_music_volume_chk CHECK (music_volume IN ('low', 'medium', 'high')),
  ADD CONSTRAINT social_posts_voice_volume_chk CHECK (voice_volume IN ('low', 'medium', 'high'));
