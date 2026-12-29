let sharedAudioCtx: AudioContext | null = null;
let sharedNoiseBuffer: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 1.2);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  sharedNoiseBuffer = buffer;
  return buffer;
}

/**
 * Polyphonic digital synth tone: warm dual-detuned oscillator routed through
 * a resonant low-pass filter with musical ADSR envelope.
 */
function playPolyNote(
  freq: number,
  durationMs: number,
  options?: {
    type?: OscillatorType;
    detuneCents?: number;
    gain?: number;
    delayMs?: number;
    cutoff?: number;
    attackMs?: number;
    pitchEndFreq?: number;
    layerOctave?: boolean;
  }
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const {
    type = 'triangle',
    detuneCents = 5,
    gain = 0.055,
    delayMs = 0,
    cutoff = 2800,
    attackMs = 8,
    pitchEndFreq,
    layerOctave = true,
  } = options || {};

  const start = ctx.currentTime + delayMs / 1000;
  const dur = Math.max(0.03, durationMs / 1000);
  const attack = Math.min(dur * 0.4, attackMs / 1000);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(12000, cutoff), start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(260, cutoff * 0.35), start + dur);
  filter.Q.setValueAtTime(1.1, start);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(gain, start + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, start + dur);

  filter.connect(env);
  env.connect(ctx.destination);

  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  oscA.type = type;
  oscB.type = 'sine';
  oscA.frequency.setValueAtTime(freq, start);
  oscB.frequency.setValueAtTime(layerOctave ? freq * 2 : freq, start);
  oscB.detune.setValueAtTime(detuneCents, start);

  if (pitchEndFreq && pitchEndFreq > 20) {
    oscA.frequency.exponentialRampToValueAtTime(pitchEndFreq, start + dur);
    oscB.frequency.exponentialRampToValueAtTime(
      layerOctave ? pitchEndFreq * 2 : pitchEndFreq,
      start + dur
    );
  }

  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(layerOctave ? 0.28 : 0.45, start);

  oscA.connect(filter);
  oscB.connect(subGain);
  subGain.connect(filter);

  oscA.start(start);
  oscB.start(start);
  oscA.stop(start + dur + 0.03);
  oscB.stop(start + dur + 0.03);
}

function playFilteredNoise(
  durationMs: number,
  options?: { gain?: number; startFreq?: number; endFreq?: number; delayMs?: number }
) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const { gain = 0.09, startFreq = 1400, endFreq = 120, delayMs = 0 } = options || {};
  const start = ctx.currentTime + delayMs / 1000;
  const dur = Math.max(0.04, durationMs / 1000);

  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(startFreq, start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(60, endFreq), start + dur);

  const env = ctx.createGain();
  env.gain.setValueAtTime(gain, start);
  env.gain.exponentialRampToValueAtTime(0.0001, start + dur);

  src.connect(filter);
  filter.connect(env);
  env.connect(ctx.destination);

  src.start(start);
  src.stop(start + dur + 0.02);
}

