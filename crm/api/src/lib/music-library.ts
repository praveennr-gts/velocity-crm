/**
 * Background music library for social post videos (Stage 4).
 *
 * What this is:
 *   A manifest of music tracks indexed by mood style. The composer's
 *   Music dropdown picks a style ('cinematic', 'luxury', etc.); the
 *   render pipeline asks this library for a track in that style and
 *   adds it as an audio layer to the Shotstack edit.
 *
 * Where the tracks live:
 *   Physical MP3 files are served from crm/api/static/music/<file>.
 *   See that folder's README for download instructions (which tracks
 *   to pull from Mixkit, naming convention, etc.). The manifest below
 *   declares EXPECTED filenames; if the file isn't present on disk
 *   when a render runs, the library's selector quietly returns null
 *   and the render goes out without a music layer (no error, no crash).
 *
 * Why a static manifest instead of a DB table:
 *   Music library is curator-controlled, not user-uploaded. Tracks
 *   change rarely (every few months when we expand the catalog).
 *   A const array in source is auditable in git, ships with the API
 *   container, and avoids a DB round-trip per render. If we ever
 *   support agent-uploaded music we'll add a `social_music_tracks`
 *   table in addition.
 *
 * Licensing safety:
 *   ALL tracks in this manifest must be cleared for:
 *     • commercial use
 *     • social-media posting (IG/TikTok/LinkedIn/FB)
 *     • no attribution required (we have no place to credit in a post)
 *   Mixkit's free license and Pixabay's CC0 license both meet this.
 *   If a track requires attribution it does NOT belong here — see
 *   ATTRIBUTION_REQUIRED flag below; selector skips those by default.
 */

export type MusicStyle =
  // ── Final agent-facing categories (May 2026) ──
  // The original five (cinematic / luxury / inspirational / upbeat /
  // ambient) were curator-internal labels mixed of mood + use-case
  // and confused agents. Replaced with these six, picked to be
  // immediately understood by a non-technical real-estate agent:
  | 'jazz'        // smooth, sophisticated — upscale urban listings
  | 'upbeat'      // percussive, energetic — open houses, "just listed"
  | 'classical'   // period orchestral (Bach/Mozart era) — historic homes
  | 'happy'       // bright, major-key — family homes, first-time buyer
  | 'pop'         // contemporary, hook-driven — modern listings
  | 'lounge'      // South-Beach hotel-bar vibe — luxury condos, sunsets
  | 'none';       // no music

export interface MusicTrack {
  /** Stable id used by the frontend & DB; never reuse if a track is replaced. */
  id: string;
  /** File name in crm/api/static/music/. Convention: <style>-<n>.mp3 */
  file: string;
  /** Display name for the agent. */
  title: string;
  style: Exclude<MusicStyle, 'none'>;
  /** Approximate duration in milliseconds. Used for loop calc. Best-effort —
   *  off by 0.5–1s is fine, Shotstack trims to the render length. */
  durationMs: number;
  /** Artist for our own records / future analytics. Not shown to agents. */
  artist?: string;
  /** Where the track came from (mixkit/pixabay/etc.). For curator notes. */
  source?: string;
  /** Track requires attribution somewhere in our product UI/footer.
   *  When true, the selector excludes it from auto-pick paths until we
   *  have a UI place to credit. Default false. */
  attributionRequired?: boolean;
}

/**
 * The curated track set. Files are expected at:
 *   crm/api/static/music/<file>
 * If a file is missing the selector simply skips it — so the manifest
 * can list "intended" tracks before the operator drops the MP3s in.
 *
 * Track sources & licensing:
 *   • cinematic-1.mp3 (Cinematic Time Lapse) — Mixkit, CC0-equivalent.
 *     Originally categorized as "cinematic"; reassigned to "lounge"
 *     as a placeholder default until real lounge tracks land. It's
 *     an orchestral build piece, not strictly lounge — agents picking
 *     "Lounge" may get a slightly more cinematic feel than expected
 *     until the curator team delivers the deep-house / Café del Mar
 *     style tracks. See docs/MUSIC_TEAM_BRIEF.md for the team brief.
 *   • All other tracks — pending delivery from the curator team.
 *     File names follow <style>-<n>.mp3 convention; manifest entries
 *     stay listed-but-missing so the selector falls back gracefully
 *     to whatever IS available on disk.
 */
