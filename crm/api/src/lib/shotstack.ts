/**
 * Shotstack video rendering client.
 *
 * Shotstack is a JSON-driven cloud video editing API. We POST an edit
 * spec, they render it, then call our webhook with the resulting MP4 URL.
 *
 * Two operating modes — controlled by SHOTSTACK_API_KEY:
 *
 *   • MOCK MODE (no key set)
 *     submitRender() returns a fake job id immediately and schedules an
 *     in-process callback after ~5 seconds with a placeholder MP4 URL.
 *     Lets us exercise the full render → poll → display pipeline in dev
 *     without burning paid Shotstack credits or waiting on real renders.
 *     This is the default — the system is fully functional in mock mode.
 *
 *   • LIVE MODE (key set)
 *     Submits the edit JSON to Shotstack's REST API at the configured
 *     environment (SHOTSTACK_ENV = 'stage' free / 'v1' paid). Shotstack
 *     calls our /social-renders/callback webhook when the render is
 *     complete. We map their job → our social_post by storing the
 *     Shotstack job id on the post row (renderedVideoUrl stays null
 *     until the callback fires).
 *
 * The translator (buildShotstackEdit) is shared between modes — mock
 * just doesn't send the result anywhere. Lets us inspect the JSON we'd
 * send before we have credentials.
 */
import { env } from './env.js';

export interface ShotstackSubmitResult {
  jobId: string;          // Shotstack 'render id' OR a mock 'mock_xxx' string
  mock: boolean;          // true if mock-mode response
}

export interface ShotstackCallbackPayload {
  type: 'render';
  action: 'render';
  id: string;
  status: 'queued' | 'fetching' | 'rendering' | 'saving' | 'done' | 'failed';
  url?: string;           // signed MP4 URL once status='done'
  error?: string;
}

// Minimal subset of the Shotstack edit JSON we use. The full spec
// has many more fields — see https://shotstack.io/docs/api/.
export interface ShotstackEdit {
  timeline: {
    background?: string;
    tracks: ShotstackTrack[];
  };
  output: {
    format: 'mp4';
    resolution: 'sd' | 'hd' | '1080';
    aspectRatio?: '9:16' | '1:1' | '16:9';
    fps?: number;
  };
  callback?: string;
}

export interface ShotstackTrack { clips: ShotstackClip[]; }

export interface ShotstackClip {
  asset: {
    type: 'image' | 'video' | 'html' | 'title' | 'audio';
    src?: string;
    html?: string;
    text?: string;
    /** Linear volume 0..1. Shotstack treats 1.0 as the source level.
     *  Only valid for asset.type === 'audio'. Shotstack's schema
     *  rejects volume at clip level — it must live INSIDE the audio
     *  asset object. (We learned this the hard way: a clip-level
     *  volume returned `Unknown property "volume" at timeline.tracks
     *  [0].clips[0]` and 503'd the render.) */
    volume?: number;
    /** HTML asset fields. Used for the text overlay band that
     *  composites status / address / price / stats on top of the
     *  photo carousel (see buildOverlayHtmlClip). All four fields
     *  are required when type === 'html'. */
    css?: string;
    width?: number;
    height?: number;
    background?: string;
  };
  start: number;
  length: number;
  transition?: { in?: string; out?: string };
  /** Anchor point inside the output frame for this clip. Shotstack
   *  composites the clip at this anchor; we use it to pin the status
   *  pill top-left and the info band to the bottom of the frame.
   *  Without explicit position, Shotstack defaults to "center" which
   *  caused our v1 single-overlay to render mid-frame instead of
   *  filling it. */
  position?: 'top' | 'topRight' | 'right' | 'bottomRight' | 'bottom' | 'bottomLeft' | 'left' | 'topLeft' | 'center';
  /** Pixel offset from the anchor. Used to inset the status pill from
   *  the corner so it doesn't hug the edge. Values in pixels relative
   *  to the output frame; y is positive going DOWN from the anchor. */
  offset?: { x?: number; y?: number };
  // Shotstack ships several built-in pan/zoom presets that approximate
  // Ken Burns without us shipping per-frame keyframes. v1 uses these.
  // Pixel-perfect match to our preview will land in a follow-up commit
  // via Shotstack's keyframe `transform` API.
  effect?:
    | 'zoomIn' | 'zoomInSlow' | 'zoomInFast'
    | 'zoomOut' | 'zoomOutSlow' | 'zoomOutFast'
    | 'slideLeft' | 'slideLeftSlow' | 'slideLeftFast'
    | 'slideRight' | 'slideRightSlow' | 'slideRightFast'
    | 'slideUp' | 'slideUpSlow' | 'slideUpFast'
    | 'slideDown' | 'slideDownSlow' | 'slideDownFast';
  fit?: 'crop' | 'cover' | 'contain' | 'none';
}

// Shotstack splits its REST surface across three top-level paths:
//   /edit/{env}      — render submission + status polling
//   /ingest/{env}    — file upload (signed URL flow)
//   /serve/{env}     — asset distribution (not used here yet)
// env is "stage" (sandbox, free, watermarked) or "v1" (production, paid).
export const SHOTSTACK_BASE = () => `https://api.shotstack.io/edit/${env.SHOTSTACK_ENV}`;
export const SHOTSTACK_INGEST_BASE = () => `https://api.shotstack.io/ingest/${env.SHOTSTACK_ENV}`;

// Single source of truth for "are we live?" — used by submit and by the
// callback handler (mock callbacks bypass the signature check).
export function isShotstackLive(): boolean {
  return !!env.SHOTSTACK_API_KEY;
}