export const arcadeSfx = {
  paddleHit(muted: boolean) {
    if (muted) return;
    playPolyNote(520, 75, { type: 'triangle', gain: 0.06, cutoff: 3200, pitchEndFreq: 680 });
  },
  wallBounce(muted: boolean) {
    if (muted) return;
    playPolyNote(310, 65, { type: 'sine', gain: 0.05, cutoff: 1800, pitchEndFreq: 210 });
  },
  scorePoint(muted: boolean) {
    if (muted) return;
    playPolyNote(523.25, 130, { type: 'triangle', gain: 0.055, delayMs: 0, cutoff: 3600 });
    playPolyNote(659.25, 150, { type: 'triangle', gain: 0.055, delayMs: 75, cutoff: 4200 });
    playPolyNote(1046.5, 220, { type: 'sine', gain: 0.05, delayMs: 150, cutoff: 4800 });
  },
  moveClick(muted: boolean) {
    if (muted) return;
    playPolyNote(460, 50, { type: 'sine', gain: 0.038, cutoff: 2600, layerOctave: false });
  },
  reelTick(muted: boolean) {
    if (muted) return;
    playPolyNote(760 + Math.random() * 140, 36, {
      type: 'triangle',
      gain: 0.03,
      cutoff: 3800,
      layerOctave: false,
      pitchEndFreq: 420,
    });
  },
  reelStop(muted: boolean) {
    if (muted) return;
    playPolyNote(220, 90, { type: 'triangle', gain: 0.06, cutoff: 1600, pitchEndFreq: 120 });
    playFilteredNoise(45, { gain: 0.03, startFreq: 2200, endFreq: 400 });
  },
  cueStrike(muted: boolean, powerRatio = 0.6) {
    if (muted) return;
    const p = Math.max(0.25, Math.min(1, powerRatio));
    playFilteredNoise(55, { gain: 0.06 * p, startFreq: 2800, endFreq: 350 });
    playPolyNote(190 + p * 90, 80, { type: 'sine', gain: 0.055 * p, cutoff: 1200, pitchEndFreq: 95 });
  },
  captureOrHit(muted: boolean) {
    if (muted) return;
    playPolyNote(210, 120, { type: 'sawtooth', gain: 0.045, cutoff: 1100, pitchEndFreq: 90 });
    playFilteredNoise(90, { gain: 0.045, startFreq: 1600, endFreq: 260 });
  },
  explosion(muted: boolean) {
    if (muted) return;
    playFilteredNoise(620, { gain: 0.14, startFreq: 1500, endFreq: 90 });
    playPolyNote(110, 420, { type: 'sawtooth', gain: 0.08, cutoff: 420, pitchEndFreq: 38, layerOctave: false });
    playPolyNote(65, 520, { type: 'sine', gain: 0.09, cutoff: 260, pitchEndFreq: 28, layerOctave: false });
  },
  checkAlert(muted: boolean) {
    if (muted) return;
    playPolyNote(440, 140, { type: 'triangle', gain: 0.06, delayMs: 0, cutoff: 3000 });
    playPolyNote(554.37, 140, { type: 'triangle', gain: 0.06, delayMs: 90, cutoff: 3400 });
    playPolyNote(659.25, 220, { type: 'sawtooth', gain: 0.04, delayMs: 180, cutoff: 2600 });
  },
  fatalitySting(muted: boolean) {
    if (muted) return;
    playFilteredNoise(480, { gain: 0.11, startFreq: 900, endFreq: 80 });
    playPolyNote(110, 720, { type: 'sawtooth', gain: 0.065, cutoff: 800, pitchEndFreq: 55 });
    playPolyNote(146.83, 620, { type: 'triangle', gain: 0.055, delayMs: 120, cutoff: 1200, pitchEndFreq: 73 });
    playPolyNote(82.41, 800, { type: 'sine', gain: 0.08, delayMs: 240, cutoff: 400, layerOctave: false });
  },
  challengeAlert(muted: boolean) {
    if (muted) return;
    playPolyNote(587.33, 140, { type: 'triangle', gain: 0.055, delayMs: 0, cutoff: 3600 });
    playPolyNote(783.99, 200, { type: 'triangle', gain: 0.06, delayMs: 100, cutoff: 4200 });
  },
  diceRoll(muted: boolean) {
    if (muted) return;
    for (let i = 0; i < 4; i++) {
      playFilteredNoise(40, {
        gain: 0.04,
        startFreq: 2400 + i * 220,
        endFreq: 500,
        delayMs: i * 55,
      });
    }
    playPolyNote(520, 70, { type: 'triangle', gain: 0.04, delayMs: 220, layerOctave: false });
  },
  victory(muted: boolean) {
    if (muted) return;
    // Lush major-9th digital fanfare
    const notes = [523.25, 659.25, 783.99, 1046.5, 1174.66];
    notes.forEach((f, idx) => {
      playPolyNote(f, idx === notes.length - 1 ? 480 : 180, {
        type: 'triangle',
        gain: 0.055,
        delayMs: idx * 95,
        cutoff: 4500,
        detuneCents: 6,
      });
    });
  },
  defeat(muted: boolean) {
    if (muted) return;
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((f, idx) => {
      playPolyNote(f, idx === notes.length - 1 ? 440 : 180, {
        type: 'sawtooth',
        gain: 0.042,
        delayMs: idx * 120,
        cutoff: 1400,
      });
    });
  },
};
