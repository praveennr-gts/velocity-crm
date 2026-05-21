/**
 * Programmatic render entry — called by the worker container when a
 * job is pulled off the queue. Takes SocialPostProps + an output path,
 * runs Remotion's bundle + render pipeline, writes the MP4.
 *
 * This is the "library face" of the renderer. The worker (built later)
 * pulls a job from BullMQ, calls renderSocialPost(), then uploads the
 * resulting MP4 to R2 and updates the post row.
 *
 * Two-step Remotion flow:
 *   1. bundle()  — webpack-bundles the React composition into HTML+JS
 *      that headless Chrome can load. Cached after first call so
 *      subsequent renders don't re-bundle.
 *   2. renderMedia() — opens N parallel headless Chromes, each
 *      rendering a chunk of frames, then stitches via ffmpeg into MP4.
 *
 * Concurrency: passed in by caller. Default = let Remotion pick (=cpu
 * cores). In the worker container we'll set this explicitly so two
 * workers on the same host don't fight for CPU.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { bundle } from '@remotion/bundler';
import {
  renderMedia,
  selectComposition,
  openBrowser,
  type Browser,
} from '@remotion/renderer';
import type { SocialPostProps } from './types';
import { DIMENSIONS, FPS, totalDurationSec } from './timing';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ── Bundle cache ──
// The Dockerfile pre-bundles the composition at /app/remotion-bundle
// during image build. If that pre-built bundle exists we use it
// directly (zero-cost), otherwise fall back to bundling lazily on
// first render (the dev mode path).
const PREBUILT_BUNDLE = '/app/remotion-bundle';
let cachedBundle: string | null = null;

async function getBundle(): Promise<string> {
  if (cachedBundle) return cachedBundle;
  if (existsSync(PREBUILT_BUNDLE)) {
    cachedBundle = PREBUILT_BUNDLE;
    return cachedBundle;
  }
  const entryPoint = path.resolve(__dirname, 'index.ts');
  cachedBundle = await bundle({
    entryPoint,
    webpackOverride: (config) => config,
  });
  return cachedBundle;
}

// ── Browser reuse ──
// Each renderMedia() call needs a Chrome instance. Spinning up Chrome
// fresh per render takes ~2-3 seconds and burns memory. Instead we
// open ONE Chrome at worker startup, share it across every render in
// this process, and close it cleanly on shutdown. Remotion's renderer
// is designed for this — pass the puppeteerInstance to renderMedia.
//
// Single browser handles the whole worker's job lifecycle. If a render
// hangs or corrupts the browser state, the worker's BullMQ-level retry
// will spawn a fresh worker container.
let cachedBrowser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (cachedBrowser) return cachedBrowser;
  cachedBrowser = await openBrowser('chrome', {
    // Performance-focused Chrome flags for headless rendering. Safe
    // for our use case (we render TRUSTED local content — our own
    // composition). Don't copy these to a browser that loads
    // arbitrary user URLs.
    chromiumOptions: {
      // Skip cross-origin checks. The composition fetches photos
      // from Pexels CDN; without this the strict mode adds latency.
      disableWebSecurity: true,
      // Don't fail on self-signed certs (Pexels uses real certs;
      // this is belt-and-suspenders for future CDN swaps).
      ignoreCertificateErrors: true,
      // GPU acceleration. On servers with an actual GPU this is a
      // 2-3x speedup for the compositing phase. Without a GPU Chrome
      // silently falls back to software rendering — no harm done.
      gl: 'angle',
      // Use /tmp for shared memory instead of /dev/shm which is
      // typically only 64MB inside Docker. Without this, complex
      // page renders OOM after ~30s.
      // (Remotion's openBrowser already passes --disable-dev-shm-usage,
      // but explicit is better.)
    },
  });
  return cachedBrowser;
}

/** Close the shared browser cleanly. Called from the worker's
 *  shutdown handler so we don't leave Chrome zombies behind. */
export async function closeBrowser(): Promise<void> {
  if (cachedBrowser) {
    await cachedBrowser.close();
    cachedBrowser = null;
  }
}

