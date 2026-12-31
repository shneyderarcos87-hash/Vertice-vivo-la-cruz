import React, { useEffect, useRef, useState } from 'react';
import { Bike, Car, Footprints, Play, RotateCcw, Trophy, Users, Volume2, VolumeX, Zap } from 'lucide-react';
import { RetroGamepad } from './RetroGamepad';
import { showAppPopup } from '../../lib/appNotice';

export type RaceMode = 'carros' | 'motos' | 'bicicleta' | 'atletismo';

interface RacingGameCanvasProps {
  onMatchFinish: (result: 'win' | 'loss', score: number, mode: RaceMode) => void;
  muted?: boolean;
  fullscreen?: boolean;
}

const MODE_CONFIG: Record<
  RaceMode,
  { label: string; finishDist: number; cruiseSpeed: number; boostSpeed: number; topKmh: number }
> = {
  carros: { label: 'Carros', finishDist: 48600, cruiseSpeed: 295, boostSpeed: 465, topKmh: 465 },
  motos: { label: 'Motos', finishDist: 41400, cruiseSpeed: 268, boostSpeed: 415, topKmh: 415 },
  bicicleta: { label: 'Bicicleta', finishDist: 27600, cruiseSpeed: 166, boostSpeed: 256, topKmh: 150 },
  atletismo: { label: 'Atletismo', finishDist: 20400, cruiseSpeed: 136, boostSpeed: 208, topKmh: 65 },
};

const GEAR_FACTORS = [0.56, 0.82, 1.12, 1.44, 1.78];

const RACER_COLORS = [
  '#ffd62e', // P1 Gold
  '#0ea5e9',
  '#16b84e',
  '#ef4444',
  '#f97316',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
  '#d97706',
  '#e2e8f0',
];

const RACER_NAMES = [
  'P1',
  'Nariño',
  'Galeras',
  'Cali',
  'Paisa',
  'Rolo',
  'Pastuso',
  'Vértice',
  'Relámpago',
  'Cóndor',
];

interface RacerState {
  id: number;
  name: string;
  color: string;
  dist: number;
  lane: number; // -1.55 .. 1.55 (|lane| > 0.96 is off-road grass / posts)
  steerVel: number;
  speed: number;
  gear: number; // 1..5
  nitro: number;
  turbosLeft: number;
  hits: number; // 0..5 (at 5 explodes, auto-repairs, and resumes)
  damagedOut: boolean;
  explodeTimer: number; // countdown ms while exploding & auto-repairing
  powersLeft: number;
  boostTimer: number;
  crashTimer: number;
  hitCooldown: number;
  blockedByPost: boolean;
  isHuman: boolean;
  aiTargetLane: number;
  aiBaseFactor: number;
  steerDir: number; // -1 left, 0 straight, 1 right
}

interface PowerBolt {
  lane: number;
  dist: number;
  speed: number;
  ownerId: number;
  life: number;
}

interface StandingsRow {
  id: number;
  name: string;
  color: string;
  pct: number;
  pos: number;
}

function getTrackCurve(z: number): number {
  // Longer abstract sweeping curves with sharp S-bends and tight hairpins
  const macro = Math.sin(z * 0.00042) * 0.85;
  const wave = Math.sin(z * 0.0024) * 1.48 + Math.cos(z * 0.0051) * 0.72;
  const hairpin = Math.pow(Math.sin(z * 0.0011), 3) * 1.15;
  return Math.max(-2.2, Math.min(2.2, macro + wave * 0.65 + hairpin));
}

function getMinimapPoint(pct: number): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(100, pct)) / 100;
  const x = 50 + Math.sin(clamped * Math.PI * 3.8) * 28 + Math.cos(clamped * Math.PI * 2.1) * 8;
  const y = 92 - clamped * 84;
  return { x, y };
}

const MINIMAP_PATH = Array.from({ length: 44 }, (_, i) => {
  const p = getMinimapPoint((i / 43) * 100);
  return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
}).join(' ');

const POWER_NAMES = [
  'Turbo x2',
  'Escudo',
  'Misil',
  'Aceite',
  'Rayo EMP',
  'Salto',
  'Imán',
  'Nitro Infinito',
  'Reparación',
  'Onda Expansiva',
] as const;

const CAR_COLOR_SWATCHES = [
  '#ffd62e',
  '#ef4444',
  '#0ea5e9',
  '#16b84e',
  '#a855f7',
  '#f97316',
  '#f8fafc',
  '#ec4899',
];

