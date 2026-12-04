import { Plane, Receipt, ShieldCheck } from 'lucide-react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { enter, float, progress } from '../anim';
import { SpaceBackground } from '../components/Backgrounds';
import { GlassCard } from '../components/Primitives';
import { ON_SCREEN } from '../script';
import { accent, alpha, brand } from '../theme';
import { DUR, PARALLAX, sec, STAGGER } from '../video.config';

const ICONS = [Receipt, Plane, ShieldCheck];
// Chips sit at different depths: nearer ones are bigger and drift faster (parallax).
const CHIP_LAYOUT = [
  { x: -560, y: 150, depth: PARALLAX.near, scale: 1.05 },
  { x: 0, y: 250, depth: PARALLAX.mid, scale: 0.95 },
  { x: 560, y: 150, depth: PARALLAX.far, scale: 0.9 },
];

/** Scene 1 - Hook: space background, "Your policies change." and three drifting topic chips. */
export function HookScene() {
  const frame = useCurrentFrame();
  const t = ON_SCREEN.hook;
  const zoom = 1 + progress(frame, 0, sec(10)) * 0.06; // slow camera push-in
  return (
    <AbsoluteFill>
      <SpaceBackground />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', transform: `scale(${zoom})` }}>
        <div style={{ textAlign: 'center', transform: 'translateY(-120px)' }}>
          <div
            style={{
              ...enter(frame, sec(0.4)),
              display: 'inline-block',
              padding: '10px 26px',
              borderRadius: 999,
              border: `1px solid ${alpha(brand[300], 0.4)}`,
              background: alpha(brand[500], 0.15),
              color: brand[200],
              fontSize: 30,
              fontWeight: 600,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
            }}
          >
            {t.eyebrow}
          </div>
          <h1
            style={{
              ...enter(frame, sec(1), 40),
              margin: '34px 0 0',
              fontSize: 128,
              lineHeight: 1,
              color: '#ffffff',
              fontWeight: 800,
              letterSpacing: '-0.04em',
              textShadow: `0 0 60px ${alpha(brand[400], 0.55)}`,
            }}
          >
            {t.headline}
          </h1>
        </div>
        {t.chips.map((label, i) => {
          const Icon = ICONS[i % ICONS.length];
          const layout = CHIP_LAYOUT[i];
          const drift = (frame - sec(3)) * layout.depth;
          return (
            <div
              key={label}
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                transform: `translate(calc(-50% + ${layout.x + drift}px), calc(-50% + ${layout.y + float(frame, i, 10)}px)) scale(${layout.scale})`,
              }}
            >
              <div style={enter(frame, sec(4.6) + i * STAGGER.loose, 40, DUR.slow)}>
                <GlassCard dark style={{ display: 'flex', alignItems: 'center', gap: 20, padding: '22px 34px' }}>
                  <div
                    style={{
                      width: 60,
                      height: 60,
                      borderRadius: 18,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: `linear-gradient(135deg, ${brand[500]}, ${accent[500]})`,
                      color: '#fff',
                    }}
                  >
                    <Icon size={32} />
                  </div>
                  <span style={{ color: '#ffffff', fontSize: 40, fontWeight: 700 }}>{label}</span>
                </GlassCard>
              </div>
            </div>
          );
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
