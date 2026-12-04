import type { ReactNode } from 'react';
import { ArrowRight, Bot, Check, ClipboardCheck, Cpu, Gauge, GitCompareArrows, Network, TriangleAlert, type LucideIcon } from 'lucide-react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { enter, fadeWindow, float, pop, progress } from '../anim';
import { LightBackground } from '../components/Backgrounds';
import { GlassCard, IconTile } from '../components/Primitives';
import { ON_SCREEN } from '../script';
import { accent, alpha, brand, heroGradient, orange, rose, slate } from '../theme';
import { DUR, EASE, sec, STAGGER } from '../video.config';

const ICONS: LucideIcon[] = [TriangleAlert, GitCompareArrows, Network, Gauge, ClipboardCheck, Bot];
const HUB = { x: 960, y: 520 };

/** Scene 5 - How it works: an "AI Detection Engine" hub with six orbiting feature cards. */
export function HowItWorksScene() {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = ON_SCREEN.howItWorks;
  const orbit = frame * 0.0012; // very slow orbit -> depth and motion without distraction
  const cards = t.features.map((_, i) => {
    const a = -Math.PI / 2 + orbit + (i / t.features.length) * Math.PI * 2;
    return { x: HUB.x + Math.cos(a) * 640, y: HUB.y + Math.sin(a) * 330 };
  });
  const cardAt = (i: number) => sec(1.4) + i * STAGGER.loose;
  const checkAt = (i: number) => sec(6) + i * sec(0.7);
  const findingOpacity = fadeWindow(frame, sec(12.5), sec(19.4), DUR.slow);

  return (
    <AbsoluteFill>
      <LightBackground />
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <linearGradient id="spoke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={brand[500]} />
            <stop offset="1" stopColor={accent[500]} />
          </linearGradient>
        </defs>
        {cards.map((c, i) => {
          const drawn = progress(frame, cardAt(i) + 4, DUR.slow);
          const length = Math.hypot(c.x - HUB.x, c.y - HUB.y);
          return (
            <line
              key={i}
              x1={HUB.x}
              y1={HUB.y}
              x2={c.x}
              y2={c.y}
              stroke="url(#spoke)"
              strokeWidth={3}
              strokeOpacity={0.6}
              strokeDasharray="10 12"
              strokeDashoffset={length * (1 - drawn) - frame * 1.5}
              opacity={drawn}
            />
          );
        })}
      </svg>

      {/* hub */}
      <div style={{ position: 'absolute', left: HUB.x, top: HUB.y, transform: 'translate(-50%, -50%)' }}>
        <div style={pop(frame, sec(0.2), DUR.slow)}>
          <GlassCard style={{ padding: '30px 40px', textAlign: 'center', boxShadow: `0 0 80px ${alpha(brand[400], 0.35)}, 0 20px 50px -20px ${alpha(brand[900], 0.4)}` }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <div style={{ transform: `rotate(${Math.sin(frame * 0.05) * 6}deg)` }}>
                <IconTile icon={Cpu} size={84} />
              </div>
            </div>
            <div style={{ marginTop: 18, fontSize: 40, fontWeight: 800, color: slate(900), letterSpacing: '-0.02em' }}>{t.hubTitle}</div>
            <div style={{ marginTop: 8, fontSize: 22, fontWeight: 600, color: brand[600] }}>{t.hubSubtitle}</div>
          </GlassCard>
        </div>
      </div>

      {/* orbiting feature cards */}
      {t.features.map((label, i) => (
        <div key={label} style={{ position: 'absolute', left: cards[i].x, top: cards[i].y + float(frame, i, 6), transform: 'translate(-50%, -50%)' }}>
          <div style={enter(frame, cardAt(i), 40)}>
            <GlassCard style={{ width: 360, display: 'flex', alignItems: 'center', gap: 16, padding: '18px 20px', position: 'relative' }}>
              <IconTile icon={ICONS[i % ICONS.length]} size={56} variant="soft" />
              <span style={{ fontSize: 25, fontWeight: 700, color: slate(800), lineHeight: 1.2 }}>{label}</span>
              <span
                style={{
                  position: 'absolute',
                  top: -14,
                  right: -14,
                  width: 40,
                  height: 40,
                  borderRadius: '50%',
                  display: 'grid',
                  placeItems: 'center',
                  background: accent[500],
                  color: '#fff',
                  boxShadow: `0 6px 16px -4px ${alpha(accent[600], 0.7)}`,
                  ...pop(frame, checkAt(i), DUR.fast),
                }}
              >
                <Check size={24} strokeWidth={3} />
              </span>
            </GlassCard>
          </div>
        </div>
      ))}

      {/* mini finding card */}
      <div style={{ position: 'absolute', top: 60, width: '100%', display: 'flex', justifyContent: 'center', opacity: findingOpacity, transform: `translateY(${(1 - findingOpacity) * -20}px)` }}>
        <GlassCard style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '16px 26px', fontSize: 26, fontWeight: 600, color: slate(700) }}>
          <Badge color={rose[500]}>OUTDATED</Badge>
          <span style={{ textDecoration: 'line-through', color: slate(500) }}>{t.finding.old}</span>
          <ArrowRight size={28} color={brand[500]} />
          <Badge color={accent[600]}>CURRENT</Badge>
          <span style={{ fontWeight: 800, color: slate(900) }}>{t.finding.current}</span>
          <span style={{ color: slate(300) }}>·</span>
          <Badge color={orange[600]} soft>
            {t.finding.severity}
          </Badge>
          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 120, height: 10, borderRadius: 6, background: slate(200), overflow: 'hidden' }}>
              <span style={{ display: 'block', height: '100%', width: `${98 * progress(frame, sec(13), sec(1.2), EASE.out)}%`, backgroundImage: heroGradient() }} />
            </span>
            {t.finding.confidence}
          </span>
        </GlassCard>
      </div>
    </AbsoluteFill>
  );
}

function Badge({ children, color, soft = false }: { children: ReactNode; color: string; soft?: boolean }) {
  return (
    <span
      style={{
        padding: '6px 14px',
        borderRadius: 10,
        fontSize: 20,
        fontWeight: 800,
        letterSpacing: '0.04em',
        color: soft ? color : '#fff',
        background: soft ? alpha(color, 0.12) : color,
      }}
    >
      {children}
    </span>
  );
}
