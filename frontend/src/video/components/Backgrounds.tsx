import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from 'remotion';
import { PARALLAX } from '../video.config';
import { accent, alpha, brand, slate } from '../theme';

const PARTICLES = Array.from({ length: 80 }, (_, i) => ({
  x: random(`px${i}`),
  y: random(`py${i}`),
  size: 1 + random(`ps${i}`) * 3,
  depth: [PARALLAX.far, PARALLAX.mid, PARALLAX.near][Math.floor(random(`pd${i}`) * 3)],
  twinkle: random(`pt${i}`) * Math.PI * 2,
  teal: random(`pc${i}`) > 0.7,
}));

const STREAKS = Array.from({ length: 7 }, (_, i) => ({
  x: random(`sx${i}`),
  y: random(`sy${i}`),
  speed: 4 + random(`sv${i}`) * 6,
  length: 220 + random(`sl${i}`) * 260,
}));

/** Dark, cinematic "space": slate-950 -> indigo, drifting particles and light streaks (scenes 1-3). */
export function SpaceBackground({ streaks = true, intensity = 1 }: { streaks?: boolean; intensity?: number }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(ellipse 90% 70% at 50% 110%, ${brand[800]} 0%, ${brand[950]} 40%, ${slate(950)} 78%)`,
        overflow: 'hidden',
      }}
    >
      {PARTICLES.map((p, i) => {
        const y = (((p.y * height - frame * p.depth * 2) % height) + height) % height;
        const x = p.x * width + Math.sin(frame * 0.01 + p.twinkle) * 20 * p.depth * 4;
        const opacity = (0.35 + 0.45 * (0.5 + 0.5 * Math.sin(frame * 0.05 + p.twinkle))) * intensity;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: p.size,
              height: p.size,
              borderRadius: '50%',
              background: p.teal ? accent[300] : brand[200],
              boxShadow: `0 0 ${p.size * 4}px ${alpha(p.teal ? accent[400] : brand[400], 0.8)}`,
              opacity,
            }}
          />
        );
      })}
      {streaks &&
        STREAKS.map((s, i) => {
          const travel = width + s.length * 2;
          const x = ((s.x * travel + frame * s.speed) % travel) - s.length;
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: x,
                top: s.y * height,
                width: s.length,
                height: 2,
                transform: 'rotate(-18deg)',
                background: `linear-gradient(90deg, transparent, ${alpha(brand[300], 0.7)}, ${alpha(accent[300], 0.9)}, transparent)`,
                filter: 'blur(0.5px)',
                opacity: 0.55 * intensity,
              }}
            />
          );
        })}
    </AbsoluteFill>
  );
}

/** Light and hopeful: soft brand gradient with slowly drifting colour blobs (scenes 4-8). */
export function LightBackground() {
  const frame = useCurrentFrame();
  const blobs = [
    { color: brand[200], x: 0.15, y: 0.2, size: 900, speed: PARALLAX.far },
    { color: accent[200], x: 0.85, y: 0.3, size: 800, speed: PARALLAX.mid },
    { color: brand[100], x: 0.55, y: 0.95, size: 1000, speed: PARALLAX.far },
  ];
  return (
    <AbsoluteFill style={{ background: `linear-gradient(135deg, ${brand[50]} 0%, #ffffff 45%, ${accent[50]} 100%)`, overflow: 'hidden' }}>
      {blobs.map((b, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: `calc(${b.x * 100}% - ${b.size / 2}px)`,
            top: `calc(${b.y * 100}% - ${b.size / 2}px)`,
            width: b.size,
            height: b.size,
            borderRadius: '50%',
            background: b.color,
            filter: 'blur(120px)',
            opacity: 0.7,
            transform: `translate(${Math.sin(frame * 0.01 * (i + 1)) * 80 * b.speed * 5}px, ${Math.cos(frame * 0.008 * (i + 1)) * 60 * b.speed * 5}px)`,
          }}
        />
      ))}
      {/* faint grid like the landing-page hero */}
      <AbsoluteFill
        style={{
          backgroundImage: `linear-gradient(to right, ${alpha(brand[500], 0.06)} 1px, transparent 1px), linear-gradient(to bottom, ${alpha(brand[500], 0.06)} 1px, transparent 1px)`,
          backgroundSize: '64px 64px',
          transform: `translateY(${-(frame * PARALLAX.far) % 64}px)`,
        }}
      />
    </AbsoluteFill>
  );
}
