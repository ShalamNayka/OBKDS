import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { fadeWindow } from '../anim';
import { CAPTIONS } from '../script';
import { CAPTION_FADE, sec } from '../video.config';
import { slate } from '../theme';

/** Bottom-centred captions synced to the voice-over (timings in script.ts). */
export function Captions() {
  const frame = useCurrentFrame();
  const cue = CAPTIONS.find((c) => frame >= sec(c.start) && frame < sec(c.end));
  if (!cue) return null;
  const opacity = fadeWindow(frame, sec(cue.start), sec(cue.end), CAPTION_FADE);
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 64, pointerEvents: 'none' }}>
      <div
        style={{
          opacity,
          transform: `translateY(${(1 - opacity) * 8}px)`,
          maxWidth: 1400,
          padding: '14px 30px',
          borderRadius: 18,
          background: slate(950, 0.78),
          backdropFilter: 'blur(10px)',
          color: '#ffffff',
          fontSize: 38,
          fontWeight: 600,
          lineHeight: 1.3,
          textAlign: 'center',
          letterSpacing: '-0.01em',
        }}
      >
        {cue.text}
      </div>
    </AbsoluteFill>
  );
}
