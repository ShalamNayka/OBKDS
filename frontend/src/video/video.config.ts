/**
 * ALL animation timing for the explainer video lives here:
 * scene lengths, transition length, easing curves, entrance durations, stagger delays,
 * parallax speeds and the audio mix. Change numbers here - not inside the scenes.
 */
import { Easing } from 'remotion';

export const VIDEO = {
  id: 'ObkdsExplainer',
  width: 1920,
  height: 1080,
  fps: 30,
} as const;

/** Seconds -> frames. */
export const sec = (seconds: number): number => Math.round(seconds * VIDEO.fps);

/** Length of each scene in seconds (they play in this order). Total = 110 s. */
export const SCENE_SECONDS = {
  hook: 10,
  problem: 20,
  reveal: 10,
  solution: 15,
  howItWorks: 20,
  connections: 15,
  integrations: 10,
  endCard: 10,
} as const;

export type SceneKey = keyof typeof SCENE_SECONDS;
export const SCENE_ORDER: SceneKey[] = ['hook', 'problem', 'reveal', 'solution', 'howItWorks', 'connections', 'integrations', 'endCard'];

/** Cross-fade between scenes (no hard cuts). 0.6 s. */
export const TRANSITION_FRAMES = sec(0.6);

/**
 * Each scene is lengthened by one transition so that the overlap of the cross-fade does
 * not shift the scene start times: scene N still starts at the sum of the previous
 * SCENE_SECONDS, which keeps the captions in script.ts in sync.
 */
export const sceneFrames = (key: SceneKey): number =>
  sec(SCENE_SECONDS[key]) + (key === SCENE_ORDER[SCENE_ORDER.length - 1] ? 0 : TRANSITION_FRAMES);

export const sceneStart = (key: SceneKey): number =>
  SCENE_ORDER.slice(0, SCENE_ORDER.indexOf(key)).reduce((total, k) => total + sec(SCENE_SECONDS[k]), 0);

export const TOTAL_FRAMES = SCENE_ORDER.reduce((total, k) => total + sec(SCENE_SECONDS[k]), 0);

/** Easing curves. */
export const EASE = {
  /** Standard ease-in-out used for most movement. */
  inOut: Easing.bezier(0.42, 0, 0.58, 1),
  /** Gentle deceleration for entrances. */
  out: Easing.bezier(0.16, 1, 0.3, 1),
  /** Slight overshoot for checkmarks / icon pop-ins. */
  pop: Easing.bezier(0.34, 1.56, 0.64, 1),
} as const;

/** Entrance / fade durations (frames): 0.4 s, 0.6 s, 0.8 s. */
export const DUR = { fast: sec(0.4), base: sec(0.6), slow: sec(0.8) } as const;

/** Delay between items that enter one after another (frames). */
export const STAGGER = { tight: 3, base: 6, loose: 12 } as const;

/** Parallax: pixels per frame that each depth layer drifts. */
export const PARALLAX = { far: 0.08, mid: 0.22, near: 0.45 } as const;

/** Caption fade in/out (frames). */
export const CAPTION_FADE = sec(0.3);

/**
 * Audio slots (frontend/public/audio/). `npm run video:audio` generates both files for free
 * (Windows text-to-speech voice-over + synthesised music); replace them with real recordings any time.
 * The music is "ducked" (turned down) while the voice-over is speaking.
 */
export const AUDIO = {
  vo: { src: 'audio/vo.mp3', enabled: true, volume: 1 },
  music: { src: 'audio/music.mp3', enabled: true, volume: 0.55, duckedVolume: 0.15, duckRampFrames: sec(0.5) },
} as const;
