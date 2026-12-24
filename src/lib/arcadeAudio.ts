let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playBeep(
  freq: number,
  durationMs: number,
  type: OscillatorType = 'square',
  gainValue = 0.06,
  delayMs = 0
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const start = ctx.currentTime + delayMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(gainValue, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationMs / 1000);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + durationMs / 1000 + 0.02);
}

export const arcadeSfx = {
  paddleHit(muted: boolean) {
    if (muted) return;
    playBeep(520, 65, 'square', 0.05);
  },
  wallBounce(muted: boolean) {
    if (muted) return;
    playBeep(330, 50, 'triangle', 0.045);
  },
  scorePoint(muted: boolean) {
    if (muted) return;
    playBeep(660, 90, 'square', 0.05, 0);
    playBeep(880, 140, 'square', 0.05, 85);
  },
  moveClick(muted: boolean) {
    if (muted) return;
    playBeep(440, 45, 'triangle', 0.04);
  },
  captureOrHit(muted: boolean) {
    if (muted) return;
    playBeep(240, 100, 'sawtooth', 0.05, 0);
    playBeep(180, 110, 'sawtooth', 0.04, 70);
  },
  challengeAlert(muted: boolean) {
    if (muted) return;
    playBeep(587, 90, 'triangle', 0.06, 0);
    playBeep(784, 150, 'triangle', 0.06, 100);
  },
  victory(muted: boolean) {
    if (muted) return;
    playBeep(523.25, 110, 'square', 0.05, 0);
    playBeep(659.25, 110, 'square', 0.05, 110);
    playBeep(783.99, 110, 'square', 0.05, 220);
    playBeep(1046.5, 240, 'square', 0.06, 330);
  },
};
