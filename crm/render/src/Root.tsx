/**
 * Root composition registry. Tells Remotion about every composition
 * the renderer can produce. v1 has exactly one (SocialPost) but this
 * is the place to add per-aspect-ratio variants or specialty
 * compositions (Stories, Reels with caption, etc.) when they land.
 *
 * `defaultProps` is what the Studio shows on first load (also the
 * fallback when programmatic renders forget a field). We pick a
 * sensible 9:16 default with placeholder photos so opening the Studio
 * cold gives the dev something to look at.
 */
import React from 'react';
import { Composition } from 'remotion';
import { SocialPostComposition } from './SocialPostComposition';
import type { SocialPostProps } from './types';
import {
  DIMENSIONS,
  FPS,
  totalDurationSec,
} from './timing';

// Demo props for the Studio + CLI demo renders. Photos are public
// Pexels URLs that work for both local dev and CI without a creds.
const DEFAULT_PROPS: SocialPostProps = {
  photos: [
    'https://images.pexels.com/photos/106399/pexels-photo-106399.jpeg?auto=compress&cs=tinysrgb&w=1080',
    'https://images.pexels.com/photos/186077/pexels-photo-186077.jpeg?auto=compress&cs=tinysrgb&w=1080',
    'https://images.pexels.com/photos/271624/pexels-photo-271624.jpeg?auto=compress&cs=tinysrgb&w=1080',
    'https://images.pexels.com/photos/271743/pexels-photo-271743.jpeg?auto=compress&cs=tinysrgb&w=1080',
  ],
  tone: 'cinematic',
  aspectRatio: '9:16',
  overlays: {
    status: 'JUST LISTED',
    statusColor: '#5a52e0',
    headline: '777 Madison Ave, 42F',
    subhead: 'New York, NY',
    beds: 4,
    baths: 4,
    sqft: 3200,
    price: '$12,500,000',
  },
};

export const Root: React.FC = () => {
  // Duration depends on photo count + tone — compute it from the
  // default props for the Studio, but the programmatic renderer will
  // override this per job (see render-job.ts).
  const dim = DIMENSIONS[DEFAULT_PROPS.aspectRatio];
  const durationFrames = Math.ceil(totalDurationSec(DEFAULT_PROPS.photos.length, DEFAULT_PROPS.tone) * FPS);

  return (
    <>
      <Composition
        id="SocialPost"
        component={SocialPostComposition}
        durationInFrames={durationFrames}
        fps={FPS}
        width={dim.width}
        height={dim.height}
        defaultProps={DEFAULT_PROPS}
      />
    </>
  );
};
