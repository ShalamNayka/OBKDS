/**
 * Generates the explainer video's audio for free, offline:
 *
 *   public/audio/vo.mp3     voice-over: every caption line in src/video/script.ts is spoken with
 *                           the Windows built-in text-to-speech voice and placed exactly at its
 *                           caption start time, so voice and captions stay in sync.
 *   public/audio/music.mp3  soft ambient background pad synthesised with ffmpeg (royalty-free).
 *
 *   npm run video:audio                 (Windows only - uses System.Speech)
 *   $env:TTS_VOICE="Microsoft David Desktop"; npm run video:audio    # male voice
 *
 * Replace either file with a real recording / licensed track at any time - same names.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { CAPTIONS, PRONUNCIATION } from '../src/video/script.ts';

const VOICE = process.env.TTS_VOICE ?? 'Microsoft Zira Desktop';
const TOTAL_SECONDS = 110;
const OUT_DIR = join(process.cwd(), 'public', 'audio');
const TMP = join(tmpdir(), 'obkds-vo');

rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
mkdirSync(OUT_DIR, { recursive: true });

// Remotion ships its own ffmpeg - use it directly (no shell, so paths with spaces are safe).
const require = createRequire(import.meta.url);
const FFMPEG = join(dirname(require.resolve('@remotion/compositor-win32-x64-msvc/package.json')), 'ffmpeg.exe');

function run(cmd, args, env = {}) {
  const r = spawnSync(cmd, args, { env: { ...process.env, ...env }, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} failed:\n${r.stderr || r.stdout}`);
  return r.stdout;
}

/** Duration of a PCM WAV file in seconds (read from its header). */
function wavSeconds(file) {
  const buf = readFileSync(file);
  const byteRate = buf.readUInt32LE(28);
  let offset = 12;
  while (offset < buf.length - 8) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    if (id === 'data') return size / byteRate;
    offset += 8 + size;
  }
  throw new Error(`No data chunk in ${file}`);
}

const SPEAK = `
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SelectVoice($env:TTS_VOICE)
$s.Rate = [int]$env:TTS_RATE
$s.SetOutputToWaveFile($env:TTS_OUT)
$s.Speak($env:TTS_TEXT)
$s.Dispose()`;

function spoken(text) {
  let t = text.replace(/…/g, ', ');
  for (const [word, say] of Object.entries(PRONUNCIATION)) t = t.replaceAll(word, say);
  return t;
}

// 1) one clip per caption line, sped up slightly if it would overrun its caption window
const clips = CAPTIONS.map((cue, i) => {
  const file = join(TMP, `${String(i).padStart(2, '0')}.wav`);
  const window = cue.end - cue.start - 0.15;
  let rate = 0;
  let seconds = Infinity;
  while (rate <= 6) {
    run('powershell', ['-NoProfile', '-Command', SPEAK], { TTS_VOICE: VOICE, TTS_RATE: String(rate), TTS_OUT: file, TTS_TEXT: spoken(cue.text) });
    seconds = wavSeconds(file);
    if (seconds <= window) break;
    rate += 1;
  }
  console.log(`${String(i + 1).padStart(2)}. ${seconds.toFixed(1)}s / ${window.toFixed(1)}s  rate ${rate}  "${cue.text}"`);
  return { file, start: cue.start };
});

// 2) place every clip at its caption start time on one 110 s track
const inputs = clips.flatMap((c) => ['-i', c.file]);
const delays = clips.map((c, i) => `[${i}:a]adelay=${Math.round(c.start * 1000)}:all=1[a${i}]`).join(';');
const mix = `${delays};${clips.map((_, i) => `[a${i}]`).join('')}amix=inputs=${clips.length}:normalize=0,apad=whole_dur=${TOTAL_SECONDS},volume=1.6[out]`;
run(FFMPEG, ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', mix, '-map', '[out]', '-t', String(TOTAL_SECONDS), '-ac', '2', '-ar', '44100', '-c:a', 'libmp3lame', '-q:a', '3', join(OUT_DIR, 'vo.mp3')]);
console.log('-> public/audio/vo.mp3');

// 3) ambient music, synthesised sample by sample: soft chords that slowly crossfade
//    (A minor -> F major -> C major -> G major), with a gentle echo and fade in/out.
const RATE = 44100;
const CHORDS = [
  [110, 220, 261.63, 329.63], // Am
  [87.31, 174.61, 220, 261.63], // F
  [130.81, 196, 261.63, 329.63], // C
  [98, 196, 246.94, 293.66], // G
];
const CHORD_SECONDS = 8;
const n = RATE * TOTAL_SECONDS;
const left = new Float32Array(n);
const right = new Float32Array(n);
for (let i = 0; i < n; i++) {
  const t = i / RATE;
  const pos = t / CHORD_SECONDS;
  const idx = Math.floor(pos);
  const blend = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, (pos - idx) * 2.5)); // smooth chord change
  const voice = (freqs) => freqs.reduce((sum, f, k) => sum + Math.sin(2 * Math.PI * f * t + k) * (k === 0 ? 0.9 : 0.55), 0);
  const v = (1 - blend) * voice(CHORDS[(idx + CHORDS.length - 1) % CHORDS.length]) + blend * voice(CHORDS[idx % CHORDS.length]);
  const swell = 0.8 + 0.2 * Math.sin(2 * Math.PI * 0.12 * t);
  const fade = Math.min(1, t / 3, (TOTAL_SECONDS - t) / 4);
  const s = 0.11 * v * swell * fade;
  left[i] = s;
  right[i] = s;
}
for (const [delay, gain, ch] of [[0.24, 0.35, right], [0.37, 0.25, left], [0.61, 0.15, right]]) {
  const d = Math.round(delay * RATE); // simple echo for a sense of space
  for (let i = n - 1; i >= d; i--) ch[i] += gain * ch[i - d];
}
const wav = Buffer.alloc(44 + n * 4);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 4, 4); wav.write('WAVE', 8); wav.write('fmt ', 12);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22); wav.writeUInt32LE(RATE, 24);
wav.writeUInt32LE(RATE * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 4, 40);
for (let i = 0; i < n; i++) {
  wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), 44 + i * 4);
  wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), 46 + i * 4);
}
const musicWav = join(TMP, 'music.wav');
writeFileSync(musicWav, wav);
run(FFMPEG, ['-y', '-loglevel', 'error', '-i', musicWav, '-c:a', 'libmp3lame', '-q:a', '4', join(OUT_DIR, 'music.mp3')]);
console.log('-> public/audio/music.mp3');