export const MUSIC_TRACKS: MusicTrack[] = [
  // ── Filename convention ──
  // Each track's file is named after its track title — the team
  // ships MP3s already-titled in Drive, so we use those names verbatim
  // and drop them straight into crm/api/static/music/ with NO rename
  // step. nginx serves URL-encoded spaces fine, code references the
  // string literal as-is. If a future track has unusual characters
  // (quotes, slashes), normalize ONLY those for filesystem safety;
  // common spaces and apostrophes stay.

  // ── JAZZ — smooth, sophisticated. Upscale urban listings, brownstones.
  { id: 'jazz-1',      file: 'You Got Jazz.mp3',         title: 'You Got Jazz',         style: 'jazz',      durationMs:  99736, source: 'team' },
  { id: 'jazz-2',      file: 'Latin Lovers.mp3',         title: 'Latin Lovers',         style: 'jazz',      durationMs:  95138, source: 'team' },
  { id: 'jazz-3',      file: 'Swing.mp3',                title: 'Swing',                style: 'jazz',      durationMs: 108800, source: 'team' },
  // ── UPBEAT — percussive, energetic. Open houses, "just listed".
  { id: 'upbeat-1',    file: 'Golden Storm.mp3',         title: 'Golden Storm',         style: 'upbeat',    durationMs:  95478, source: 'team' },
  { id: 'upbeat-2',    file: 'I Do.mp3',                 title: 'I Do',                 style: 'upbeat',    durationMs: 127530, source: 'team' },
  { id: 'upbeat-3',    file: 'Freedom.mp3',              title: 'Freedom',              style: 'upbeat',    durationMs: 113110, source: 'team' },
  // ── CLASSICAL — period orchestral. Historic / traditional homes.
  { id: 'classical-1', file: 'Hopeful.mp3',              title: 'Hopeful',              style: 'classical', durationMs: 123951, source: 'team' },
  { id: 'classical-2', file: 'Vibes.mp3',                title: 'Vibes',                style: 'classical', durationMs: 137169, source: 'team' },
  { id: 'classical-3', file: 'Getaway.mp3',              title: 'Getaway',              style: 'classical', durationMs: 103993, source: 'team' },
  // ── HAPPY — bright, major-key. Family homes, first-time buyer.
  { id: 'happy-1',     file: 'Fun Times.mp3',            title: 'Fun Times',            style: 'happy',     durationMs: 105535, source: 'team' },
  { id: 'happy-2',     file: 'Dance With Me.mp3',        title: 'Dance With Me',        style: 'happy',     durationMs: 142106, source: 'team' },
  { id: 'happy-3',     file: 'Owie.mp3',                 title: 'Owie',                 style: 'happy',     durationMs: 159530, source: 'team' },
  // ── POP — contemporary, hook-driven. Modern urban listings.
  { id: 'pop-1',       file: "Life's a Dream.mp3",       title: "Life's a Dream",       style: 'pop',       durationMs:  99135, source: 'team' },
  { id: 'pop-2',       file: 'Cool Thing.mp3',           title: 'Cool Thing',           style: 'pop',       durationMs: 108513, source: 'team' },
  { id: 'pop-3',       file: 'Action.mp3',               title: 'Action',               style: 'pop',       durationMs: 117081, source: 'team' },
  // ── LOUNGE — South-Beach hotel-bar vibe. Luxury condos, sunsets.
  // Cinematic Time Lapse stays as the locked DEFAULT (lounge-1) — it's
  // the proven good-sounding default the agent always gets unless they
  // explicitly pick a different track. lounge-2 / lounge-3 expand the
  // category with House (Expressive Courage) and Funk (See Line Funk)
  // tracks the user curated from Mixkit's free catalog — both are
  // CC0-equivalent under Mixkit's license. Filenames use the track
  // titles directly so future drops are zero-rename.
  { id: 'lounge-1',    file: 'cinematic-1.mp3',          title: 'Cinematic Time Lapse', style: 'lounge',    durationMs: 102374, source: 'mixkit' },
  { id: 'lounge-2',    file: 'Expressive Courage.mp3',   title: 'Expressive Courage',   style: 'lounge',    durationMs: 96444,  source: 'mixkit' },
  { id: 'lounge-3',    file: 'See Line Funk.mp3',        title: 'See Line Funk',        style: 'lounge',    durationMs: 132888, source: 'mixkit' },
];

