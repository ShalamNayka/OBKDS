import { Fragment, type ComponentType } from 'react';
import { AbsoluteFill } from 'remotion';
import { linearTiming, TransitionSeries } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { Captions } from './components/Captions';
import { Soundtrack } from './components/Soundtrack';
import { ConnectionsScene } from './scenes/ConnectionsScene';
import { EndCardScene } from './scenes/EndCardScene';
import { HookScene } from './scenes/HookScene';
import { HowItWorksScene } from './scenes/HowItWorksScene';
import { IntegrationsWallScene } from './scenes/IntegrationsWallScene';
import { ProblemScene } from './scenes/ProblemScene';
import { RevealScene } from './scenes/RevealScene';
import { SolutionScene } from './scenes/SolutionScene';
import { fontFamily } from './theme';
import { EASE, SCENE_ORDER, sceneFrames, TRANSITION_FRAMES, type SceneKey } from './video.config';

const SCENES: Record<SceneKey, ComponentType> = {
  hook: HookScene,
  problem: ProblemScene,
  reveal: RevealScene,
  solution: SolutionScene,
  howItWorks: HowItWorksScene,
  connections: ConnectionsScene,
  integrations: IntegrationsWallScene,
  endCard: EndCardScene,
};

/**
 * The full "How OBKDS works" explainer (~110 s, 1920x1080, 30 fps).
 * Scenes cross-fade into each other (never a hard cut); captions and audio run on top
 * on the absolute timeline so they stay in sync with script.ts.
 * Captions are optional (`showCaptions`), so the rendered MP4 is clean and the website can
 * offer a CC toggle (WebVTT track for the MP4, `showCaptions` for the live player).
 */
export interface ExplainerProps {
  /** Draw captions into the picture. Off by default: the website shows them with its own CC button. */
  showCaptions?: boolean;
}

export function ObkdsExplainer({ showCaptions = false }: ExplainerProps) {
  return (
    <AbsoluteFill style={{ fontFamily, backgroundColor: '#ffffff' }}>
      <TransitionSeries>
        {SCENE_ORDER.map((key, i) => {
          const Scene = SCENES[key];
          return (
            <Fragment key={key}>
              {i > 0 && <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: TRANSITION_FRAMES, easing: EASE.inOut })} />}
              <TransitionSeries.Sequence durationInFrames={sceneFrames(key)} name={key}>
                <Scene />
              </TransitionSeries.Sequence>
            </Fragment>
          );
        })}
      </TransitionSeries>
      {showCaptions && <Captions />}
      <Soundtrack />
    </AbsoluteFill>
  );
}
