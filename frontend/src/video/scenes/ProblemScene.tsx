import { BookOpen, FileText, Globe, HelpCircle, Mail, Phone, Presentation, UserPlus, type LucideIcon } from 'lucide-react';
import { AbsoluteFill, random, useCurrentFrame } from 'remotion';
import { enter, float, progress, tween } from '../anim';
import { SpaceBackground } from '../components/Backgrounds';
import { GlassCard } from '../components/Primitives';
import { ON_SCREEN } from '../script';
import { accent, alpha, brand, rose, slate } from '../theme';
import { DUR, EASE, PARALLAX, sec, STAGGER } from '../video.config';

const SOURCE_ICONS: LucideIcon[] = [FileText, BookOpen, HelpCircle, Presentation, Globe, Phone, UserPlus, Mail];
const ROSE = rose[500]; // the app's "outdated" colour

// Where each fragment flies to (spread around the frame, avoiding the centre panel).
const TARGETS = [
  { x: -720, y: -330 }, { x: -260, y: -400 }, { x: 330, y: -390 }, { x: 740, y: -300 },
  { x: -760, y: 120 }, { x: -640, y: 330 }, { x: 700, y: 140 }, { x: 640, y: 340 },
];

/** Scene 2 - Problem: document fragments scatter from many sources; old and new values flicker. */
export function ProblemScene() {
  const frame = useCurrentFrame();
  const t = ON_SCREEN.problem;
  return (
    <AbsoluteFill>
      <SpaceBackground intensity={0.8} />
      {/* scattering fragments */}
      {t.sources.map((label, i) => {
        const Icon = SOURCE_ICONS[i % SOURCE_ICONS.length];
        const target = TARGETS[i % TARGETS.length];
        const p = progress(frame, sec(0.3) + i * STAGGER.tight, sec(1.4), EASE.out);
        const depth = [PARALLAX.far, PARALLAX.mid, PARALLAX.near][i % 3];
        const driftX = (frame - sec(1.5)) * depth * (target.x > 0 ? 1 : -1) * 0.6;
        const rot = (random(`rot${i}`) - 0.5) * 24 * p + Math.sin(frame * 0.03 + i) * 2;
        const x = target.x * p + driftX;
        const y = target.y * p + float(frame, i, 12);
        return (
          <div
            key={label}
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              opacity: Math.min(1, p * 2) * (0.55 + depth),
              transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) rotate(${rot}deg) scale(${0.6 + 0.4 * p})`,
              filter: depth === PARALLAX.far ? 'blur(1.5px)' : 'none',
            }}
          >
            <GlassCard dark style={{ width: 330, padding: '20px 24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: brand[200], fontSize: 24, fontWeight: 600 }}>
                <Icon size={26} /> {label}
              </div>
              <div style={{ marginTop: 14, height: 10, width: '90%', borderRadius: 6, background: alpha('#ffffff', 0.14) }} />
              <div style={{ marginTop: 10, height: 10, width: '65%', borderRadius: 6, background: alpha('#ffffff', 0.1) }} />
            </GlassCard>
          </div>
        );
      })}

      {/* old vs new values flickering against each other */}
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ ...enter(frame, sec(3.5), 40), display: 'flex', flexDirection: 'column', gap: 22, transform: 'translateY(-30px)' }}>
          {t.pairs.map((pair, i) => {
            // Which value "wins" swaps every ~0.7 s, with a smooth cross-fade - nobody knows which is right.
            const phase = (frame + i * 9) / sec(0.7);
            const showOld = 0.5 + 0.5 * Math.sin(phase * Math.PI);
            const glitch = Math.sin(frame * 1.7 + i) > 0.92 ? 6 : 0;
            return (
              <div key={pair.label} style={{ ...enter(frame, sec(4) + i * STAGGER.loose, 30), display: 'flex', alignItems: 'center', gap: 24 }}>
                <span style={{ width: 300, textAlign: 'right', color: slate(300), fontSize: 30, fontWeight: 600 }}>{pair.label}</span>
                <Pill text={pair.old} color={ROSE} strength={showOld} offset={glitch} />
                <span style={{ color: slate(400), fontSize: 34, fontWeight: 700 }}>vs</span>
                <Pill text={pair.current} color={accent[400]} strength={1 - showOld} offset={-glitch} />
              </div>
            );
          })}
        </div>
      </AbsoluteFill>

      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div
          style={{
            opacity: tween(frame, sec(13), sec(13) + DUR.slow, 0, 1) * (1 - tween(frame, sec(19), sec(20), 0, 1)),
            transform: `translateY(${250 + (1 - tween(frame, sec(13), sec(13) + DUR.slow, 0, 1)) * 30}px)`,
            color: '#ffffff',
            fontSize: 64,
            fontWeight: 800,
            letterSpacing: '-0.03em',
            textShadow: `0 0 40px ${alpha(ROSE, 0.6)}`,
          }}
        >
          {t.question}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

function Pill({ text, color, strength, offset }: { text: string; color: string; strength: number; offset: number }) {
  return (
    <span
      style={{
        minWidth: 260,
        textAlign: 'center',
        padding: '14px 26px',
        borderRadius: 18,
        fontSize: 40,
        fontWeight: 800,
        color: '#ffffff',
        background: alpha(color, 0.18 + 0.5 * strength),
        border: `2px solid ${alpha(color, 0.4 + 0.6 * strength)}`,
        boxShadow: `0 0 ${50 * strength}px ${alpha(color, 0.6 * strength)}`,
        opacity: 0.45 + 0.55 * strength,
        transform: `translateX(${offset}px) scale(${0.94 + 0.08 * strength})`,
      }}
    >
      {text}
    </span>
  );
}