export const RacingGameCanvas: React.FC<RacingGameCanvasProps> = ({
  onMatchFinish,
  muted = false,
  fullscreen = false,
}) => {
  const [mode, setMode] = useState<RaceMode>('carros');
  const [totalRacers, setTotalRacers] = useState<number>(6);
  const [p1Color, setP1Color] = useState<string>('#ffd62e');
  const [isNight, setIsNight] = useState<boolean>(false);
  const [lightsOn, setLightsOn] = useState<boolean>(true);
  const [activePowerIdx, setActivePowerIdx] = useState<number>(0);
  const [powerBanner, setPowerBanner] = useState<string>('');
  const [phase, setPhase] = useState<'menu' | 'racing' | 'finished'>('menu');
  const [isPaused, setIsPaused] = useState(false);
  const isPausedRef = useRef(false);
  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [standings, setStandings] = useState<StandingsRow[]>([]);
  const [p1Hud, setP1Hud] = useState({
    pos: 1,
    kmh: 0,
    nitro: 100,
    turbosLeft: 3,
    hits: 0,
    damagedOut: false,
    powersLeft: 10,
    gear: 1,
    pct: 0,
    offRoad: 0,
  });
  const [winnerInfo, setWinnerInfo] = useState<{ name: string; color: string; isP1: boolean } | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const effectiveSoundOn = soundOn && !muted;
  const isNightRef = useRef(isNight);
  const lightsOnRef = useRef(lightsOn);
  const p1ColorRef = useRef(p1Color);
  isNightRef.current = isNight;
  lightsOnRef.current = lightsOn;
  p1ColorRef.current = p1Color;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const skyGradientRef = useRef<{ h: number; grad: CanvasGradient } | null>(null);
  const cameraLaneRef = useRef(0);
  const cameraCurveRef = useRef(0);
  const holdSteerRef = useRef<-1 | 0 | 1>(0);
  const holdBrakeRef = useRef(false);
  const lastHudSyncRef = useRef(0);

  const racersRef = useRef<RacerState[]>([]);
  const powerBoltsRef = useRef<PowerBolt[]>([]);
  const keysRef = useRef<Record<string, boolean>>({});
  const startTimeRef = useRef(0);
  const finishedRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const engineOscRef = useRef<OscillatorNode | null>(null);
  const engineGainRef = useRef<GainNode | null>(null);
  const melodyTimerRef = useRef<number | null>(null);

  const cfg = MODE_CONFIG[mode];

  const initRacers = () => {
    const list: RacerState[] = [];
    for (let i = 0; i < totalRacers; i += 1) {
      const isP1 = i === 0;
      list.push({
        id: i,
        name: RACER_NAMES[i] || `R${i + 1}`,
        color: isP1 ? p1ColorRef.current : RACER_COLORS[i % RACER_COLORS.length],
        dist: (totalRacers - i) * 9,
        lane: i % 2 === 0 ? -0.32 : 0.32,
        steerVel: 0,
        speed: cfg.cruiseSpeed * 0.45,
        gear: isP1 ? 1 : 3,
        nitro: 100,
        turbosLeft: 3,
        hits: 0,
        damagedOut: false,
        explodeTimer: 0,
        powersLeft: 10,
        boostTimer: 0,
        crashTimer: 0,
        hitCooldown: 0,
        blockedByPost: false,
        isHuman: isP1,
        aiTargetLane: (Math.random() - 0.5) * 1.1,
        aiBaseFactor: 0.85 + Math.random() * 0.34,
        steerDir: 0,
      });
    }
    racersRef.current = list;
    powerBoltsRef.current = [];
    cameraLaneRef.current = list[0]?.lane || 0;
    cameraCurveRef.current = getTrackCurve(list[0]?.dist || 0);
  };

  const startRace = () => {
    initRacers();
    holdSteerRef.current = 0;
    holdBrakeRef.current = false;
    startTimeRef.current = performance.now();
    lastHudSyncRef.current = 0;
    finishedRef.current = false;
    setWinnerInfo(null);
    setElapsedMs(0);
    setIsPaused(false);
    setPhase('racing');
  };

  // Stop and dispose Web Audio engine hum + chiptune melody
  const stopRaceAudio = () => {
    if (melodyTimerRef.current !== null) {
      window.clearInterval(melodyTimerRef.current);
      melodyTimerRef.current = null;
    }
    try {
      engineOscRef.current?.stop();
    } catch {
      // already stopped
    }
    engineOscRef.current = null;
    engineGainRef.current = null;
  };

  // Continuous engine hum + upbeat 16-bit arcade melody
  useEffect(() => {
    if (phase !== 'racing' || !effectiveSoundOn) {
      stopRaceAudio();
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = mode === 'carros' ? 'sawtooth' : mode === 'motos' ? 'square' : 'triangle';
      osc.frequency.value = mode === 'carros' ? 75 : mode === 'motos' ? 98 : 65;
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      gain.gain.value = mode === 'atletismo' || mode === 'bicicleta' ? 0.014 : 0.04;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      engineOscRef.current = osc;
      engineGainRef.current = gain;

      const notes = [330, 392, 440, 523, 440, 392, 330, 294, 330, 440, 523, 587, 523, 440, 392, 330];
      let stepIdx = 0;
      melodyTimerRef.current = window.setInterval(() => {
        if (!audioCtxRef.current || audioCtxRef.current.state !== 'running') return;
        const nOsc = audioCtxRef.current.createOscillator();
        const nGain = audioCtxRef.current.createGain();
        nOsc.type = 'triangle';
        const freq = notes[stepIdx % notes.length];
        stepIdx += 1;
        nOsc.frequency.setValueAtTime(freq, audioCtxRef.current.currentTime);
        nGain.gain.setValueAtTime(0.028, audioCtxRef.current.currentTime);
        nGain.gain.exponentialRampToValueAtTime(0.001, audioCtxRef.current.currentTime + 0.14);
        nOsc.connect(nGain);
        nGain.connect(audioCtxRef.current.destination);
        nOsc.start();
        nOsc.stop(audioCtxRef.current.currentTime + 0.15);
      }, 175);
    } catch {
      // ignore blocked audio
    }

    return () => {
      stopRaceAudio();
    };
  }, [phase, effectiveSoundOn, mode]);

  const setGear = (nextGear: number) => {
    const r = racersRef.current[0];
    if (!r) return;
    const clamped = Math.max(1, Math.min(5, nextGear));
    if (clamped > r.gear) {
      r.speed = Math.min(cfg.boostSpeed, r.speed * 1.09 + 15);
    }
    r.gear = clamped;
  };

  // Single sequential gear button: 1ª -> 2ª -> 3ª -> 4ª -> 5ª -> 1ª
  const cycleGear = () => {
    const r = racersRef.current[0];
    if (!r || phase !== 'racing') return;
    const next = r.gear >= 5 ? 1 : r.gear + 1;
    if (next > r.gear) {
      r.speed = Math.min(cfg.boostSpeed, r.speed * 1.09 + 15);
    }
    r.gear = next;
  };

  const triggerTurbo = () => {
    const r = racersRef.current[0];
    if (!r || phase !== 'racing' || r.damagedOut || r.turbosLeft <= 0 || r.boostTimer > 0) return;
    r.turbosLeft -= 1;
    r.nitro = Math.round((r.turbosLeft / 3) * 100);
    r.boostTimer = 2300;
    r.speed = Math.min(cfg.boostSpeed * 1.14, r.speed + 92);
  };

  const repairVehicle = () => {
    const r = racersRef.current[0];
    if (!r) return;
    r.hits = 0;
    r.damagedOut = false;
    r.crashTimer = 0;
    r.hitCooldown = 1400;
    r.lane = 0;
    r.gear = 1;
    r.speed = cfg.cruiseSpeed * 0.45;
  };

  const firePower = () => {
    const r = racersRef.current[0];
    if (!r || phase !== 'racing' || r.damagedOut || r.powersLeft <= 0) return;
    r.powersLeft -= 1;
    const pName = POWER_NAMES[activePowerIdx % POWER_NAMES.length];
    setActivePowerIdx((i) => (i + 1) % POWER_NAMES.length);
    setPowerBanner(`⚡ ${pName}`);
    window.setTimeout(() => setPowerBanner(''), 1400);

    if (pName === 'Turbo x2' || pName === 'Nitro Infinito') {
      r.boostTimer = 3200;
      r.speed = Math.min(cfg.boostSpeed * 1.25, r.speed + 120);
      if (pName === 'Nitro Infinito') r.turbosLeft = 3;
    } else if (pName === 'Reparación' || pName === 'Escudo') {
      r.hits = 0;
      r.hitCooldown = 2600;
    } else if (pName === 'Onda Expansiva' || pName === 'Rayo EMP') {
      racersRef.current.forEach((other) => {
        if (other.id !== r.id && Math.abs(other.dist - r.dist) < 120) {
          other.crashTimer = 1400;
          other.speed *= 0.45;
        }
      });
    } else {
      powerBoltsRef.current.push({
        lane: r.lane,
        dist: r.dist + 8,
        speed: Math.max(r.speed * 2.15, cfg.boostSpeed * 1.5),
        ownerId: r.id,
        life: 2.0,
      });
    }
  };

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) {
        e.preventDefault();
      }
      keysRef.current[k] = true;
      if (phase === 'racing') {
        if (k === 'w' || k === ' ' || k === 'arrowup') {
          triggerTurbo();
        }
        if (k === 'f' || k === 'x') firePower();
        if (k === 'e' || k === 'shift') cycleGear();
        if (k === 'q') setGear((racersRef.current[0]?.gear || 1) - 1);
        if (['1', '2', '3', '4', '5'].includes(k)) {
          setGear(Number(k));
        }
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  });

  // Detailed crisp 2D animated sprites for all 4 modes
  const drawDetailedSprite = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    bottomY: number,
    scale: number,
    color: string,
    raceMode: RaceMode,
    boosting: boolean,
    label: string,
    steerDir: number,
    nowMs: number,
    crashed: boolean
  ) => {
    ctx.save();
    ctx.translate(cx, bottomY);
    ctx.scale(scale, scale);

    // Subtle body lean when steering
    if (steerDir !== 0) {
      ctx.rotate(steerDir * (raceMode === 'carros' ? 0.05 : 0.14));
    }

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 2, raceMode === 'carros' ? 30 : 14, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (raceMode === 'carros') {
      // Wide rear tires
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-27, -14, 11, 14);
      ctx.fillRect(16, -14, 11, 14);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-26, -12, 9, 4);
      ctx.fillRect(17, -12, 9, 4);

      // Exhaust pipes
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-13, -7, 5, 4);
      ctx.fillRect(8, -7, 5, 4);

      // Lower bumper + body chassis
      ctx.fillStyle = '#111827';
      ctx.fillRect(-24, -12, 48, 5);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-25, -12);
      ctx.lineTo(-22, -27);
      ctx.lineTo(22, -27);
      ctx.lineTo(25, -12);
      ctx.closePath();
      ctx.fill();

      // Rear reflective strip + brake lights
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(-22, -22, 44, 6);
      ctx.fillStyle = '#ff2a2a';
      ctx.fillRect(-21, -21, 9, 4);
      ctx.fillRect(12, -21, 9, 4);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-10, -21, 4, 4);
      ctx.fillRect(6, -21, 4, 4);

      // Cabin & sloped rear windshield
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-18, -27);
      ctx.lineTo(-12, -38);
      ctx.lineTo(12, -38);
      ctx.lineTo(18, -27);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(-14, -28);
      ctx.lineTo(-10, -36);
      ctx.lineTo(10, -36);
      ctx.lineTo(14, -28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(-9, -37, 18, 2);

      // Rear spoiler wing
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-21, -33, 4, 7);
      ctx.fillRect(17, -33, 4, 7);
      ctx.fillStyle = color;
      ctx.fillRect(-26, -35, 52, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-24, -35, 48, 1.5);
    } else if (raceMode === 'motos') {
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-6, -18, 12, 18);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(6, -15, 5, 10);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-11, -16);
      ctx.lineTo(-7, -30);
      ctx.lineTo(7, -30);
      ctx.lineTo(11, -16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff2a2a';
      ctx.fillRect(-6, -24, 12, 3);
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.ellipse(0, -35, 11, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.fillRect(-4, -43, 8, 14);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, -47, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-5, -49, 10, 3);
    } else if (raceMode === 'bicicleta') {
      const pedal = Math.sin(nowMs * 0.018);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-2.5, -20, 5, 20);
      ctx.fillStyle = '#fecaca';
      ctx.fillRect(-9, -21 + pedal * 4, 4, 10);
      ctx.fillRect(5, -21 - pedal * 4, 4, 10);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-8, -24, 16, 3);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, -33, 9, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-9, -34, 18, 2.5);
      ctx.fillStyle = '#ffd62e';
      ctx.beginPath();
      ctx.arc(0, -45, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-3, -49, 6, 2);
    } else {
      const stride = Math.sin(nowMs * 0.02);
      ctx.fillStyle = '#fecaca';
      ctx.fillRect(-7, -16 + stride * 5, 5, 13);
      ctx.fillRect(2, -16 - stride * 5, 5, 13);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-8, -4 + stride * 5, 7, 4);
      ctx.fillRect(1, -4 - stride * 5, 7, 4);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-9, -21, 18, 7);
      ctx.fillStyle = color;
      ctx.fillRect(-9, -36, 18, 16);
      ctx.fillStyle = '#fecaca';
      ctx.fillRect(-13, -34 - stride * 4, 4, 12);
      ctx.fillRect(9, -34 + stride * 4, 4, 12);
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(0, -43, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd62e';
      ctx.fillRect(-7, -46, 14, 2.8);
    }

    // Turbo flames
    if (boosting) {
      const flicker = 10 + Math.sin(nowMs * 0.05) * 6;
      ctx.fillStyle = '#ff6b00';
      ctx.beginPath();
      ctx.moveTo(-12, -4);
      ctx.lineTo(-7, flicker + 6);
      ctx.lineTo(-3, -4);
      ctx.moveTo(3, -4);
      ctx.lineTo(7, flicker + 6);
      ctx.lineTo(12, -4);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-9, -4);
      ctx.lineTo(-7, flicker);
      ctx.lineTo(-5, -4);
      ctx.moveTo(5, -4);
      ctx.lineTo(7, flicker);
      ctx.lineTo(9, -4);
      ctx.fill();
    }

    // Collision sparks
    if (crashed) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      for (let s = 0; s < 6; s += 1) {
        const ang = (s / 6) * Math.PI * 2 + nowMs * 0.025;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 8, -20 + Math.sin(ang) * 8);
        ctx.lineTo(Math.cos(ang) * 22, -20 + Math.sin(ang) * 22);
        ctx.stroke();
      }
    }

    if (scale < 0.95) {
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(-20, -58, 40, 12);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label.slice(0, 6), 0, -49);
      ctx.textAlign = 'left';
    }

    ctx.restore();
  };

  // Render single unified full-width arcade racing viewport
  const drawViewport = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    viewer: RacerState,
    allRacers: RacerState[],
    position: number,
    finishDist: number,
    raceMode: RaceMode,
    nowMs: number,
    smoothCurve: number,
    smoothLane: number
  ) => {
    const horizonY = h * 0.37;

    const night = isNightRef.current;
    // Cached sky gradient (Day sunset / Night starry cosmos)
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    if (night) {
      sky.addColorStop(0, '#020617');
      sky.addColorStop(0.6, '#0f172a');
      sky.addColorStop(1, '#1e293b');
    } else {
      sky.addColorStop(0, '#091126');
      sky.addColorStop(0.55, '#1d4ed8');
      sky.addColorStop(0.88, '#f59e0b');
      sky.addColorStop(1, '#fde047');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizonY);

    // Sun or Moon + Stars
    const sunX = w * 0.5 - smoothCurve * 55;
    if (night) {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      for (let st = 0; st < 22; st += 1) {
        const sx = ((st * 97 + smoothCurve * 40) % w + w) % w;
        const sy = 10 + (st * 29) % Math.max(20, horizonY - 24);
        ctx.fillRect(sx, sy, st % 3 === 0 ? 2.5 : 1.5, st % 3 === 0 ? 2.5 : 1.5);
      }
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(sunX, horizonY - 38, 19, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.28)';
      ctx.beginPath();
      ctx.arc(sunX, horizonY - 18, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(sunX, horizonY - 18, 25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft parallax clouds
    ctx.fillStyle = night ? 'rgba(148,163,184,0.12)' : 'rgba(255,255,255,0.22)';
    for (let c = 0; c < 4; c += 1) {
      const cx = ((c * 240 - smoothCurve * 90 + nowMs * 0.008) % (w + 180)) - 90;
      const cy = 28 + (c % 2) * 24;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 48, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 22, cy - 6, 30, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant Andes mountains silhouette
    ctx.fillStyle = night ? '#020617' : '#0c3b2a';
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    for (let x = 0; x <= w; x += 24) {
      const shift = smoothCurve * 75;
      const peak = Math.sin((x + shift) * 0.018) * 28 + Math.cos((x + shift) * 0.045) * 12;
      ctx.lineTo(x, horizonY - 12 - Math.abs(peak));
    }
    ctx.lineTo(w, horizonY);
    ctx.closePath();
    ctx.fill();

    // Smooth perspective road strips (64 bands for silky motion)
    const roadH = h - horizonY;
    const stripes = 64;
    for (let i = 0; i < stripes; i += 1) {
      const t0 = i / stripes;
      const t1 = (i + 1) / stripes;
      const y0 = horizonY + Math.pow(t0, 1.82) * roadH;
      const y1 = horizonY + Math.pow(t1, 1.82) * roadH;
      const zWorld = viewer.dist + (1 - t0) * 185;
      const stripeAlt = Math.floor(zWorld / 15) % 2 === 0;

      // Grass shoulders
      ctx.fillStyle = night ? (stripeAlt ? '#052e16' : '#064e3b') : stripeAlt ? '#15803d' : '#16a34a';
      ctx.fillRect(0, y0, w, y1 - y0 + 1);

      const centerOffset =
        smoothCurve * Math.pow(1 - t0, 1.65) * (w * 0.42) - smoothLane * t0 * (w * 0.34);
      const halfRoad = (0.055 + t0 * 0.4) * w;
      const cx = w / 2 + centerOffset;

      // Rumble strips
      const rumbleW = halfRoad * 1.11;
      ctx.fillStyle = stripeAlt ? '#ffd62e' : '#f8fafc';
      ctx.fillRect(cx - rumbleW, y0, rumbleW * 2, y1 - y0 + 1);

      // Asphalt surface / Finish line checker
      const isFinishLine = finishDist - zWorld < 26 && finishDist - zWorld > -14;
      if (isFinishLine) {
        ctx.fillStyle = stripeAlt ? '#ffffff' : '#0f172a';
      } else {
        ctx.fillStyle = stripeAlt ? '#273345' : '#3a4960';
      }
      ctx.fillRect(cx - halfRoad, y0, halfRoad * 2, y1 - y0 + 1);

      // Center dashed lane divider
      if (stripeAlt && !isFinishLine) {
        ctx.fillStyle = '#fde047';
        const dashW = Math.max(2, halfRoad * 0.032);
        ctx.fillRect(cx - dashW / 2, y0, dashW, y1 - y0 + 1);
      }

      // Outer edge crisp white lines
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      const edgeW = Math.max(1.5, halfRoad * 0.022);
      ctx.fillRect(cx - halfRoad + 2, y0, edgeW, y1 - y0 + 1);
      ctx.fillRect(cx + halfRoad - edgeW - 2, y0, edgeW, y1 - y0 + 1);

      // Roadside reflector posts
      if (Math.floor(zWorld / 30) !== Math.floor((zWorld - 3.2) / 30)) {
        const postScale = 0.24 + t0 * 1.05;
        const postH = 30 * postScale;
        const postW = 7 * postScale;
        const offsetFromEdge = halfRoad * 1.22;
        [-1, 1].forEach((side) => {
          const px = cx + side * offsetFromEdge;
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.fillRect(px - postW * 0.8, y0 - 2, postW * 1.8, 3);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(px - postW / 2, y0 - postH, postW, postH);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(px - postW / 2, y0 - postH + postH * 0.16, postW, postH * 0.22);
          ctx.fillStyle = '#ffd62e';
          ctx.fillRect(px - postW / 2 - 1, y0 - postH - 2, postW + 2, 3 * postScale);
        });
      }
    }

    // Turbo radial speed lines
    if (viewer.boostTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.35)';
      ctx.lineWidth = 2;
      for (let s = 0; s < 10; s += 1) {
        const ang = (s / 10) * Math.PI + Math.sin(nowMs * 0.015 + s) * 0.08;
        const r1 = w * 0.3 + ((nowMs * 0.4 + s * 41) % 90);
        const r2 = r1 + 60;
        ctx.beginPath();
        ctx.moveTo(w / 2 + Math.cos(ang) * r1, h * 0.6 + Math.sin(ang) * r1 * 0.45);
        ctx.lineTo(w / 2 + Math.cos(ang) * r2, h * 0.6 + Math.sin(ang) * r2 * 0.45);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Visible rival vehicles sorted far-to-near
    const rivals = allRacers
      .filter((r) => r.id !== viewer.id)
      .map((r) => ({ r, dz: r.dist - viewer.dist }))
      .filter((item) => item.dz > 3 && item.dz < 195)
      .sort((a, b) => b.dz - a.dz);

    rivals.forEach(({ r, dz }) => {
      const p = 1 - dz / 195;
      const y = horizonY + Math.pow(p, 1.82) * roadH;
      const centerOffset =
        smoothCurve * Math.pow(1 - p, 1.65) * (w * 0.42) - smoothLane * p * (w * 0.34);
      const halfRoad = (0.055 + p * 0.4) * w;
      const sx = w / 2 + centerOffset + r.lane * halfRoad * 0.85;
      const scale = 0.24 + p * 0.82;
      drawDetailedSprite(ctx, sx, y, scale, r.color, raceMode, r.boostTimer > 0, r.name, r.steerDir, nowMs, r.crashTimer > 0);
    });

    // Glowing twin headlight beams at night when Luces is active
    if (isNightRef.current && lightsOnRef.current) {
      ctx.save();
      const beamGrad = ctx.createLinearGradient(w / 2, h - 70, w / 2, horizonY + 12);
      beamGrad.addColorStop(0, 'rgba(254, 249, 195, 0.55)');
      beamGrad.addColorStop(0.55, 'rgba(254, 240, 138, 0.22)');
      beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(w / 2 - 22, h - (fullscreen ? 78 : 40));
      ctx.lineTo(w / 2 - 140, horizonY + 20);
      ctx.lineTo(w / 2 - 12, horizonY + 20);
      ctx.lineTo(w / 2 - 8, h - (fullscreen ? 78 : 40));
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w / 2 + 8, h - (fullscreen ? 78 : 40));
      ctx.lineTo(w / 2 + 12, horizonY + 20);
      ctx.lineTo(w / 2 + 140, horizonY + 20);
      ctx.lineTo(w / 2 + 22, h - (fullscreen ? 78 : 40));
      ctx.fill();
      ctx.restore();
    }

    // Player's own vehicle (crisp foreground hero scale)
    drawDetailedSprite(
      ctx,
      w / 2,
      h - (fullscreen ? 62 : 24),
      1.18,
      p1ColorRef.current,
      raceMode,
      viewer.boostTimer > 0,
      viewer.name,
      viewer.steerDir,
      nowMs,
      viewer.crashTimer > 0
    );

    // Off-road flashing directional arrow warning (fixed blinking contrast)
    if (Math.abs(viewer.lane) > 0.96) {
      const blink = Math.floor(nowMs / 170) % 2 === 0;
      const arrowLabel = viewer.lane < 0 ? 'VOLVER →' : '← VOLVER';
      ctx.save();
      ctx.fillStyle = blink ? 'rgba(220, 38, 38, 0.94)' : 'rgba(250, 204, 21, 0.95)';
      ctx.fillRect(w / 2 - 92, horizonY + 14, 184, 34);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(w / 2 - 92, horizonY + 14, 184, 34);
      ctx.fillStyle = blink ? '#ffffff' : '#0f172a';
      ctx.font = 'bold 15px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(viewer.blockedByPost ? `POSTE · ${arrowLabel}` : arrowLabel, w / 2, horizonY + 36);
      ctx.restore();
    }

    // Render active power rockets flying ahead
    powerBoltsRef.current.forEach((bolt) => {
      const dz = bolt.dist - viewer.dist;
      if (dz <= 1 || dz >= 195) return;
      const p = 1 - dz / 195;
      const y = horizonY + Math.pow(p, 1.82) * roadH;
      const centerOffset = smoothCurve * Math.pow(1 - p, 1.65) * (w * 0.42) - smoothLane * p * (w * 0.34);
      const halfRoad = (0.055 + p * 0.4) * w;
      const sx = w / 2 + centerOffset + bolt.lane * halfRoad * 0.85;
      const rad = Math.max(4, 5 + p * 14);
      ctx.save();
      const grad = ctx.createRadialGradient(sx, y - rad, 1, sx, y - rad, rad * 1.5);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.5, '#f97316');
      grad.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, y - rad, rad * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Collision / Explosion & Auto-repair flash badge
    if (viewer.explodeTimer > 0) {
      const pulse = Math.sin(nowMs * 0.03) * 0.2 + 0.9;
      ctx.save();
      const expR = 95 * pulse;
      const expGrad = ctx.createRadialGradient(w / 2, h - 75, 10, w / 2, h - 75, expR);
      expGrad.addColorStop(0, '#fef08a');
      expGrad.addColorStop(0.45, '#f97316');
      expGrad.addColorStop(1, 'rgba(220,38,38,0)');
      ctx.fillStyle = expGrad;
      ctx.beginPath();
      ctx.arc(w / 2, h - 75, expR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(127, 29, 29, 0.92)';
      ctx.fillRect(w / 2 - 150, h * 0.42 - 24, 300, 48);
      ctx.strokeStyle = '#ffd62e';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(w / 2 - 150, h * 0.42 - 24, 300, 48);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('💥 ¡ESTALLÓ! AUTO-REPARANDO...', w / 2, h * 0.42 + 6);
      ctx.restore();
    } else if (viewer.crashTimer > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(220, 38, 38, 0.9)';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`¡CHOQUE! (${viewer.hits}/5) · Turbo apagado`, w / 2, h * 0.56);
      ctx.restore();
    }

    const lap = viewer.dist >= finishDist * 0.5 ? 2 : 1;
    // Crisp single-screen HUD badges
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.fillRect(14, 14, 152, 54);
    ctx.strokeStyle = viewer.hits >= 4 ? '#ef4444' : '#ffd62e';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, 152, 54);
    ctx.fillStyle = '#ffd62e';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`POS ${position}°/${allRacers.length} · V${lap}/2`, 22, 34);
    // Damage pips (5 hits max)
    ctx.font = 'bold 10px monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('DAÑO', 22, 54);
    for (let p = 0; p < 5; p += 1) {
      ctx.fillStyle = p < viewer.hits ? '#ef4444' : '#16b84e';
      ctx.fillRect(58 + p * 16, 44, 12, 11);
    }

    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.fillRect(w - 208, 14, 194, 54);
    ctx.strokeStyle = viewer.boostTimer > 0 ? '#ffd62e' : '#38bdf8';
    ctx.strokeRect(w - 208, 14, 194, 54);
    ctx.fillStyle = viewer.boostTimer > 0 ? '#ffd62e' : '#38bdf8';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`${Math.round(viewer.speed)} km/h · ${viewer.gear}ª`, w - 196, 35);
    ctx.fillStyle = viewer.turbosLeft > 0 ? '#fb923c' : '#64748b';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`PODER: ${viewer.powersLeft}/10 · T:${viewer.turbosLeft}`, w - 196, 56);
  };

  // Paint initial preview frame on menu/finished so canvas is never blank
  useEffect(() => {
    if (phase === 'racing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    initRacers();
    const list = racersRef.current;
    if (list[0]) {
      drawViewport(
        ctx,
        canvas.width,
        canvas.height,
        list[0],
        list,
        1,
        cfg.finishDist,
        mode,
        performance.now(),
        cameraCurveRef.current,
        cameraLaneRef.current
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, mode, totalRacers, fullscreen]);

  // Smooth 60+ FPS game loop with throttled React HUD updates (~10Hz)
  useEffect(() => {
    if (phase !== 'racing') return;
    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      if (isPausedRef.current) {
        startTimeRef.current += dt * 1000;
        raf = requestAnimationFrame(step);
        return;
      }
      const list = racersRef.current;

      list.forEach((r, idx) => {
        if (r.boostTimer > 0) r.boostTimer = Math.max(0, r.boostTimer - dt * 1000);
        if (r.crashTimer > 0) r.crashTimer = Math.max(0, r.crashTimer - dt * 1000);
        if (r.hitCooldown > 0) r.hitCooldown = Math.max(0, r.hitCooldown - dt * 1000);
        if (r.explodeTimer > 0) {
          r.explodeTimer = Math.max(0, r.explodeTimer - dt * 1000);
          if (r.explodeTimer === 0 && r.damagedOut) {
            // Auto-repair complete: reset damage and resume racing automatically!
            r.hits = 0;
            r.damagedOut = false;
            r.hitCooldown = 1400;
            r.lane = 0;
            r.speed = Math.max(r.speed, cfg.cruiseSpeed * 0.85);
          }
        }
        r.blockedByPost = false;

        const gearMult = GEAR_FACTORS[Math.max(0, Math.min(4, r.gear - 1))];
        const baseTarget = r.isHuman
          ? cfg.cruiseSpeed * gearMult
          : cfg.cruiseSpeed * r.aiBaseFactor;
        const targetTop = r.boostTimer > 0 ? Math.max(cfg.boostSpeed, baseTarget * 1.28) : baseTarget;

        if (r.isHuman) {
          if (r.damagedOut) {
            r.speed = Math.max(cfg.cruiseSpeed * 0.25, r.speed - dt * 180);
            r.steerVel = 0;
            r.steerDir = 0;
          } else {
            const leftPressed = keysRef.current['a'] || keysRef.current['arrowleft'] || holdSteerRef.current === -1;
            const rightPressed = keysRef.current['d'] || keysRef.current['arrowright'] || holdSteerRef.current === 1;
            const brakePressed = keysRef.current['s'] || keysRef.current['arrowdown'] || holdBrakeRef.current;

            const desiredVel = leftPressed && !rightPressed ? -2.35 : rightPressed && !leftPressed ? 2.35 : 0;
            r.steerVel += (desiredVel - r.steerVel) * Math.min(1, dt * 13);
            r.steerDir = r.steerVel < -0.25 ? -1 : r.steerVel > 0.25 ? 1 : 0;

            const curvePull = getTrackCurve(r.dist) * 0.16;
            r.lane = Math.max(-1.55, Math.min(1.55, r.lane + (r.steerVel - curvePull) * dt));

            const absLane = Math.abs(r.lane);
            let surfaceMult = brakePressed ? 0.35 : 1;
            if (absLane > 0.96) {
              surfaceMult = Math.min(surfaceMult, 0.46);
            }
            if (absLane > 1.18) {
              r.blockedByPost = true;
              surfaceMult = 0.16;
              r.speed = Math.min(r.speed, cfg.cruiseSpeed * 0.22);
              if (r.hitCooldown <= 0) {
                r.hits = Math.min(5, r.hits + 1);
                r.gear = Math.max(1, r.gear - 1);
                r.crashTimer = 420;
                r.hitCooldown = 1100;
                if (r.hits >= 5) r.damagedOut = true;
              }
            }

            const damagePenalty = Math.max(0.58, 1 - r.hits * 0.08);
            r.speed += (targetTop * surfaceMult * damagePenalty - r.speed) * Math.min(1, dt * (brakePressed ? 7 : 5));
          }
        } else {
          if (Math.random() < dt * 0.6) {
            r.aiTargetLane = (Math.random() - 0.5) * 1.15;
          }
          const prevLane = r.lane;
          r.lane += (r.aiTargetLane - r.lane) * Math.min(1, dt * 1.7);
          r.steerDir = Math.abs(r.lane - prevLane) > 0.004 ? (r.lane > prevLane ? 1 : -1) : 0;
          const rubberBand = Math.sin(now * 0.0008 + idx) * 12;
          r.speed += (targetTop + rubberBand - r.speed) * Math.min(1, dt * 3.3);
        }

        const effectiveSpeed = r.crashTimer > 0 ? r.speed * 0.58 : r.speed;
        r.dist += effectiveSpeed * dt * 1.15;
      });

      // Smooth camera interpolation (eliminates rigid snap)
      const p1 = list[0];
      if (p1) {
        const targetCurve = getTrackCurve(p1.dist);
        cameraCurveRef.current += (targetCurve - cameraCurveRef.current) * Math.min(1, dt * 5.5);
        cameraLaneRef.current += (p1.lane - cameraLaneRef.current) * Math.min(1, dt * 9);

        if (engineOscRef.current && audioCtxRef.current) {
          const baseFreq = mode === 'carros' ? 68 : mode === 'motos' ? 92 : 58;
          const targetHz =
            baseFreq +
            (p1.speed / Math.max(1, cfg.topKmh)) * 185 +
            p1.gear * 14 +
            (p1.boostTimer > 0 ? 48 : 0);
          engineOscRef.current.frequency.setTargetAtTime(targetHz, audioCtxRef.current.currentTime, 0.06);
        }
      }

      // Update throwable powers hitting rivals ahead
      powerBoltsRef.current = powerBoltsRef.current.filter((bolt) => {
        bolt.dist += bolt.speed * dt * 1.15;
        bolt.life -= dt;
        let hitSomething = false;
        list.forEach((target) => {
          if (hitSomething || target.id === bolt.ownerId) return;
          if (Math.abs(target.dist - bolt.dist) < 16 && Math.abs(target.lane - bolt.lane) < 0.42) {
            hitSomething = true;
            target.crashTimer = 1400;
            target.explodeTimer = 950;
            target.boostTimer = 0;
            target.lane = target.lane >= 0 ? Math.min(1.42, target.lane + 0.55) : Math.max(-1.42, target.lane - 0.55);
            target.speed *= 0.35;
          }
        });
        return bolt.life > 0 && !hitSomething;
      });

      // Blocking vehicle-to-vehicle collisions: cannot pass through! Speed stays steady; turbo shuts off & drains
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
          const a = list[i];
          const b = list[j];
          const dz = a.dist - b.dist;
          const dl = Math.abs(a.lane - b.lane);
          if (Math.abs(dz) < 13 && dl < 0.28) {
            // Physically block overtaking when lined up — push the trailing car right behind the leader
            if (dz < 0) {
              a.dist = b.dist - 13.2;
              a.speed = Math.min(a.speed, b.speed);
            } else {
              b.dist = a.dist - 13.2;
              b.speed = Math.min(b.speed, a.speed);
            }
            // Also keep solid lateral separation (cannot overlap lanes)
            const sideSign = a.lane <= b.lane ? -1 : 1;
            const sep = (0.29 - dl) * 0.52;
            a.lane = Math.max(-1.45, Math.min(1.45, a.lane + sideSign * sep));
            b.lane = Math.max(-1.45, Math.min(1.45, b.lane - sideSign * sep));

            // Turn off turbo & drain charge on collision (base speed preserved!)
            [a, b].forEach((car) => {
              if (car.boostTimer > 0) car.boostTimer = 0;
              car.crashTimer = 380;
              if (car.isHuman && car.hitCooldown <= 0 && !car.damagedOut) {
                car.hits = Math.min(5, car.hits + 1);
                car.turbosLeft = Math.max(0, car.turbosLeft - 1);
                car.nitro = Math.round((car.turbosLeft / 3) * 100);
                car.hitCooldown = 900;
                if (car.hits >= 5) {
                  car.damagedOut = true;
                  car.explodeTimer = 1350; // explodes visually, then auto-repairs & resumes!
                }
              }
            });
          }
        }
      }

      const sorted = [...list].sort((a, b) => b.dist - a.dist);
      const getPos = (id: number) => sorted.findIndex((x) => x.id === id) + 1;

      if (p1 && canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d');
        if (ctx) {
          drawViewport(
            ctx,
            canvasRef.current.width,
            canvasRef.current.height,
            p1,
            list,
            getPos(0),
            cfg.finishDist,
            mode,
            now,
            cameraCurveRef.current,
            cameraLaneRef.current
          );
        }
      }

      // Throttle React state updates to ~10 Hz so the canvas glides smoothly at 60+ fps
      if (now - lastHudSyncRef.current >= 95) {
        lastHudSyncRef.current = now;
        if (p1) {
          setP1Hud({
            pos: getPos(0),
            kmh: Math.round(p1.speed),
            nitro: Math.round(p1.nitro),
            turbosLeft: p1.turbosLeft,
            hits: p1.hits,
            damagedOut: p1.damagedOut,
            powersLeft: p1.powersLeft,
            gear: p1.gear,
            pct: Math.min(100, (p1.dist / cfg.finishDist) * 100),
            offRoad: p1.lane < -0.96 ? -1 : p1.lane > 0.96 ? 1 : 0,
          });
        }
        setStandings(
          sorted.map((r, i) => ({
            id: r.id,
            name: r.name,
            color: r.color,
            pct: Math.min(100, (r.dist / cfg.finishDist) * 100),
            pos: i + 1,
          }))
        );
        setElapsedMs(now - startTimeRef.current);
      }

      if (!finishedRef.current && sorted[0] && sorted[0].dist >= cfg.finishDist) {
        finishedRef.current = true;
        const winRacer = sorted[0];
        const isP1 = winRacer.id === 0;
        const p1Pos = getPos(0);
        setElapsedMs(now - startTimeRef.current);
        setStandings(
          sorted.map((r, i) => ({
            id: r.id,
            name: r.name,
            color: r.color,
            pct: Math.min(100, (r.dist / cfg.finishDist) * 100),
            pos: i + 1,
          }))
        );
        setWinnerInfo({ name: winRacer.name, color: winRacer.color, isP1 });
        setPhase('finished');
        const score = isP1 ? 500 : Math.max(60, (totalRacers - p1Pos + 1) * 45);
        showAppPopup({
          tone: isP1 ? 'victory' : 'defeat',
          badge: `Carrera · ${cfg.label}`,
          title: isP1 ? '¡GANASTE LA CARRERA!' : `Ganó ${winRacer.name}`,
          body: `Tu posición: #${p1Pos} de ${totalRacers} · Puntaje: ${score}`,
        });
        onMatchFinish(isP1 ? 'win' : 'loss', score, mode);
        return;
      }

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, cfg, mode, totalRacers, onMatchFinish, fullscreen]);

  const nudgeSteer = (delta: number) => {
    const r = racersRef.current[0];
    if (!r || phase !== 'racing') return;
    r.steerVel = delta < 0 ? -2.2 : 2.2;
    r.lane = Math.max(-1.55, Math.min(1.55, r.lane + delta * 0.45));
    r.steerDir = delta < 0 ? -1 : 1;
  };

  return (
    <div className={fullscreen ? 'w-full h-full flex flex-col bg-slate-950 px-1 pt-1 pb-0 gap-1 overflow-hidden' : 'space-y-3'}>
      {/* Mode + Grid Size (hidden during active race in fullscreen for maximum track space) */}
      <div className={fullscreen && phase === 'racing' ? 'hidden' : 'flex flex-wrap items-center justify-between gap-2'}>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(MODE_CONFIG) as RaceMode[]).map((key) => {
            const active = mode === key;
            return (
              <button
                key={key}
                type="button"
                disabled={phase === 'racing'}
                onClick={() => setMode(key)}
                className={`min-h-[38px] px-3 py-1 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55 ${
                  active
                    ? 'bg-[#16b84e] text-white border-[#16b84e]'
                    : 'bg-white dark:bg-[#161f27] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {key === 'carros' && <Car className="w-3.5 h-3.5" />}
                {key === 'motos' && <Bike className="w-3.5 h-3.5" />}
                {key === 'bicicleta' && <Bike className="w-3.5 h-3.5" />}
                {key === 'atletismo' && <Footprints className="w-3.5 h-3.5" />}
                <span>{MODE_CONFIG[key].label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#16b84e]" />
            <span>Parrilla:</span>
            <select
              disabled={phase === 'racing'}
              value={totalRacers}
              onChange={(e) => setTotalRacers(Number(e.target.value))}
              className="min-h-[36px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
            >
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n} value={n}>
                  {n} corredores
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => setIsNight((n) => !n)}
            className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
              isNight ? 'bg-indigo-950 border-sky-400 text-sky-200' : 'bg-amber-400/20 border-amber-400 text-amber-300'
            }`}
          >
            {isNight ? '🌙 Noche' : '☀️ Día'}
          </button>

          <button
            type="button"
            onClick={() => setLightsOn((l) => !l)}
            className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
              lightsOn ? 'bg-yellow-400/25 border-yellow-300 text-yellow-200' : 'bg-slate-800 border-slate-600 text-slate-400'
            }`}
          >
            💡 {lightsOn ? 'Luces ON' : 'Luces OFF'}
          </button>

          <div className="flex items-center gap-1" title="Color de tu vehículo">
            {CAR_COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setP1Color(swatch)}
                className={`w-5 h-5 rounded-full border-2 cursor-pointer transition-transform ${
                  p1Color === swatch ? 'border-white scale-115 shadow' : 'border-slate-600/80'
                }`}
                style={{ backgroundColor: swatch }}
                aria-label={`Color ${swatch}`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
              soundOn
                ? 'bg-emerald-500/15 border-[#16b84e] text-[#16b84e]'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500'
            }`}
            title={soundOn ? 'Silenciar motor y música' : 'Activar motor y música'}
          >
            {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{soundOn ? 'Sonido' : 'Mudo'}</span>
          </button>
        </div>
      </div>

      {/* Single Unified Full-Width Track Viewport + Curved Circuit Minimap */}
      <div className={`relative grid grid-cols-[1fr_64px] sm:grid-cols-[1fr_84px] gap-2 ${fullscreen ? 'flex-1 w-full h-full min-h-0' : ''}`}>
        <div className={`relative min-w-0 ${fullscreen ? 'h-full min-h-0' : 'space-y-2'}`}>
          <div className={`rounded-2xl overflow-hidden border-2 border-[#ffd62e] bg-slate-950 shadow-lg ${fullscreen ? 'w-full h-full' : ''}`}>
            <canvas
              ref={canvasRef}
              width={760}
              height={400}
              className={fullscreen ? 'w-full h-full object-fill block' : 'w-full h-64 sm:h-80 md:h-[360px] block'}
            />
            {powerBanner && (
              <div className="absolute top-16 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-rose-600/90 border border-yellow-200 text-white font-display font-black text-xs shadow-lg animate-bounce pointer-events-none">
                {powerBanner}
              </div>
            )}
            {fullscreen && phase === 'racing' && (
              <div className="absolute top-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10">
                <button
                  type="button"
                  onClick={() => setIsNight((n) => !n)}
                  className="px-2 py-0.5 rounded-full bg-black/60 border border-white/35 text-[10px] font-black text-white cursor-pointer"
                >
                  {isNight ? '🌙 Noche' : '☀️ Día'}
                </button>
                <button
                  type="button"
                  onClick={() => setLightsOn((l) => !l)}
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-black cursor-pointer ${
                    lightsOn ? 'bg-yellow-400/80 border-white text-slate-950' : 'bg-black/60 border-white/35 text-slate-300'
                  }`}
                >
                  💡 {lightsOn ? 'ON' : 'OFF'}
                </button>
              </div>
            )}
          </div>

          {/* Smooth Hold-to-Steer + Single Gear + Turbo Bar */}
          <div
            className={
              fullscreen
                ? 'absolute inset-x-3 bottom-3 z-10 flex items-center justify-between gap-2 pointer-events-none'
                : 'flex flex-wrap items-center justify-between gap-2'
            }
          >
            <div className="flex items-center gap-2 pointer-events-auto select-none">
              <button
                type="button"
                disabled={phase !== 'racing'}
                onPointerDown={() => { holdSteerRef.current = -1; }}
                onPointerUp={() => { if (holdSteerRef.current === -1) holdSteerRef.current = 0; }}
                onPointerLeave={() => { if (holdSteerRef.current === -1) holdSteerRef.current = 0; }}
                onPointerCancel={() => { if (holdSteerRef.current === -1) holdSteerRef.current = 0; }}
                className={`min-h-[44px] min-w-[68px] px-4 rounded-xl font-black text-xs cursor-pointer disabled:opacity-40 touch-none ${
                  fullscreen
                    ? 'bg-black/45 hover:bg-black/65 backdrop-blur-xs border border-white/40 text-white'
                    : p1Hud.offRoad === 1
                      ? 'bg-[#ffd62e] text-slate-950 animate-pulse'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white'
                }`}
              >
                ← IZQ
              </button>
              <button
                type="button"
                disabled={phase !== 'racing'}
                onPointerDown={() => { holdSteerRef.current = 1; }}
                onPointerUp={() => { if (holdSteerRef.current === 1) holdSteerRef.current = 0; }}
                onPointerLeave={() => { if (holdSteerRef.current === 1) holdSteerRef.current = 0; }}
                onPointerCancel={() => { if (holdSteerRef.current === 1) holdSteerRef.current = 0; }}
                className={`min-h-[44px] min-w-[68px] px-4 rounded-xl font-black text-xs cursor-pointer disabled:opacity-40 touch-none ${
                  fullscreen
                    ? 'bg-black/45 hover:bg-black/65 backdrop-blur-xs border border-white/40 text-white'
                    : p1Hud.offRoad === -1
                      ? 'bg-[#ffd62e] text-slate-950 animate-pulse'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white'
                }`}
              >
                DER →
              </button>
            </div>

            <div className="flex items-center gap-2 pointer-events-auto select-none">
              <button
                type="button"
                disabled={phase !== 'racing'}
                onClick={cycleGear}
                className={`min-h-[44px] px-4 rounded-xl font-black text-xs shadow cursor-pointer disabled:opacity-40 tabular-nums ${
                  fullscreen
                    ? 'bg-[#ffd62e]/75 hover:bg-[#ffd62e]/95 backdrop-blur-xs border border-white/50 text-slate-950'
                    : 'bg-[#ffd62e] hover:bg-amber-400 text-slate-950'
                }`}
              >
                CAMBIO {p1Hud.gear}ª / 5ª ↑
              </button>

              <button
                type="button"
                onClick={firePower}
                disabled={phase !== 'racing' || p1Hud.damagedOut || p1Hud.powersLeft <= 0}
                className={`min-h-[44px] px-3.5 rounded-xl font-black text-xs inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 tabular-nums ${
                  fullscreen
                    ? 'bg-rose-600/80 hover:bg-rose-500 backdrop-blur-xs border border-white/50 text-white'
                    : 'bg-rose-600 hover:bg-rose-500 text-white'
                }`}
              >
                <span>💥 PODER ({p1Hud.powersLeft})</span>
              </button>

              <button
                type="button"
                onClick={triggerTurbo}
                disabled={phase !== 'racing' || p1Hud.damagedOut || p1Hud.turbosLeft <= 0}
                className={`min-h-[44px] px-4 rounded-xl font-black text-xs inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 tabular-nums ${
                  fullscreen
                    ? 'bg-orange-500/80 hover:bg-orange-500 backdrop-blur-xs border border-white/50 text-white'
                    : 'bg-orange-500 hover:bg-orange-400 text-white'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>TURBO ({p1Hud.turbosLeft}/3)</span>
              </button>
            </div>
          </div>

          {/* Repair / Restart banner when vehicle reaches 5/5 hits */}
          {phase === 'racing' && p1Hud.damagedOut && (
            <div className="mt-2 rounded-xl bg-red-950/90 border-2 border-[#ffd62e] p-2.5 flex flex-wrap items-center justify-between gap-2 text-white">
              <span className="text-xs font-extrabold">
                Vehículo detenido por daño total (5/5 golpes).
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={repairVehicle}
                  className="min-h-[36px] px-3.5 rounded-lg bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-black cursor-pointer"
                >
                  Reparar y seguir
                </button>
                <button
                  type="button"
                  onClick={startRace}
                  className="min-h-[36px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                >
                  Reiniciar
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Curved Circuit Map */}
        <div className="rounded-2xl bg-slate-950 border-2 border-slate-700 p-1.5 flex flex-col items-center justify-between text-white select-none">
          <span className="text-[9px] font-black text-[#ffd62e] tracking-tight">META</span>
          <div className="relative flex-1 w-full my-1">
            <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="none">
              <polyline
                points={MINIMAP_PATH}
                fill="none"
                stroke="#334155"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <polyline
                points={MINIMAP_PATH}
                fill="none"
                stroke="#94a3b8"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
            </svg>
            {standings.map((r) => {
              const pt = getMinimapPoint(r.pct);
              return (
                <div
                  key={r.id}
                  title={`${r.pos}° ${r.name}`}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full border border-white flex items-center justify-center text-[9px] font-black shadow-md transition-all duration-100"
                  style={{
                    left: `${pt.x}%`,
                    top: `${pt.y}%`,
                    backgroundColor: r.color,
                    color: r.color === '#ffd62e' || r.color === '#e2e8f0' ? '#0f172a' : '#ffffff',
                  }}
                >
                  {r.pos}
                </div>
              );
            })}
          </div>
          <span className="text-[9px] font-mono text-emerald-400 tabular-nums">
            {(elapsedMs / 1000).toFixed(0)}s
          </span>
        </div>

        {/* Menu / Finished Overlay */}
        {phase !== 'racing' && (
          <div className="absolute inset-0 rounded-2xl bg-black/78 backdrop-blur-xs flex flex-col items-center justify-center text-center p-5 gap-3 text-white z-20">
            {phase === 'finished' && winnerInfo ? (
              <>
                <Trophy className="w-11 h-11 text-[#ffd62e]" />
                <h3 className="font-display text-2xl font-extrabold">
                  {winnerInfo.isP1 ? '¡GANASTE LA CARRERA!' : `Ganó ${winnerInfo.name}`}
                </h3>
                <p className="text-xs text-slate-200">
                  Tiempo: {(elapsedMs / 1000).toFixed(1)}s · {totalRacers} corredores en pista
                </p>
                <div className="flex flex-wrap justify-center gap-1.5 max-w-md text-[10px]">
                  {standings.slice(0, 6).map((s) => (
                    <span
                      key={s.id}
                      className="px-2 py-0.5 rounded-full font-bold bg-white/15 border border-white/20"
                    >
                      {s.pos}° {s.name}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={startRace}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#16b84e] font-black text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" /> Correr revancha
                </button>
              </>
            ) : (
              <>
                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#ffd62e]">
                  Velocidad al vértice · {cfg.label}
                </h3>
                <p className="text-xs text-slate-200 max-w-md">
                  Pantalla única fluida. Mantén presionado <b>← / →</b> (o teclas <b>A / D</b>) para conducir, sube marchas con <b>CAMBIO</b> y activa <b>TURBO</b> para rebasar a los rivales.
                </p>
                <button
                  type="button"
                  onClick={startRace}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] font-black text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Arrancar carrera</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Unified Retro Gamepad Controller */}
      <RetroGamepad
        fullscreen={fullscreen}
        paused={isPaused}
        centerLabel={isPaused ? 'EN PAUSA' : `${p1Hud.gear}ª · ${p1Hud.nitro}% NITRO`}
        onStart={() => {
          if (phase === 'racing' && isPaused) {
            setIsPaused(false);
          } else if (phase !== 'racing') {
            startRace();
          } else {
            startRace();
          }
        }}
        onPause={() => {
          if (phase === 'racing') {
            setIsPaused((v) => !v);
          }
        }}
        dpadLabels={{ up: 'Subir cambio', down: 'Frenar', left: 'Izquierda', right: 'Derecha' }}
        onDirectionPress={(dir) => {
          if (phase !== 'racing') return;
          if (dir === 'left') nudgeSteer(-0.32);
          if (dir === 'right') nudgeSteer(0.32);
          if (dir === 'up') cycleGear();
          if (dir === 'down') {
            holdBrakeRef.current = true;
            window.setTimeout(() => { holdBrakeRef.current = false; }, 180);
          }
        }}
        actions={[
          {
            id: 'left',
            label: 'Izq',
            disabled: phase !== 'racing',
            colorClass: fullscreen
              ? 'bg-slate-700/60 hover:bg-slate-600/85 border-white/60 text-white'
              : 'bg-slate-700 hover:bg-slate-600 border-slate-400 text-white',
            onPress: () => nudgeSteer(-0.36),
          },
          {
            id: 'right',
            label: 'Der',
            disabled: phase !== 'racing',
            colorClass: fullscreen
              ? 'bg-slate-700/60 hover:bg-slate-600/85 border-white/60 text-white'
              : 'bg-slate-700 hover:bg-slate-600 border-slate-400 text-white',
            onPress: () => nudgeSteer(0.36),
          },
          {
            id: 'gear',
            label: 'Cambio',
            sublabel: `${p1Hud.gear}ª/5ª`,
            disabled: phase !== 'racing',
            colorClass: fullscreen
              ? 'bg-sky-600/60 hover:bg-sky-500/85 border-sky-200/80 text-white'
              : 'bg-sky-600 hover:bg-sky-500 border-sky-200 text-white',
            onPress: cycleGear,
          },
          {
            id: 'turbo',
            label: 'Turbo',
            sublabel: `${p1Hud.turbosLeft}/3`,
            icon: <Zap className="w-3.5 h-3.5" />,
            disabled: phase !== 'racing' || p1Hud.damagedOut || p1Hud.turbosLeft <= 0,
            colorClass: fullscreen
              ? 'bg-orange-600/60 hover:bg-orange-500/85 border-orange-200/80 text-white'
              : 'bg-orange-500 hover:bg-orange-400 border-orange-200 text-white',
            onPress: triggerTurbo,
          },
          {
            id: 'start',
            label: phase === 'racing' ? (soundOn ? 'Sonido' : 'Mudo') : 'Arrancar',
            icon: phase === 'racing' ? (soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />) : <Play className="w-3.5 h-3.5" />,
            colorClass: fullscreen
              ? 'bg-[#ffd62e]/60 hover:bg-[#ffd62e]/90 border-white text-slate-950'
              : 'bg-[#ffd62e] hover:bg-amber-400 border-white text-slate-950',
            onPress: phase === 'racing' ? () => setSoundOn((s) => !s) : startRace,
          },
        ]}
      />
    </div>
  );
};
