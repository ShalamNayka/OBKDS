import { Bell, Brain, FileText, FileType, Globe, History, Search, TextCursorInput, Webhook, type LucideIcon } from 'lucide-react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { enter, float, pop, progress } from '../anim';
import { LightBackground } from '../components/Backgrounds';
import { GlassCard, IconTile, LogoBadge } from '../components/Primitives';
import { ON_SCREEN } from '../script';
import { accent, alpha, brand, heroGradient, slate } from '../theme';
import { DUR, EASE, sec, STAGGER } from '../video.config';

const INPUT_ICONS: LucideIcon[] = [FileText, FileType, TextCursorInput, Globe, Webhook];
const OUTPUT_ICONS: LucideIcon[] = [Search, History, Bell];
const CORE = { x: 960, y: 210 };
const LOGO = { x: 960, y: 395 };
const ROW_Y = 700;

/** Scene 6 - Connections: an AI core above the logo, light rays fanning down to inputs and outputs. */
export function ConnectionsScene() {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = ON_SCREEN.connections;
  const items = [
    ...t.inputs.map((label, i) => ({ label, icon: INPUT_ICONS[i % INPUT_ICONS.length], output: false })),
    ...t.outputs.map((label, i) => ({ label, icon: OUTPUT_ICONS[i % OUTPUT_ICONS.length], output: true })),
  ];
  const spacing = 222;
  const firstX = 960 - ((items.length - 1) * spacing) / 2 - 20;
  const xOf = (i: number) => firstX + i * spacing + (items[i].output ? 40 : 0); // small gap between groups
  const itemAt = (i: number) => sec(2.6) + i * STAGGER.base;

  return (
    <AbsoluteFill>
      <LightBackground />
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <linearGradient id="ray" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={brand[400]} stopOpacity="0.85" />
            <stop offset="1" stopColor={accent[400]} stopOpacity="0.1" />
          </linearGradient>
        </defs>
        {items.map((_, i) => {
          const p = progress(frame, itemAt(i) - 8, DUR.slow, EASE.out);
          const x2 = LOGO.x + (xOf(i) - LOGO.x) * p;
          const y2 = LOGO.y + (ROW_Y - 60 - LOGO.y) * p;
          // a light ray = a thin triangle widening towards the item
          return <polygon key={i} points={`${LOGO.x - 4},${LOGO.y} ${LOGO.x + 4},${LOGO.y} ${x2 + 26},${y2} ${x2 - 26},${y2}`} fill="url(#ray)" opacity={0.55 * p} />;
        })}
        {/* beam from the AI core down into the logo */}
        <rect x={CORE.x - 3} y={CORE.y} width={6} height={(LOGO.y - CORE.y) * progress(frame, sec(1), DUR.slow)} fill="url(#ray)" />
      </svg>

      {/* AI core with rotating rings */}
      <div style={{ position: 'absolute', left: CORE.x, top: CORE.y, transform: 'translate(-50%, -50%)' }}>
        <div style={{ ...pop(frame, sec(0.2), DUR.slow), position: 'relative', width: 170, height: 170 }}>
          {[0, 1].map((k) => (
            <div
              key={k}
              style={{
                position: 'absolute',
                inset: -22 - k * 20,
                borderRadius: '50%',
                border: `2px dashed ${alpha(k ? accent[400] : brand[400], 0.6)}`,
                transform: `rotate(${frame * (k ? -0.8 : 1.1)}deg)`,
              }}
            />
          ))}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              backgroundImage: heroGradient(135),
              color: '#fff',
              boxShadow: `0 0 ${60 + Math.sin(frame * 0.1) * 20}px ${alpha(brand[500], 0.6)}`,
            }}
          >
            <Brain size={86} strokeWidth={1.6} />
          </div>
        </div>
      </div>
      <div style={{ position: 'absolute', left: LOGO.x, top: LOGO.y, transform: 'translate(-50%, -50%)' }}>
        <div style={pop(frame, sec(1.2), DUR.slow)}>
          <LogoBadge size={110} glow={0.8} />
        </div>
      </div>

      {/* group labels */}
      <GroupLabel text={t.inputsLabel} x={(xOf(0) + xOf(t.inputs.length - 1)) / 2} frame={frame} delay={sec(2.2)} />
      <GroupLabel text={t.outputsLabel} x={(xOf(t.inputs.length) + xOf(items.length - 1)) / 2} frame={frame} delay={sec(3.4)} />

      {items.map((item, i) => (
        <div key={item.label} style={{ position: 'absolute', left: xOf(i), top: ROW_Y + float(frame, i, 5), transform: 'translate(-50%, -50%)' }}>
          <div style={pop(frame, itemAt(i))}>
            <GlassCard style={{ width: 196, height: 176, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 14, textAlign: 'center' }}>
              <IconTile icon={item.icon} size={60} variant={item.output ? 'soft' : 'gradient'} />
              <span style={{ fontSize: 21, fontWeight: 700, color: slate(800), lineHeight: 1.2 }}>{item.label}</span>
            </GlassCard>
          </div>
        </div>
      ))}
    </AbsoluteFill>
  );
}

function GroupLabel({ text, x, frame, delay }: { text: string; x: number; frame: number; delay: number }) {
  return (
    <div style={{ position: 'absolute', left: x, top: ROW_Y - 150, transform: 'translateX(-50%)' }}>
      <div style={{ ...enter(frame, delay, 16), fontSize: 22, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: brand[600], whiteSpace: 'nowrap' }}>
        {text}
      </div>
    </div>
  );
}
