/**
 * Shotstack Ingest API client — uploads audio assets (music tracks
 * + Azure-synthesized narration) to Shotstack's CDN so the render
 * workers can fetch them. Without this, our local /music/* files and
 * data: URL voice would be unreachable from Shotstack's infrastructure.
 *
 * The upload flow is a three-step dance:
 *   1. POST /ingest/{env}/upload → returns a signed S3 URL + source id
 *   2. PUT the file bytes to the signed URL (no Content-Type header —
 *      Shotstack is strict about this, it breaks the signature)
 *   3. Poll GET /ingest/{env}/sources/{id} until status === "ready",
 *      then read data.attributes.source for the permanent CDN URL
 *
 * Once a source is "ready", the URL is permanent (S3-backed). That
 * means MUSIC tracks (which never change) can be uploaded once per
 * Shotstack environment and the URL cached forever; VOICE files are
 * per-post so we upload per-render but cache on the post row.
 *
 * Both caches are designed so the SECOND render of the same post
 * incurs zero ingest cost — only Azure + Shotstack render.
 */
import { env } from './env.js';
import { SHOTSTACK_INGEST_BASE, isShotstackLive } from './shotstack.js';

interface UploadInitResponse {
  data: {
    id: string;
    attributes: {
      url: string;      // signed URL to PUT bytes to
      expires?: string;
    };
  };
}

interface SourceStatusResponse {
  data?: {
    id: string;
    attributes: {
      status: string;   // "queued" | "processing" | "ready" | "failed"
      source?: string;  // permanent CDN URL (present when ready)
      error?: string;
    };
  };
}

/**
 * Upload raw bytes to Shotstack and return the permanent CDN URL.
 * Throws on any failure (caller can decide to render without the asset).
 *
 * Typical timings (sandbox):
 *   - upload init: ~300ms
 *   - PUT 3MB MP3: ~1-2s
 *   - poll until ready: 2-5s
 *   Total: ~4-8s
 */
export async function uploadToShotstack(bytes: Buffer, label?: string, filename?: string): Promise<string> {
  if (!isShotstackLive()) {
    throw new Error('uploadToShotstack: SHOTSTACK_API_KEY is not configured');
  }
  // ── Step 1: request a signed URL ──
  // We MUST include a `filename` with a real extension here. Without
  // it, Shotstack's processing pipeline can't determine the file type
  // from the upload (we deliberately don't send a Content-Type on the
  // PUT — see step 2). The processing step then fails with
  // "The file type could not be detected. Provide a filename with
  // extension in the upload request, or set a Content-Type header
  // when uploading the file." Discovered the hard way: every music
  // upload silently fell back to "no music" on every render.
  const initBody: Record<string, unknown> = {};
  if (filename) initBody.filename = filename;
  const initRes = await fetch(`${SHOTSTACK_INGEST_BASE()}/upload`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': env.SHOTSTACK_API_KEY!,
    },
    body: JSON.stringify(initBody),
  });
  if (!initRes.ok) {
    const body = await initRes.text().catch(() => '');
    throw new Error(`Shotstack upload init failed (${label||'unknown'}): ${initRes.status} ${body.slice(0, 200)}`);
  }
  const init = await initRes.json() as UploadInitResponse;
  const sourceId = init.data?.id;
  const signedUrl = init.data?.attributes?.url;
  if (!sourceId || !signedUrl) {
    throw new Error(`Shotstack upload init: malformed response: ${JSON.stringify(init).slice(0, 200)}`);
  }
  // ── Step 2: PUT the bytes ──
  // IMPORTANT: do NOT set Content-Type here. Shotstack signs the URL
  // assuming the default content type; including a header changes the
  // signature and the PUT will fail with an auth error.
  const putRes = await fetch(signedUrl, {
    method: 'PUT',
    body: bytes,
  });
  if (!putRes.ok) {
    const body = await putRes.text().catch(() => '');
    throw new Error(`Shotstack upload PUT failed (${label||sourceId}): ${putRes.status} ${body.slice(0, 200)}`);
  }
  // ── Step 3: poll until processed ──
  // For pure audio uploads this is typically 1-3 polls. The 30-attempt
  // / 1.5s cap (~45s) is a generous ceiling — failure on a small audio
  // file would indicate a Shotstack issue worth alerting on.
  const POLL_INTERVAL_MS = 1500;
  const MAX_ATTEMPTS = 30;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
    const statusRes = await fetch(`${SHOTSTACK_INGEST_BASE()}/sources/${sourceId}`, {
      headers: { 'x-api-key': env.SHOTSTACK_API_KEY! },
    });
    if (!statusRes.ok) continue;
    const status = await statusRes.json() as SourceStatusResponse;
    const attrs = status.data?.attributes;
    if (attrs?.status === 'ready' && attrs.source) {
      return attrs.source;
    }
    if (attrs?.status === 'failed') {
      throw new Error(`Shotstack source processing failed (${label||sourceId}): ${attrs.error||'unknown'}`);
    }
    // queued | processing — keep polling
  }
  throw new Error(`Shotstack source ${sourceId} did not become ready within ${(MAX_ATTEMPTS*POLL_INTERVAL_MS)/1000}s`);
}

/**
 * In-memory cache of music track id → Shotstack CDN URL. Music files
 * are immutable (the manifest references specific filenames), so once
 * a track is uploaded we never need to re-upload it for the life of
 * the process. Lost on container restart — first render after a
 * restart re-uploads. Could persist to disk if container churn
 * becomes a concern; not worth the complexity at v1.
 *
 * Keyed by `${envName}:${trackId}` so switching SHOTSTACK_ENV from
 * stage → v1 cleanly re-uploads to the new environment.
 */
const MUSIC_URL_CACHE = new Map<string, string>();

/**
 * Ensure a music track is hosted on Shotstack's CDN; return the URL.
 * First call uploads + caches; subsequent calls return the cached URL.
 *
 * @param trackId    — manifest track id (e.g., "cinematic-1")
 * @param bytes      — file contents read from crm/api/static/music/*.mp3
 */
export async function ensureMusicOnShotstack(trackId: string, bytes: Buffer): Promise<string> {
  const cacheKey = `${env.SHOTSTACK_ENV}:${trackId}`;
  const cached = MUSIC_URL_CACHE.get(cacheKey);
  if (cached) return cached;
  // Pass a real .mp3 filename — Shotstack needs the extension to
  // determine the file type for processing (see uploadToShotstack
  // comment). Manifest track ids are filename-stem-like (e.g.,
  // "cinematic-1"); appending .mp3 matches the actual format we ship.
  const url = await uploadToShotstack(bytes, `music:${trackId}`, `${trackId}.mp3`);
  MUSIC_URL_CACHE.set(cacheKey, url);
  return url;
}
