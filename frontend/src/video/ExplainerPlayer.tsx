import { Player } from '@remotion/player';
import { ObkdsExplainer } from './ObkdsExplainer';
import { TOTAL_FRAMES, VIDEO } from './video.config';

/**
 * Plays the explainer live in the browser with @remotion/player (no MP4 needed).
 * Used in development, and as a fallback in production if the MP4 is missing.
 * Loaded lazily so the website does not download the video code until needed.
 */
export default function ExplainerPlayer({ showCaptions = false }: { showCaptions?: boolean }) {
  return (
    <Player
      component={ObkdsExplainer}
      inputProps={{ showCaptions }}
      durationInFrames={TOTAL_FRAMES}
      fps={VIDEO.fps}
      compositionWidth={VIDEO.width}
      compositionHeight={VIDEO.height}
      style={{ width: '100%', aspectRatio: `${VIDEO.width} / ${VIDEO.height}` }}
      controls
      showVolumeControls
      clickToPlay
      doubleClickToFullscreen
      allowFullscreen
      acknowledgeRemotionLicense
    />
  );
}
