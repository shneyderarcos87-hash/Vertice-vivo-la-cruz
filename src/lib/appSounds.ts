import { AppScreen } from '../types';

let sharedCtx: AudioContext | null = null;
let globalMutedState = false;
const GLOBAL_MUTE_STORAGE_KEY = 'vv_global_muted_v1';

export function readGlobalMuted(): boolean {
  try {
    return localStorage.getItem(GLOBAL_MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setGlobalMutedFlag(muted: boolean) {
  globalMutedState = muted;
  try {
    localStorage.setItem(GLOBAL_MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

globalMutedState = readGlobalMuted();

export function isAppMuted(): boolean {
  return globalMutedState;
}

function getCtx(): AudioContext | null {
  if (globalMutedState || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function tone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  delaySec = 0,
  type: OscillatorType = 'sine',
  peak = 0.08
) {
  const t0 = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + durationSec);
  }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.02, durationSec * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + durationSec + 0.02);
}

function filteredNoise(
  ctx: AudioContext,
  durationSec: number,
  delaySec: number,
  filterType: BiquadFilterType,
  freqStart: number,
  freqEnd: number,
  q: number,
  peak: number
) {
  const t0 = ctx.currentTime + delaySec;
  const src = ctx.createBufferSource();
  src.buffer = createNoiseBuffer(ctx, durationSec);
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.Q.setValueAtTime(q, t0);
  filter.frequency.setValueAtTime(Math.max(60, freqStart), t0);
  if (freqEnd !== freqStart) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), t0 + durationSec);
  }
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.025, durationSec * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(t0);
  src.stop(t0 + durationSec + 0.02);
}

/** Very subtle soft UI click for general buttons */
export function playSoftClick() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, 560, 420, 0.032, 0, 'sine', 0.022);
}

/** Cash register "chun, chun" (cha-ching) */
function playCashRegister(ctx: AudioContext) {
  // Drawer slide click + metallic double bell
  filteredNoise(ctx, 0.09, 0, 'bandpass', 1800, 900, 2, 0.045);
  tone(ctx, 1320, 1320, 0.22, 0.06, 'triangle', 0.07);
  tone(ctx, 1980, 1980, 0.32, 0.14, 'sine', 0.065);
  tone(ctx, 2640, 2640, 0.36, 0.14, 'sine', 0.04);
}

/** Page flip / paper rustle ("chu, chu") */
function playPaperFlip(ctx: AudioContext, times = 2) {
  for (let i = 0; i < times; i += 1) {
    filteredNoise(ctx, 0.11, i * 0.16, 'bandpass', 2400, 900, 1.4, 0.055);
  }
}

