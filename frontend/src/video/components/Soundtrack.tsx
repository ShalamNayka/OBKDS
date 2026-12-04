import { Audio, interpolate, staticFile } from 'remotion';
import { CAPTIONS } from '../script';
import { AUDIO, sec } from '../video.config';

/**
 * Background music volume for a frame: full between voice-over lines, "ducked" (lowered)
 * while the VO speaks, with a smooth ramp. The VO windows are the caption timings.
 */
export function musicVolume(frame: number): number {
  const { volume, duckedVolume, duckRampFrames } = AUDIO.music;
  let distance = Infinity; // frames to the nearest VO line
  for (const c of CAPTIONS) {
    const start = sec(c.start);
    const end = sec(c.end);
    if (frame >= start && frame <= end) return duckedVolume;
    distance = Math.min(distance, frame < start ? start - frame : frame - end);
  }
  return interpolate(distance, [0, duckRampFrames], [duckedVolume, volume], { extrapolateRight: 'clamp' });
}

/** Optional audio slots: public/audio/vo.mp3 and public/audio/music.mp3 (enable in video.config.ts). */
export function Soundtrack() {
  return (
    <>
      {AUDIO.music.enabled && <Audio src={staticFile(AUDIO.music.src)} volume={musicVolume} loop />}
      {AUDIO.vo.enabled && <Audio src={staticFile(AUDIO.vo.src)} volume={AUDIO.vo.volume} />}
    </>
  );
}