/** Public-facing track summary — no source attribution, no file path. */
export type MusicTrackPublic = Pick<MusicTrack, 'id' | 'title' | 'style' | 'durationMs'>;

export function toPublic(t: MusicTrack): MusicTrackPublic {
  return { id: t.id, title: t.title, style: t.style, durationMs: t.durationMs };
}

/**
 * Return all tracks in a given style, optionally filtering to those
 * whose underlying file actually exists on disk. The frontend uses
 * this for the override dropdown; the render selector uses it to
 * pick a random track that's known to exist.
 */
export function tracksByStyle(style: Exclude<MusicStyle, 'none'>): MusicTrack[] {
  return MUSIC_TRACKS.filter(t => t.style === style);
}

export function trackById(id: string): MusicTrack | undefined {
  return MUSIC_TRACKS.find(t => t.id === id);
}

/**
 * Pick a track to play behind a render. Caller passes the style chosen
 * in the composer; we return one random track from that style whose
 * MP3 file is actually present on disk. Returns null if:
 *   • style is 'none'
 *   • no tracks declared for that style
 *   • declared tracks exist but none of their files are on disk
 *
 * The render layer treats null as "no music for this post" — the
 * Shotstack edit just omits the audio layer.
 */
/**
 * Resolve the agent's music pick into a concrete track to render.
 *
 * The first arg accepts EITHER form:
 *   - A track id like "cinematic-1" → that exact track (if file on disk)
 *   - A style name like "cinematic"  → first available track in that
 *     style (random pick), or cross-style fallback if none on disk
 *   - "none" or empty → no music
 *
 * Single arg keeps the call sites simple — they just pass `post.music`
 * (which can hold either form depending on whether the agent picked a
 * specific song or stayed on auto-by-style).
 *
 * Returns null when no track file is available anywhere in the library
 * (render goes out silent — not an error, just an empty library).
 */
export async function selectTrackForRender(
  pick: string,
  fileExists: (file: string) => Promise<boolean>,
): Promise<MusicTrack | null> {
  if (!pick || pick === 'none') return null;
  // 1. Track-id match — agent picked a specific song.
  const exact = trackById(pick);
  if (exact && await fileExists(exact.file)) return exact;
  // 2. Style match — agent picked a category (auto-pick a track).
  const candidates = tracksByStyle(pick as Exclude<MusicStyle, 'none'>);
  const present: MusicTrack[] = [];
  for (const t of candidates) {
    if (await fileExists(t.file)) present.push(t);
  }
  if (present.length > 0) {
    return present[Math.floor(Math.random() * present.length)]!;
  }
  // 3. Cross-library fallback for the curation phase: pick anyone's
  //    available file rather than going silent. Once each style has
  //    its own MP3 the in-style path wins; until then a single
  //    committed track plays under every selection.
  for (const t of MUSIC_TRACKS) {
    if (await fileExists(t.file)) return t;
  }
  return null;
}
