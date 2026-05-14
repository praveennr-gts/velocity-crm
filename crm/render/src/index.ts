/**
 * Remotion entry point — registers the SocialPost composition so the
 * Studio + CLI can find it. `remotion studio src/index.ts` and
 * `remotion render src/index.ts SocialPost ...` both resolve through
 * here.
 */
import { registerRoot } from 'remotion';
import { Root } from './Root';

registerRoot(Root);