// Mock-mode in-process callback scheduling. The route layer registers
// a one-shot handler at /social-renders/callback; mock mode invokes it
// via this dispatcher so the rest of the flow doesn't have to care.
// Stored as a module-local because in mock mode we never serialize the
// callback to HTTP — we just run it in-process after a delay.
let mockCallbackDispatcher: ((p: ShotstackCallbackPayload) => Promise<void>) | null = null;
export function registerMockCallbackDispatcher(fn: typeof mockCallbackDispatcher): void {
  mockCallbackDispatcher = fn;
}

/**
 * Submit an edit JSON to Shotstack for rendering. Returns the render
 * job id (or a `mock_xxx` id in mock mode).
 *
 * Mock mode behavior:
 *   1. Returns a synthetic job id immediately.
 *   2. After ~5 seconds, fires the registered mock callback with a
 *      placeholder MP4 URL. This simulates Shotstack's real callback
 *      so the rest of the system behaves identically.
 *   3. No HTTP, no cost, no waiting on external services.
 */
export async function submitRender(edit: ShotstackEdit): Promise<ShotstackSubmitResult> {
  if (!isShotstackLive()) {
    const jobId = 'mock_' + Math.random().toString(36).slice(2, 12);
    // Fire the simulated callback ~5s later. Keep this generous enough
    // that the frontend polling UI gets to show its "rendering…" state
    // for a beat, but short enough that dev cycles feel snappy.
    setTimeout(() => {
      if (!mockCallbackDispatcher) {
        console.warn('[shotstack-mock] no callback dispatcher registered — skipping');
        return;
      }
      // Placeholder MP4 URL. In live mode this is the signed
      // Shotstack CDN URL of the rendered file; in mock mode it
      // points at a stable public sample (Big Buck Bunny — the
      // canonical browser-test video, ~1MB, plays in every player)
      // so the agent sees something move when they click the play
      // overlay during dev / demo. Swap in any other public MP4 if
      // you want a more on-brand placeholder.
      void mockCallbackDispatcher({
        type: 'render',
        action: 'render',
        id: jobId,
        status: 'done',
        url: 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/720/Big_Buck_Bunny_720_10s_1MB.mp4',
      });
    }, 5000);
    return { jobId, mock: true };
  }

  // Live mode — actually POST to Shotstack.
  const res = await fetch(`${SHOTSTACK_BASE()}/render`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': env.SHOTSTACK_API_KEY!,
    },
    body: JSON.stringify(edit),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Shotstack render submit failed: ${res.status} ${body}`);
  }
  const data = await res.json() as { success: boolean; message: string; response?: { id: string } };
  if (!data.success || !data.response?.id) {
    throw new Error(`Shotstack render submit unexpected response: ${JSON.stringify(data)}`);
  }
  const jobId = data.response.id;
  // Kick off server-side polling — Shotstack normally webhooks back
  // when the render finishes, but that requires a public URL for the
  // CRM API (CRM_API_PUBLIC_URL). For local dev without a tunnel,
  // we poll Shotstack's GET /render/:id endpoint until the render
  // hits 'done' or 'failed', then route the result through the same
  // mockCallbackDispatcher the in-process mock uses. Frontend's
  // 6-second poll picks up the resulting post-row update.
  void pollRenderUntilDone(jobId);
  return { jobId, mock: false };
}

/**
 * Poll Shotstack until the render finishes. Used in live mode when no
 * public webhook URL is configured — we drive the "render done" event
 * via polling instead of waiting for a callback we'd never receive.
 *
 * Polls every 5 seconds for up to 5 minutes (60 attempts). When the
 * render hits 'done' (success) or 'failed' (error), the registered
 * mock callback dispatcher fires with the same payload shape Shotstack
 * would have webhooked us — so the route handler doesn't need to know
 * whether the event came from polling or a real webhook.
 *
 * Errors during polling (network blips, Shotstack 5xx, etc.) don't
 * abort the poll loop — they just log and try again next tick. The
 * 5-minute cap is the safety valve.
 */
async function pollRenderUntilDone(jobId: string): Promise<void> {
  const POLL_INTERVAL_MS = 5000;
  const MAX_ATTEMPTS = 60;
  let attempts = 0;
  const tick = async () => {
    attempts++;
    if (attempts > MAX_ATTEMPTS) {
      console.warn(`[shotstack] poll timeout for ${jobId} after ${MAX_ATTEMPTS} attempts`);
      return;
    }
    try {
      const res = await fetch(`${SHOTSTACK_BASE()}/render/${jobId}`, {
        headers: { 'x-api-key': env.SHOTSTACK_API_KEY! },
      });
      if (!res.ok) {
        console.warn(`[shotstack] poll ${jobId}: HTTP ${res.status} — retrying`);
        setTimeout(tick, POLL_INTERVAL_MS);
        return;
      }
      const data = await res.json() as { response?: { status: string; url?: string; error?: string } };
      const status = data.response?.status;
      if (status === 'done') {
        console.log(`[shotstack] ${jobId} done — ${data.response?.url}`);
        if (mockCallbackDispatcher) {
          await mockCallbackDispatcher({
            type: 'render', action: 'render',
            id: jobId, status: 'done',
            url: data.response?.url,
          });
        }
        return;
      }
      if (status === 'failed') {
        console.warn(`[shotstack] ${jobId} failed: ${data.response?.error}`);
        if (mockCallbackDispatcher) {
          await mockCallbackDispatcher({
            type: 'render', action: 'render',
            id: jobId, status: 'failed',
            error: data.response?.error,
          });
        }
        return;
      }
      // queued / fetching / rendering / saving — keep polling
      setTimeout(tick, POLL_INTERVAL_MS);
    } catch (err: any) {
      console.warn(`[shotstack] poll error for ${jobId}:`, err?.message);
      setTimeout(tick, POLL_INTERVAL_MS);
    }
  };
  setTimeout(tick, POLL_INTERVAL_MS);
}
