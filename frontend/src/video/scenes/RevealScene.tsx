import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { enter, progress, tween } from '../anim';
import { LightBackground, SpaceBackground } from '../components/Backgrounds';
import { GradientText, LogoBadge } from '../components/Primitives';
import { ON_SCREEN } from '../script';
import { accent, alpha, brand } from '../theme';
import { DUR, EASE, sec } from '../video.config';

const RINGS = 14;
const RAYS = 28;
const COLLAPSE_AT = sec(4.6); // the tunnel collapses into the logo here

/** Scene 3 - Reveal: light streaks form a tunnel that collapses into the glowing shield logo. */
export function RevealScene() {
  const frame = useCurrentFrame();
  const t = ON_SCREEN.reveal;
  const flash = tween(frame, COLLAPSE_AT - 4, COLLAPSE_AT + 4, 0, 1) * (1 - tween(frame, COLLAPSE_AT + 4, COLLAPSE_AT + sec(1), 0, 1));
  const logo = progress(frame, COLLAPSE_AT, DUR.slow, EASE.pop);
  const lightShift = tween(frame, sec(7.4), sec(10), 0, 1); // dark -> light, hand-off to the next scene

  return (
    <AbsoluteFill>
      <SpaceBackground streaks={false} />
      {/* tunnel: rounded rings rushing toward the centre */}
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: 1 - tween(frame, COLLAPSE_AT - 6, COLLAPSE_AT + 6, 0, 1) }}>
        {Array.from({ length: RINGS }, (_, i) => {
          const s = tween(frame, i * 3, COLLAPSE_AT - (RINGS - i), 3.4 - i * 0.18, 0.05, EASE.inOut);
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                width: 600,
                height: 600,
                borderRadius: 180,
                border: `3px solid ${alpha(i % 2 ? accent[400] : brand[400], 0.25 + i * 0.04)}`,
                boxShadow: `0 0 40px ${alpha(brand[500], 0.35)}`,
                transform: `scale(${s}) rotate(${frame * 0.6 + i * 6}deg)`,
              }}
            />
          );
        })}
        {Array.from({ length: RAYS }, (_, i) => {
          const len = tween(frame, 0, COLLAPSE_AT, 1100, 0, EASE.inOut);
          return (
            <div
              key={`r${i}`}
              style={{
                position: 'absolute',
                width: len,
                height: 2,
                left: '50%',
                top: '50%',
                transformOrigin: '0 50%',
                transform: `rotate(${(360 / RAYS) * i + frame * 0.4}deg) translateX(${len * 0.15}px)`,
                background: `linear-gradient(90deg, transparent, ${alpha(i % 2 ? accent[300] : brand[300], 0.8)})`,
              }}
            />
          );
        })}
      </AbsoluteFill>

      {/* light background fades in after the reveal */}
      <AbsoluteFill style={{ opacity: lightShift }}>
        <LightBackground />
      </AbsoluteFill>

      {/* flash of light at the collapse point */}
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 50%, ${alpha('#ffffff', 0.95)} 0%, ${alpha(brand[200], 0.5)} 25%, transparent 60%)`, opacity: flash }} />

      {/* logo + wordmark */}
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ opacity: logo, transform: `scale(${0.3 + 0.7 * logo}) translateY(-60px)` }}>
          <LogoBadge size={260} glow={1.2 - lightShift * 0.4} />
        </div>
        <div style={{ ...enter(frame, COLLAPSE_AT + sec(1.1), 30), marginTop: 10, textAlign: 'center' }}>
          <div style={{ fontSize: 110, fontWeight: 800, letterSpacing: '-0.04em' }}>
            <GradientText>{t.wordmark}</GradientText>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
