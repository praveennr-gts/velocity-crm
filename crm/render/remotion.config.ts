/**
 * Remotion build/render configuration. Defaults apply to `remotion render`
 * and the Studio. The programmatic render entry (render-job.ts) sets its
 * own equivalent options via the renderMedia() call, so this file mainly
 * shapes the developer experience (Studio, demo CLI renders).
 *
 * Why H.264 + CRF 18:
 *   • H.264 is the de-facto standard for social platforms (IG/FB/TikTok all
 *     accept it directly; alternatives like H.265 sometimes need re-encode).
 *   • CRF 18 is "visually lossless" — slightly larger files than CRF 23 but
 *     no artifacts on the kind of high-contrast text overlays we render.
 *     At ~30 sec output we're talking 8–15 MB per video; storage is cheap.
 *   • Pixel format yuv420p — required by Instagram and Safari; not all
 *     codecs default to it.
 */
import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setCodec('h264');
Config.setCrf(18);
Config.setPixelFormat('yuv420p');
// Concurrency for CLI/Studio commands. We let it be the default (CPU
// cores). The programmatic renderer (render-job.ts) sets this
// explicitly per-job so multiple workers on the same host don't fight
// for CPU. Older versions of Remotion accepted 0 here ("auto") but
// the current 4.x requires a minimum of 1.
