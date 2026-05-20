/**
 * ffmpeg audio mux — layers voiceover + background music onto the
 * silent MP4 that Remotion produces.
 *
 * Remotion's renderMedia() outputs video with no audio tracks (we
 * could embed audio via Remotion's <Audio> component but that ties
 * audio assets to the React composition, which is awkward when voice
 * is per-post and music is shared. Cleaner to render silent then mux.)
 *
 * Mix model:
 *   • If only music: music plays at musicVolume across the whole video
 *   • If only voice: voice plays at voiceVolume; silent before/after
 *   • If both:   voice plays at voiceVolume; music plays underneath at
 *                a ducked level (the lower of music's "with-voice"
 *                table value or 0.4× its "no-voice" level)
 *
 * The actual volume tables live on the API side (the agent's
 * preview-time slider maps to specific linear gains). The API passes
 * the already-mapped float values to this function; we just apply
 * them via ffmpeg's `volume` audio filter.
 *
 * Why ffmpeg over a pure-Node audio mux: ffmpeg is in our container
 * already (Remotion uses it for encoding), it's battle-tested for
 * audio re-encoding, and the alternative (decode→mix→encode in JS)
 * would require pulling in a heavy audio library for no gain.
 */

import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export interface MuxOptions {
  /** Silent MP4 from Remotion. */
  videoPath: string;
  /** Where to write the final muxed MP4. Overwrites if exists. */
  outputPath: string;
  /** Voice track — local path or http(s):// URL. Optional. */
  voiceSrc?: string;
  /** Music track — local path. Optional. */
  musicSrc?: string;
  /** Linear gain for voice 0..1. Default 0.85 (medium). */
  voiceVolume?: number;
  /** Linear gain for music 0..1. Default 0.5. The API maps the slider
   *  position to "with-voice" vs "no-voice" values before passing it
   *  here; we just apply whatever number we receive. */
  musicVolume?: number;
}

/**
 * Run ffmpeg with the right filter graph for the inputs we have.
 * Returns when the output file has been written. Throws if ffmpeg
 * exits non-zero (the worker treats that as a render failure and
 * surfaces it as a "render failed — retry" state to the agent).
 */