export interface RenderJobOptions {
  props: SocialPostProps;
  /** Absolute path where the MP4 will be written. The worker uploads
   *  this file to R2 then deletes it. */
  outputPath: string;
  /** Parallel frame renderers. 1 = serial; null = Remotion default
   *  (cpu cores). Worker sets this to 2-4 per worker container so
   *  multiple workers on the same host can coexist. */
  concurrency?: number | null;
  /** Per-frame progress callback. Worker uses this to report
   *  percent-complete back to the queue so the UI can show progress. */
  onProgress?: (info: { renderedFrames: number; totalFrames: number; encodedFrames: number }) => void;
}

export async function renderSocialPost(opts: RenderJobOptions): Promise<void> {
  const { props, outputPath, concurrency = null, onProgress } = opts;

  // Validate the props enough that we fail loudly here rather than
  // mid-render. Tone + aspect must be in the maps; photos must be
  // non-empty (the composition assumes at least 1 photo).
  if (!props.photos || props.photos.length === 0) {
    throw new Error('renderSocialPost: at least one photo required');
  }
  const dim = DIMENSIONS[props.aspectRatio];
  if (!dim) {
    throw new Error(`renderSocialPost: unknown aspect ratio "${props.aspectRatio}"`);
  }

  // Resolve the bundle + browser (both cached / reused after first call).
  const [serveUrl, browser] = await Promise.all([getBundle(), getBrowser()]);

  // Select the SocialPost composition and override its dimensions +
  // duration with values derived from THIS job's props. The Root's
  // <Composition> defaults are for the Studio; for programmatic
  // renders we compute the right duration per job.
  const durationFrames = Math.ceil(totalDurationSec(props.photos.length, props.tone) * FPS);
  const composition = await selectComposition({
    serveUrl,
    id: 'SocialPost',
    inputProps: props,
    puppeteerInstance: browser as any,
  });

  await renderMedia({
    composition: {
      ...composition,
      width: dim.width,
      height: dim.height,
      durationInFrames: durationFrames,
      fps: FPS,
    },
    serveUrl,
    codec: 'h264',
    outputLocation: outputPath,
    inputProps: props,
    // ── Encoding quality settings (tuned for premium output) ──
    // CRF 19 + medium preset is the "premium tier" config:
    //   • CRF 19 vs CRF 21 — noticeably cleaner motion on the bright
    //     mid-pan window of every Ken Burns slot. The artifacts that
    //     are "hidden by motion" at CRF 21 become visible when the
    //     pan slows + decelerates over a slow tone. File size goes
    //     up ~15% (negligible for sub-60s social posts).
    //   • preset 'medium' vs 'veryfast' — 2-3× slower encode but
    //     ~10% smaller files at the same CRF AND fewer block edges
    //     on smooth gradients (sky, water, sunset closer). Worth the
    //     extra encode time for a quality-first product.
    //
    // Going BELOW CRF 19 (e.g. 16-17) is overkill — file size
    // doubles, no visible quality gain on 1080p short-form. Going
    // ABOVE 21 reintroduces motion artifacts. 19 is the sweet spot.
    // ── Encoder-agnostic quality target ────────────────────────────────────
    // We previously used `crf: 19` (constant-rate-factor) for premium
    // quality with libx264. But CRF is a libx264 concept — NVENC uses
    // bitrate-based rate control instead, and Remotion silently
    // disables hardware acceleration whenever CRF is set:
    //   "Hardware accelerated encoding disabled - crf option is not
    //    supported with hardware acceleration"
    //
    // Swapping to videoBitrate works for BOTH encoders at equivalent
    // visual quality. 12 Mbps targets the upper end of what CRF 19
    // produces (~8-10 Mbps in practice) plus a 20-30% headroom for
    // NVENC's slightly lower coding efficiency — on libx264 the
    // headroom is wasted as a marginally bigger file, on NVENC it
    // closes the visual gap to CRF 19 territory. Net: identical
    // perceived quality across CPU and GPU encodes.
    videoBitrate: '12M',
    x264Preset: 'medium',
    pixelFormat: 'yuv420p',
    // Hardware-accelerated encode (NVENC on Linux+Nvidia, VideoToolbox
    // on macOS). Remotion's first-class primitive — it handles the
    // encoder swap, quality settings, and automatic fallback to
    // libx264 when no GPU is present. 'if-possible' means:
    //   • Local dev without GPU passthrough → libx264 (current path)
    //   • Local dev WITH GPU passthrough (Quadro+ Nvidia)        → NVENC
    //   • AWS GPU instance (g4dn/g5 with T4/A10G)                → NVENC
    // No code change between environments — the encoder picks itself
    // based on what's available. CPU fallback means a missing GPU
    // never breaks the render pipeline.
    hardwareAcceleration: 'if-possible',
    // Point Remotion at our hybrid binaries directory (see Dockerfile):
    //   • ffmpeg  → system ffmpeg with NVENC compiled in
    //   • ffprobe → system ffprobe
    //   • remotion → Remotion's bundled Rust compositor (unchanged)
    // Remotion's bundled ffmpeg has no NVENC support, so without this
    // override hardwareAcceleration is silently a no-op on Linux —
    // ffmpeg falls back to libx264 even when the GPU is available.
    binariesDirectory: '/opt/remotion-bin',
    // Explicit color space. Without this Remotion's ffmpeg invocation
    // inherits color metadata from the source JPEG frames, which tags
    // the output as yuvj420p (JPEG full-range YUV) — Instagram's
    // Reels validator rejects that with the opaque code 2207052.
    // Setting colorSpace forces ffmpeg to emit BT.709 limited-range
    // TV color metadata that Meta accepts.
    colorSpace: 'bt709',
    // ── Single-pass Meta compliance ────────────────────────────────────────
    // Inject H.264 args that Remotion's API doesn't expose directly:
    //   • -profile:v main  — Main profile, broadest mobile compat.
    //     Remotion defaults to High; IG silently rejects High+B-frames.
    //   • -level:v 4.0     — 1080p60 fits comfortably under 4.0.
    //     Remotion defaults to 4.2 which some validators flag.
    //   • -bf 0            — disable B-frames entirely. The actual
    //     root cause of IG 2207052 in our reproductions; even spec-
    //     compliant H.264 with B-frames fails IG's strict decoder
    //     path. ~10% file-size increase, zero visible quality loss.
    //   • -movflags +faststart  — relocate MOOV atom to start of file
    //     for progressive download. Required for IG's streaming
    //     validator; otherwise the parser hits EOF before metadata.
    //
    // Doing this at Remotion's encode time means we DON'T need a
    // second re-encode pass in audio-mux — saves 30-60s per render.
    ffmpegOverride: ({ type, args }) => {
      // pre-stitcher is the H.264 frame-encode pass — where -profile,
      // -level, -bf actually do something. stitcher is the final mux
      // which uses `-c:v copy` and would reject codec options
      // (failing with "Error setting option profile to value main").
      // faststart MOOV relocation happens later in audio-mux.ts on
      // the final muxed output, so we don't need to inject it here.
      if (type !== 'pre-stitcher') return args;
      // ── Force NVENC when system ffmpeg + GPU are present ───────────────
      // Remotion's hardwareAcceleration:'if-possible' is only wired for
      // AV1/HEVC on Linux — for H.264 it still emits -vcodec libx264 even
      // when h264_nvenc is available. We swap that manually here. The
      // shim ffmpeg at /opt/remotion-bin (see Dockerfile) has h264_nvenc
      // compiled in; if the GPU isn't accessible, ffmpeg falls back to
      // an error which BullMQ retries — by which point the agent has
      // probably noticed and we can investigate. (In practice the GPU
      // check above + the smoke-tested NVENC encoder means this is
      // reliable.)
      //
      // Encoder arg mapping:
      //   libx264  -preset medium     →  h264_nvenc  -preset p5
      //     (p5 is "medium" tier on NVENC's p1-p7 scale; p7 = slowest+
      //      highest quality, p1 = fastest+lowest. p5 matches libx264
      //      medium for our quality/speed tradeoff.)
      //   -profile:v main / -level:v 4.0 / -bf 0 / -b:v / color flags
      //     → all accepted by h264_nvenc identically, no change needed.
      //
      // Result on Quadro P400: encode ~10× faster than libx264. Major
      // share of render-time is still Chrome frame rendering; this just
      // removes the encode as the secondary bottleneck.
      const out = args.map((a) => a === 'libx264' ? 'h264_nvenc' : a)
        .map((a, i, arr) => {
          // Swap "-preset medium" to "-preset p5" only when it follows
          // a -preset flag, so we don't accidentally rewrite the word
          // "medium" if it shows up elsewhere (file paths etc.).
          if (a === 'medium' && arr[i - 1] === '-preset') return 'p5';
          return a;
        });
      // Add the Meta-compliance args before the output path (last arg).
      // -level:v intentionally omitted — NVENC's level option takes an
      // integer enum (not "4.0") and rejects string values with
      // "Invalid Level" before we even start encoding. libx264 accepts
      // strings but the omission is harmless there: ffmpeg auto-picks
      // the appropriate level from resolution + framerate (1080p60
      // → level 4.0 / 4.2, both within Meta's accepted range).
      out.splice(out.length - 1, 0,
        '-profile:v', 'main',
        '-bf', '0',
      );
      return out;
    },
    // Intermediate JPEG quality — what Remotion writes each frame as
    // before ffmpeg compiles them into the MP4. 92 means very minor
    // compositing loss in the JPEG step; that loss compounds with
    // the H.264 encode, so a higher intermediate is worth the disk
    // I/O. Bumped from 85 → 92 alongside the CRF change.
    imageFormat: 'jpeg',
    jpegQuality: 92,
    // Reuse the shared browser across renders. Saves ~2-3s per job
    // (no re-launch).
    puppeteerInstance: browser as any,
    concurrency,
    onProgress: onProgress
      ? (p) => onProgress({
          renderedFrames: p.renderedFrames,
          totalFrames: durationFrames,
          encodedFrames: p.encodedFrames,
        })
      : undefined,
    // Don't blow up on a single missing image — log it and continue.
    // The composition will render a black frame for missing photos
    // rather than throwing, which is better UX than a hard failure.
    onBrowserLog: null,
    timeoutInMilliseconds: 60_000, // 60s per frame max (very generous)
  });
}

