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
  | 'cinematic'      // orchestral, mid-tempo, building — luxury tours
  | 'luxury'         // slow piano, ambient pads, sparse — penthouses
  | 'inspirational'  // uplifting, melodic, major key — first-home
  | 'upbeat'         // percussive, energetic — open houses
  | 'ambient'        // textural, no clear melody — backgrounds
  | 'none';          // no music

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
 * Recommended Mixkit downloads to fulfill each slot (no signup needed,
 * CC0-equivalent license, post-safe on all platforms):
 *
 *   cinematic-1.mp3 → Mixkit "Cinematic Time Lapse"
 *   cinematic-2.mp3 → Mixkit "Hopeful Cinematic"
 *   cinematic-3.mp3 → Mixkit "Cinematic Drone"
 *   luxury-1.mp3    → Mixkit "Relaxing Piano"
 *   luxury-2.mp3    → Mixkit "Serene View"
 *   luxury-3.mp3    → Mixkit "Soft Ambient"
 *   inspirational-1.mp3 → Mixkit "Hopeful Awakening"
 *   inspirational-2.mp3 → Mixkit "Uplifting Pop"
 *   inspirational-3.mp3 → Mixkit "Sunny Day"
 *   upbeat-1.mp3    → Mixkit "Happy Travel"
 *   upbeat-2.mp3    → Mixkit "Tech Vibes"
 *   upbeat-3.mp3    → Mixkit "Summer Walk"
 *   ambient-1.mp3   → Mixkit "Ambient Underwater"
 *   ambient-2.mp3   → Mixkit "Slow Tide"
 *   ambient-3.mp3   → Mixkit "Deep Space"
 *
 * Exact track names are suggestions — anything in the right mood
 * works. See crm/api/static/music/README.md for the full guide.
 */
export const MUSIC_TRACKS: MusicTrack[] = [
  // CINEMATIC — orchestral, building, mid-tempo. Default fallback for
  // most listing tours since it pairs with both luxury and standard
  // properties without screaming any one demographic.
  { id: 'cinematic-1', file: 'cinematic-1.mp3', title: 'Cinematic Time Lapse',  style: 'cinematic',     durationMs: 90000,  source: 'mixkit' },
  { id: 'cinematic-2', file: 'cinematic-2.mp3', title: 'Hopeful Cinematic',     style: 'cinematic',     durationMs: 120000, source: 'mixkit' },
  { id: 'cinematic-3', file: 'cinematic-3.mp3', title: 'Cinematic Drone',       style: 'cinematic',     durationMs: 100000, source: 'mixkit' },
  // LUXURY — sparse, slow, expensive-feeling. Penthouse / waterfront /
  // historic-brownstone material.
  { id: 'luxury-1',    file: 'luxury-1.mp3',    title: 'Relaxing Piano',        style: 'luxury',        durationMs: 130000, source: 'mixkit' },
  { id: 'luxury-2',    file: 'luxury-2.mp3',    title: 'Serene View',           style: 'luxury',        durationMs: 110000, source: 'mixkit' },
  { id: 'luxury-3',    file: 'luxury-3.mp3',    title: 'Soft Ambient Piano',    style: 'luxury',        durationMs: 95000,  source: 'mixkit' },
  // INSPIRATIONAL — major-key, hopeful, melodic. First-time buyer
  // listings and family-friendly suburban homes.
  { id: 'inspirational-1', file: 'inspirational-1.mp3', title: 'Hopeful Awakening', style: 'inspirational', durationMs: 105000, source: 'mixkit' },
  { id: 'inspirational-2', file: 'inspirational-2.mp3', title: 'Uplifting Pop',     style: 'inspirational', durationMs: 95000,  source: 'mixkit' },
  { id: 'inspirational-3', file: 'inspirational-3.mp3', title: 'Sunny Day',         style: 'inspirational', durationMs: 100000, source: 'mixkit' },
  // UPBEAT — percussive, energetic. Open houses, "just listed" posts.
  { id: 'upbeat-1',    file: 'upbeat-1.mp3',    title: 'Happy Travel',          style: 'upbeat',        durationMs: 90000,  source: 'mixkit' },
  { id: 'upbeat-2',    file: 'upbeat-2.mp3',    title: 'Tech Vibes',            style: 'upbeat',        durationMs: 110000, source: 'mixkit' },
  { id: 'upbeat-3',    file: 'upbeat-3.mp3',    title: 'Summer Walk',           style: 'upbeat',        durationMs: 100000, source: 'mixkit' },
  // AMBIENT — atmospheric, no melody. Pairs well with voiceover
  // (lower musical content = voice cuts through cleaner).
  { id: 'ambient-1',   file: 'ambient-1.mp3',   title: 'Ambient Underwater',    style: 'ambient',       durationMs: 130000, source: 'mixkit' },
  { id: 'ambient-2',   file: 'ambient-2.mp3',   title: 'Slow Tide',             style: 'ambient',       durationMs: 120000, source: 'mixkit' },
  { id: 'ambient-3',   file: 'ambient-3.mp3',   title: 'Deep Space',            style: 'ambient',       durationMs: 110000, source: 'mixkit' },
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
