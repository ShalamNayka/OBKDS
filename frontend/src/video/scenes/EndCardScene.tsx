import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { enter, pop, progress } from '../anim';
import { GradientText, LogoBadge } from '../components/Primitives';
import { ON_SCREEN, SITE_URL } from '../script';
import { accent, alpha, brand, slate } from '../theme';
import { DUR, sec } from '../video.config';

/** Scene 8 - End card: logo | wordmark, URL and subline on a soft indigo-to-teal gradient. */
export function EndCardScene() {
  const frame = useCurrentFrame();
  const t = ON_SCREEN.endCard;
  const divider = progress(frame, sec(0.9), DUR.slow);
  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(120deg, ${brand[100]} 0%, #ffffff 50%, ${accent[100]} 100%)`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* soft glow behind the lockup */}
      <div
        style={{
          position: 'absolute',
          width: 1100,
          height: 500,
          borderRadius: '50%',
          background: `radial-gradient(ellipse, ${alpha(brand[300], 0.45)}, ${alpha(accent[300], 0.25)} 50%, transparent 72%)`,
          filter: 'blur(40px)',
          transform: `scale(${1 + Math.sin(frame * 0.05) * 0.03})`,
        }}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 56, transform: 'translateY(-60px)' }}>
        <div style={pop(frame, sec(0.3), DUR.slow)}>
          <LogoBadge size={200} />
        </div>
        <div style={{ width: 4, height: 170 * divider, borderRadius: 4, background: `linear-gradient(${brand[400]}, ${accent[400]})` }} />
        <div style={{ ...enter(frame, sec(1.1), 30), fontSize: 168, fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 1 }}>
          <GradientText>{t.wordmark}</GradientText>
        </div>
      </div>
      <div style={{ ...enter(frame, sec(1.9), 20), position: 'absolute', top: 690, fontSize: 44, fontWeight: 700, color: slate(800) }}>{SITE_URL}</div>
      <div style={{ ...enter(frame, sec(2.5), 20), position: 'absolute', top: 760, fontSize: 28, fontWeight: 500, color: slate(500) }}>{t.subline}</div>
    </AbsoluteFill>
  );
}