export async function muxAudio(opts: MuxOptions): Promise<void> {
  const {
    videoPath,
    outputPath,
    voiceSrc,
    musicSrc,
    voiceVolume = 0.85,
    musicVolume = 0.5,
  } = opts;

  await fs.mkdir(path.dirname(outputPath), { recursive: true });

  // No audio at all? Just copy the silent video. Saves an ffmpeg
  // invocation (and the ~1-2s it would add to the render).
  if (!voiceSrc && !musicSrc) {
    await fs.copyFile(videoPath, outputPath);
    return;
  }

  // Build the ffmpeg argv. Inputs in order:
  //   [0] silent video
  //   [1] voice (if present)
  //   [2] music (if present, index = 2 with voice else 1 without)
  // Filter graph:
  //   • amix combines streams into one stereo track
  //   • -shortest stops at video duration so audio doesn't tail past
  const args: string[] = ['-y']; // -y = overwrite output without prompting
  args.push('-i', videoPath);
  if (voiceSrc) args.push('-i', voiceSrc);
  if (musicSrc) args.push('-i', musicSrc);

  // Build filter graph. For a single audio source we just rescale
  // volume; for two we mix them.
  const filters: string[] = [];
  if (voiceSrc && musicSrc) {
    // Two sources → mix. Use amix=duration=longest so short voice
    // tracks don't truncate the music tail (matches the preview where
    // music plays under voice and continues alone after voice ends).
    filters.push(`[1:a]volume=${voiceVolume}[a1]`);
    filters.push(`[2:a]volume=${musicVolume}[a2]`);
    filters.push(`[a1][a2]amix=inputs=2:duration=longest:dropout_transition=0[aout]`);
  } else if (voiceSrc) {
    filters.push(`[1:a]volume=${voiceVolume}[aout]`);
  } else if (musicSrc) {
    filters.push(`[1:a]volume=${musicVolume}[aout]`);
  }

  args.push('-filter_complex', filters.join(';'));
  args.push('-map', '0:v:0');      // video from the silent source
  args.push('-map', '[aout]');     // mixed/scaled audio
  // Video is already Meta-compliant from Remotion's encode (Main
  // profile, no B-frames, BT.709 limited-range, faststart MOOV — see
  // ffmpegOverride in render-job.ts). So we can stream-copy it
  // through this mux pass at zero quality loss and zero encode time,
  // adding only the audio track and the audio re-encode for the
  // voiceover/music mix. Saves ~30-60s per render vs the previous
  // approach where audio-mux did a second full video re-encode.
  args.push('-c:v', 'copy');
  // Move the MOOV atom to the start of the file ("faststart"). By
  // default ffmpeg writes MOOV at the end because it doesn't know the
  // final size until the encode finishes. Meta's IG Reels validator
  // streams the file and requires MOOV first — without faststart, IG
  // rejects with opaque error 2207052 ("media format not supported")
  // even when the codec, color space, and audio are all correct.
  // +faststart triggers a second pass that relocates the atom after
  // muxing finishes; costs a few seconds of extra I/O per render.
  args.push('-movflags', '+faststart');
  args.push('-c:a', 'aac');        // re-encode mixed audio to AAC for MP4
  args.push('-b:a', '192k');       // good audio quality, modest size
  // Meta Reels (IG + FB) require 48kHz stereo audio. Source assets
  // are often 24kHz mono (synthesized voiceover) which Meta rejects
  // with opaque codes like IG 2207052 / FB 422. Force resample +
  // upmix here so every published Reel meets the spec without
  // requiring asset-side discipline.
  args.push('-ar', '48000');       // 48 kHz sample rate (Meta-required)
  args.push('-ac', '2');           // 2 channels (stereo); upmixes mono via channel duplication
  args.push('-shortest');          // truncate to shortest input (= video)
  args.push(outputPath);

  await runFfmpeg(args);
}

/**
 * Add motion blur to a video by blending consecutive frames. Helps
 * smooth perceived motion at lower frame rates (30fps) without
 * actually rendering more frames.
 *
 * How it works: ffmpeg's `tblend` filter averages each frame with
 * the previous one. Fast-moving content (like Ken Burns pan/zoom on
 * diagonal patterns) gets a subtle blur trail that the eye reads as
 * "continuous motion" instead of "stepped frames." This is the
 * classic film technique for making 24fps look smooth.
 *
 * Trade-off: subtle softness on fast-moving content. Static content
 * (text overlays, slow pans) shows zero visible blur because there's
 * nothing to blend. Net effect for our use case: diagonal+zoom
 * patterns look noticeably smoother, status pill / address text stay
 * crisp.
 *
 * Cost: ~5-10% added to render time (one extra ffmpeg pass that has
 * to re-encode video instead of copying).
 */
export async function addMotionBlur(inputPath: string, outputPath: string): Promise<void> {
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await runFfmpeg([
    '-y',
    '-i', inputPath,
    // tblend with mode=average: each output frame is the average of
    // the current + previous input frame. Subtle, smooth blur.
    // all_mode=average all_opacity=0.5 — explicit syntax for the
    // version of ffmpeg that ships with debian:bookworm-slim.
    '-vf', 'tblend=all_mode=average,framestep=1',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '21',
    '-pix_fmt', 'yuv420p',
    // Copy audio without touching it — we already muxed it in.
    '-c:a', 'copy',
    outputPath,
  ]);
}

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    // ffmpeg writes progress to stderr by default; we capture for
    // error diagnostics but don't bother streaming it (worker logs
    // the start + end of each render, not progress).
    proc.stderr.on('data', (chunk) => { stderr += chunk.toString('utf-8'); });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}\n${stderr.slice(-2000)}`));
    });
  });
}