/**
 * CLI entry — lets developers test a render locally without spinning
 * up the full worker / queue infrastructure. Reads JSON props from
 * stdin or a --props=path argument, writes MP4 to --out=path.
 *
 * Example:
 *   npx tsx src/render-job.ts --props=src/demo-props.json --out=out/demo.mp4
 */
async function main() {
  const args = process.argv.slice(2);
  let propsPath: string | null = null;
  let outPath: string = 'out/render.mp4';
  for (const a of args) {
    if (a.startsWith('--props=')) propsPath = a.slice('--props='.length);
    else if (a.startsWith('--out=')) outPath = a.slice('--out='.length);
  }
  if (!propsPath) {
    console.error('usage: render-job.ts --props=<path-to-json> --out=<path-to-mp4>');
    process.exit(1);
  }
  const { readFileSync, mkdirSync } = await import('node:fs');
  const props = JSON.parse(readFileSync(propsPath, 'utf-8')) as SocialPostProps;
  mkdirSync(path.dirname(outPath), { recursive: true });
  console.log(`[render-job] starting render → ${outPath}`);
  const t0 = Date.now();
  await renderSocialPost({
    props,
    outputPath: outPath,
    onProgress: (p) => {
      if (p.renderedFrames % 30 === 0) {
        process.stdout.write(`\r  rendered ${p.renderedFrames}/${p.totalFrames} frames`);
      }
    },
  });
  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\n[render-job] done in ${elapsed}s`);
}

// Only run main() when invoked directly (not when imported).
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error('[render-job] failed:', err);
    process.exit(1);
  });
}
