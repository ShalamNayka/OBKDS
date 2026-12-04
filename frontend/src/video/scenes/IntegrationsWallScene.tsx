import { Bell, Bot, FileCode, FileText, FileType, Gauge, Globe, History, KeyRound, LayoutDashboard, ListChecks, ShieldCheck, type LucideIcon } from 'lucide-react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { enter, float, pop } from '../anim';
import { LightBackground } from '../components/Backgrounds';
import { GlassCard, GradientText, IconTile, text } from '../components/Primitives';
import { ON_SCREEN } from '../script';
import { slate } from '../theme';
import { DUR, sec, STAGGER } from '../video.config';

const ICONS: LucideIcon[] = [FileText, FileType, FileCode, Globe, KeyRound, LayoutDashboard, Gauge, ListChecks, History, Bell, Bot, ShieldCheck];
const COLUMNS = 6;

/** Scene 7 - Integrations wall: a grid of file-type and feature icons popping in (staggered scale + fade). */
export function IntegrationsWallScene() {
  const frame = useCurrentFrame();
  const t = ON_SCREEN.integrations;
  return (
    <AbsoluteFill>
      <LightBackground />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', gap: 60, paddingBottom: 90 }}>
        <div style={{ ...enter(frame, sec(0.3), 30), textAlign: 'center', fontSize: 70, ...text.lightHeadline }}>
          {t.headline} <GradientText>{t.highlight}</GradientText>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${COLUMNS}, 200px)`, gap: 28 }}>
          {t.tiles.map((label, i) => {
            const row = Math.floor(i / COLUMNS);
            const col = i % COLUMNS;
            const delay = sec(1.2) + (row + col) * STAGGER.base; // diagonal wave
            return (
              <div key={label} style={{ transform: `translateY(${float(frame, i, 5)}px)` }}>
                <div style={pop(frame, delay, DUR.base)}>
                  <GlassCard style={{ height: 180, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
                    <IconTile icon={ICONS[i % ICONS.length]} size={68} variant={(row + col) % 2 ? 'soft' : 'gradient'} />
                    <span style={{ fontSize: 22, fontWeight: 700, color: slate(700) }}>{label}</span>
                  </GlassCard>
                </div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