/** Play distinct synthesized sound for each module button */
export function playModuleSound(screen: AppScreen | 'cinehoy' | 'tocadisco') {
  const ctx = getCtx();
  if (!ctx) return;

  switch (screen) {
    case 'mototaxi':
      // Motorcycle "ron, ron, ron"
      [0, 0.16, 0.33].forEach((d, i) => {
        const base = 78 + i * 16;
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(base, ctx.currentTime + d);
        osc.frequency.linearRampToValueAtTime(base * 2.15, ctx.currentTime + d + 0.07);
        osc.frequency.exponentialRampToValueAtTime(base * 0.9, ctx.currentTime + d + 0.15);
        lfo.frequency.setValueAtTime(28, ctx.currentTime + d);
        lfoGain.gain.setValueAtTime(9, ctx.currentTime + d);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(420, ctx.currentTime + d);
        gain.gain.setValueAtTime(0.001, ctx.currentTime + d);
        gain.gain.linearRampToValueAtTime(0.075, ctx.currentTime + d + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + d + 0.15);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + d);
        lfo.start(ctx.currentTime + d);
        osc.stop(ctx.currentTime + d + 0.17);
        lfo.stop(ctx.currentTime + d + 0.17);
      });
      break;

    case 'domicilios':
      // Box closing + packing tape rip
      tone(ctx, 180, 95, 0.09, 0, 'triangle', 0.09);
      filteredNoise(ctx, 0.24, 0.08, 'bandpass', 1400, 3200, 3.2, 0.065);
      tone(ctx, 150, 82, 0.08, 0.3, 'triangle', 0.075);
      break;

    case 'subastas':
      // Wooden auction gavel "tac, tac, tac"
      [0, 0.13, 0.27].forEach((d) => {
        tone(ctx, 320, 110, 0.07, d, 'triangle', 0.1);
        filteredNoise(ctx, 0.04, d, 'bandpass', 1100, 500, 2.5, 0.06);
      });
      break;

    case 'empenos':
    case 'bolsa':
      playCashRegister(ctx);
      break;

    case 'mall':
      // Automatic mall door sliding open + gentle welcome chime
      filteredNoise(ctx, 0.32, 0, 'lowpass', 650, 1400, 1.2, 0.05);
      tone(ctx, 587, 587, 0.18, 0.05, 'sine', 0.048);
      tone(ctx, 880, 880, 0.28, 0.16, 'sine', 0.045);
      break;

    case 'lugares':
      // Camera shutter click
      filteredNoise(ctx, 0.035, 0, 'highpass', 2000, 3500, 1.2, 0.08);
      tone(ctx, 900, 260, 0.035, 0.015, 'square', 0.035);
      filteredNoise(ctx, 0.045, 0.055, 'bandpass', 2800, 1100, 1.8, 0.07);
      break;

    case 'gps':
      // GPS radar/lock "bip, tit, tit, tit"
      tone(ctx, 1046, 1046, 0.07, 0, 'sine', 0.06);
      tone(ctx, 1568, 1568, 0.05, 0.11, 'sine', 0.055);
      tone(ctx, 1568, 1568, 0.05, 0.19, 'sine', 0.055);
      tone(ctx, 2093, 2093, 0.09, 0.27, 'sine', 0.05);
      break;

    case 'mascotas':
      // Soft dog bark ("guau") + cat meow ("miau")
      tone(ctx, 260, 165, 0.09, 0, 'sawtooth', 0.05);
      filteredNoise(ctx, 0.06, 0, 'bandpass', 700, 420, 2.2, 0.045);
      tone(ctx, 540, 790, 0.12, 0.2, 'triangle', 0.048);
      tone(ctx, 790, 460, 0.2, 0.32, 'triangle', 0.045);
      break;

    case 'emisoras':
      // Space radio static interference sweep
      filteredNoise(ctx, 0.38, 0, 'bandpass', 600, 2900, 3.8, 0.058);
      tone(ctx, 420, 1480, 0.22, 0.04, 'sine', 0.025);
      tone(ctx, 1480, 620, 0.16, 0.24, 'sine', 0.022);
      break;

    case 'farmacias_turno':
      // Calm health-care monitor / soothing soft clinic chord
      tone(ctx, 523.25, 523.25, 0.14, 0, 'sine', 0.045);
      tone(ctx, 659.25, 659.25, 0.14, 0.12, 'sine', 0.045);
      tone(ctx, 783.99, 783.99, 0.24, 0.24, 'sine', 0.04);
      break;

    case 'eventos':
      // Concert crowd cheer + upbeat live chord
      filteredNoise(ctx, 0.55, 0, 'bandpass', 950, 1500, 0.8, 0.052);
      tone(ctx, 261.63, 261.63, 0.35, 0.05, 'triangle', 0.04);
      tone(ctx, 329.63, 329.63, 0.35, 0.05, 'triangle', 0.036);
      tone(ctx, 392.0, 392.0, 0.38, 0.08, 'triangle', 0.036);
      break;

    case 'campo':
      // Bird chirps + gentle cow moo
      tone(ctx, 1950, 2650, 0.06, 0, 'sine', 0.045);
      tone(ctx, 2500, 1850, 0.06, 0.07, 'sine', 0.04);
      tone(ctx, 2100, 2900, 0.06, 0.16, 'sine', 0.038);
      // Soft moo
      tone(ctx, 155, 118, 0.42, 0.24, 'sawtooth', 0.028);
      filteredNoise(ctx, 0.36, 0.24, 'lowpass', 380, 220, 1.5, 0.02);
      break;

    case 'calendario':
    case 'directorio':
      playPaperFlip(ctx, screen === 'calendario' ? 2 : 3);
      break;

    case 'vehiculos':
      // Car ignition crank + rev settle
      [0, 0.07, 0.14].forEach((d) => {
        tone(ctx, 92, 130, 0.06, d, 'sawtooth', 0.055);
      });
      tone(ctx, 84, 215, 0.18, 0.2, 'sawtooth', 0.062);
      tone(ctx, 215, 102, 0.24, 0.36, 'sawtooth', 0.045);
      break;

    case 'inmuebles':
      // Construction wood hammering "tac, tac, tac"
      [0, 0.15, 0.3].forEach((d) => {
        tone(ctx, 240, 88, 0.08, d, 'square', 0.045);
        filteredNoise(ctx, 0.045, d, 'bandpass', 1600, 620, 2.6, 0.065);
      });
      break;

    case 'empleo':
      // Briefcase latch click + opening zip/whoosh
      tone(ctx, 1150, 480, 0.04, 0, 'square', 0.04);
      tone(ctx, 1380, 520, 0.04, 0.09, 'square', 0.038);
      filteredNoise(ctx, 0.18, 0.15, 'bandpass', 1000, 2200, 2.0, 0.045);
      break;

    case 'foro':
      // Soft friendly community chatter murmur
      [0, 0.1, 0.21, 0.33].forEach((d, i) => {
        const f1 = i % 2 === 0 ? 290 : 390;
        const f2 = i % 2 === 0 ? 350 : 330;
        tone(ctx, f1, f2, 0.085, d, 'triangle', 0.032);
        filteredNoise(ctx, 0.08, d, 'bandpass', 850 + i * 140, 650, 2.8, 0.022);
      });
      break;

    case 'juegos':
      // Classic cheerful arcade intro "tin, tan, tan, tarán, tarán"
      tone(ctx, 659.25, 659.25, 0.09, 0, 'square', 0.042);
      tone(ctx, 659.25, 659.25, 0.09, 0.11, 'square', 0.042);
      tone(ctx, 659.25, 659.25, 0.09, 0.24, 'square', 0.042);
      tone(ctx, 523.25, 523.25, 0.09, 0.35, 'square', 0.042);
      tone(ctx, 659.25, 659.25, 0.12, 0.44, 'square', 0.046);
      tone(ctx, 783.99, 783.99, 0.22, 0.57, 'square', 0.048);
      break;

    case 'mensajes':
      // Envelope paper tearing open
      filteredNoise(ctx, 0.22, 0, 'bandpass', 2600, 1200, 2.2, 0.068);
      tone(ctx, 880, 1046, 0.08, 0.19, 'sine', 0.03);
      break;

    case 'marketplace':
      // Gentle soft alert chime
      tone(ctx, 740, 740, 0.12, 0, 'sine', 0.04);
      tone(ctx, 987.77, 987.77, 0.18, 0.1, 'sine', 0.036);
      break;

    default:
      playSoftClick();
      break;
  }
}
