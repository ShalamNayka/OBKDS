import '../index.css'; // Tailwind + the slate CSS variables the video reads
import { Composition } from 'remotion';
import { ObkdsExplainer } from './ObkdsExplainer';
import { TOTAL_FRAMES, VIDEO } from './video.config';

/** Registers the video with Remotion (used by `npx remotion studio` / `npx remotion render`). */
export function RemotionRoot() {
  return (
    <Composition
      id={VIDEO.id}
      component={ObkdsExplainer}
      durationInFrames={TOTAL_FRAMES}
      fps={VIDEO.fps}
      width={VIDEO.width}
      height={VIDEO.height}
      defaultProps={{ showCaptions: false }}
    />
  );
}
