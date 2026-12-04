import type { ReactNode } from 'react';
import { Briefcase, FileText, Headphones, Scale, ShieldCheck, Users, Wallet, type LucideIcon } from 'lucide-react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { enter, float, pop, progress } from '../anim';
import { LightBackground } from '../components/Backgrounds';
import { GlassCard, GradientText, LogoBadge, text } from '../components/Primitives';
import { ON_SCREEN } from '../script';
import { accent, alpha, brand, slate } from '../theme';
import { DUR, EASE, sec, STAGGER } from '../video.config';

const DEPT_ICONS: LucideIcon[] = [Users, Wallet, ShieldCheck, Headphones, Scale];
const CENTER = { x: 960, y: 590 };
// Which document links to which department (index into the departments list).
const LINKS: [number, number][] = [[0, 3], [0, 1], [1, 0], [2, 3], [3, 1], [4, 2], [4, 4], [5, 0], [1, 4], [5, 2]];

const ellipse = (i: number, n: number, rx: number, ry: number, offset: number) => {
  const a = offset + (i / n) * Math.PI * 2;
  return { x: CENTER.x + Math.cos(a) * rx, y: CENTER.y + Math.sin(a) * ry };
};

/** Scene 4 - Solution: the logo pulses and a glowing network grows out to documents and departments. */
export function SolutionScene() {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = ON_SCREEN.solution;
  const docs = t.documents.map((_, i) => ellipse(i, t.documents.length, 390, 225, -Math.PI / 2 + 0.3));
  const depts = t.departments.map((_, i) => ellipse(i, t.departments.length, 760, 340, -Math.PI / 2));
  const pulse = 1 + Math.sin(frame * 0.12) * 0.035;

  const docAt = (i: number) => sec(1.6) + i * STAGGER.base;
  const deptAt = (i: number) => sec(4.5) + i * STAGGER.loose;

  return (
    <AbsoluteFill>
      <LightBackground />
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <linearGradient id="net" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={brand[500]} />
            <stop offset="1" stopColor={accent[500]} />
          </linearGradient>
        </defs>
        {docs.map((d, i) => (
          <Edge key={`c${i}`} from={CENTER} to={d} frame={frame} start={docAt(i) - 6} />
        ))}
        {LINKS.map(([di, pi], k) => (
          <Edge key={`l${k}`} from={docs[di]} to={depts[pi]} frame={frame} start={deptAt(pi) + 4} dashed />
        ))}
      </svg>

      {/* pulse waves from the logo */}
      {[0, 1].map((k) => {
        const cycle = ((frame + k * 45) % 90) / 90;
        return (
          <div
            key={k}
            style={{
              position: 'absolute',
              left: CENTER.x - 130,
              top: CENTER.y - 130,
              width: 260,
              height: 260,
              borderRadius: 80,
              border: `3px solid ${alpha(brand[400], 0.6)}`,
              opacity: (1 - cycle) * progress(frame, sec(0.8), DUR.slow),
              transform: `scale(${1 + cycle * 1.4})`,
            }}
          />
        );
      })}
      <div style={{ position: 'absolute', left: CENTER.x - 110, top: CENTER.y - 110, transform: `scale(${pulse})` }}>
        <div style={pop(frame, 0, DUR.slow)}>
          <LogoBadge size={220} />
        </div>
      </div>

      {t.documents.map((label, i) => (
        <Node key={label} pos={docs[i]} frame={frame} delay={docAt(i)} seed={i}>
          <FileText size={24} color={brand[600]} /> {label}
        </Node>
      ))}
      {t.departments.map((label, i) => {
        const Icon = DEPT_ICONS[i % DEPT_ICONS.length] ?? Briefcase;
        return (
          <Node key={label} pos={depts[i]} frame={frame} delay={deptAt(i)} seed={i + 10} strong>
            <span style={{ width: 40, height: 40, borderRadius: 12, display: 'grid', placeItems: 'center', background: `linear-gradient(135deg, ${brand[500]}, ${accent[500]})`, color: '#fff' }}>
              <Icon size={22} />
            </span>
            {label}
          </Node>
        );
      })}

      <div style={{ position: 'absolute', top: 70, width: '100%', textAlign: 'center', ...enter(frame, sec(7), 30) }}>
        <span style={{ ...text.lightHeadline, fontSize: 64 }}>
          One <GradientText>living, verified</GradientText> knowledge base
        </span>
      </div>
    </AbsoluteFill>
  );
}

function Edge({ from, to, frame, start, dashed = false }: { from: { x: number; y: number }; to: { x: number; y: number }; frame: number; start: number; dashed?: boolean }) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const drawn = progress(frame, start, DUR.slow, EASE.inOut);
  // a small light pulse travelling along the line once it is drawn
  const travel = ((frame - start) % 60) / 60;
  const px = from.x + (to.x - from.x) * travel;
  const py = from.y + (to.y - from.y) * travel;
  return (
    <g opacity={drawn}>
      <line
        x1={from.x}
        y1={from.y}
        x2={to.x}
        y2={to.y}
        stroke="url(#net)"
        strokeWidth={dashed ? 2 : 3}
        strokeOpacity={dashed ? 0.55 : 0.8}
        strokeDasharray={length}
        strokeDashoffset={length * (1 - drawn)}
        strokeLinecap="round"
      />
      {drawn >= 1 && <circle cx={px} cy={py} r={dashed ? 4 : 6} fill={accent[400]} opacity={0.9} />}
    </g>
  );
}

function Node({ pos, frame, delay, seed, strong = false, children }: { pos: { x: number; y: number }; frame: number; delay: number; seed: number; strong?: boolean; children: ReactNode }) {
  return (
    <div style={{ position: 'absolute', left: pos.x, top: pos.y + float(frame, seed, 6), transform: 'translate(-50%, -50%)' }}>
      <div style={pop(frame, delay)}>
        <GlassCard
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: strong ? '14px 22px' : '12px 20px',
            borderRadius: 18,
            fontSize: strong ? 28 : 24,
            fontWeight: strong ? 700 : 600,
            color: slate(800),
            whiteSpace: 'nowrap',
          }}
        >
          {children}
        </GlassCard>
      </div>
    </div>
  );
}
