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
  };
  start: number;
  length: number;
  /** Linear volume 0..1. Shotstack treats 1.0 as the source level.
   *  Audio asset clips only — ignored on image/video/html clips. */
  volume?: number;
  transition?: { in?: string; out?: string };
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

const SHOTSTACK_BASE = () => env.SHOTSTACK_ENV === 'v1'
  ? 'https://api.shotstack.io/v1'
  : 'https://api.shotstack.io/stage';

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
  return { jobId: data.response.id, mock: false };
}
