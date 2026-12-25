import React, { useEffect, useRef, useState } from 'react';
import { Bike, Car, Footprints, Play, RotateCcw, Trophy, Users, Volume2, VolumeX, Zap } from 'lucide-react';
import { RetroGamepad } from './RetroGamepad';

export type RaceMode = 'carros' | 'motos' | 'bicicleta' | 'atletismo';
type MatchType = 'split_1v1' | 'cpu';

interface RacingGameCanvasProps {
  onMatchFinish: (result: 'win' | 'loss', score: number, mode: RaceMode) => void;
  muted?: boolean;
  fullscreen?: boolean;
}

const MODE_CONFIG: Record<
  RaceMode,
  { label: string; finishDist: number; cruiseSpeed: number; boostSpeed: number; topKmh: number }
> = {
  carros: { label: 'Carros', finishDist: 10800, cruiseSpeed: 280, boostSpeed: 435, topKmh: 435 },
  motos: { label: 'Motos', finishDist: 9400, cruiseSpeed: 255, boostSpeed: 390, topKmh: 390 },
  bicicleta: { label: 'Bicicleta', finishDist: 6200, cruiseSpeed: 158, boostSpeed: 242, topKmh: 145 },
  atletismo: { label: 'Atletismo', finishDist: 4600, cruiseSpeed: 128, boostSpeed: 196, topKmh: 62 },
};

const GEAR_FACTORS = [0.54, 0.80, 1.10, 1.42, 1.76];

const RACER_COLORS = [
  '#ffd62e', // P1 Red
  '#0ea5e9', // P2 Sky
  '#16b84e',
  '#ffd62e',
  '#f97316',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
  '#d97706',
  '#e2e8f0',
];

const RACER_NAMES = [
  'P1',
  'P2',
  'Nariño',
  'Galeras',
  'Cali',
  'Paisa',
  'Rolo',
  'Pastuso',
  'Vértice',
  'Relámpago',
];

interface RacerState {
  id: number;
  name: string;
  color: string;
  dist: number;
  lane: number; // -1.55 .. 1.55 (|lane| > 0.95 is off-road grass / posts!)
  speed: number;
  gear: number; // 1..5
  nitro: number;
  boostTimer: number;
  crashTimer: number;
  blockedByPost: boolean;
  isHuman: boolean;
  aiTargetLane: number;
  aiBaseFactor: number;
  steerDir: number; // -1 left, 0 straight, 1 right
}

function getTrackCurve(z: number): number {
  return (
    Math.sin(z * 0.0024) * 0.85 +
    Math.cos(z * 0.0056) * 0.4 +
    Math.sin(z * 0.001) * 0.32
  );
}

function getMinimapPoint(pct: number): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(100, pct)) / 100;
  const x = 50 + Math.sin(clamped * Math.PI * 3.8) * 28 + Math.cos(clamped * Math.PI * 2.1) * 8;
  const y = 92 - clamped * 84;
  return { x, y };
}

export const RacingGameCanvas: React.FC<RacingGameCanvasProps> = ({
  onMatchFinish,
  muted = false,
  fullscreen = false,
}) => {
  const [mode, setMode] = useState<RaceMode>('carros');
  const [matchType, setMatchType] = useState<MatchType>('split_1v1');
  const [totalRacers, setTotalRacers] = useState<number>(6);
  const [phase, setPhase] = useState<'menu' | 'racing' | 'finished'>('menu');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [standings, setStandings] = useState<Array<{ id: number; name: string; color: string; pct: number; pos: number }>>([]);
  const [p1Hud, setP1Hud] = useState({ pos: 1, kmh: 0, nitro: 100, gear: 1, pct: 0, offRoad: 0 });
  const [p2Hud, setP2Hud] = useState({ pos: 2, kmh: 0, nitro: 100, gear: 1, pct: 0, offRoad: 0 });
  const [winnerInfo, setWinnerInfo] = useState<{ name: string; color: string; isP1: boolean } | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const effectiveSoundOn = soundOn && !muted;

  const canvas1Ref = useRef<HTMLCanvasElement | null>(null);
  const canvas2Ref = useRef<HTMLCanvasElement | null>(null);

  const racersRef = useRef<RacerState[]>([]);
  const keysRef = useRef<Record<string, boolean>>({});
  const startTimeRef = useRef(0);
  const finishedRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const engineOscRef = useRef<OscillatorNode | null>(null);
  const engineGainRef = useRef<GainNode | null>(null);
  const melodyTimerRef = useRef<number | null>(null);

  const cfg = MODE_CONFIG[mode];

  function isHumanRacer(idx: number, mt: MatchType): boolean {
    return idx === 0 || (idx === 1 && mt === 'split_1v1');
  }

  const initRacers = () => {
    const list: RacerState[] = [];
    for (let i = 0; i < totalRacers; i += 1) {
      const isP1 = i === 0;
      const isP2 = i === 1 && matchType === 'split_1v1';
      list.push({
        id: i,
        name: i === 1 && matchType === 'cpu' ? 'CPU 2' : RACER_NAMES[i] || `R${i + 1}`,
        color: RACER_COLORS[i % RACER_COLORS.length],
        dist: (totalRacers - i) * 9,
        lane: i % 2 === 0 ? -0.35 : 0.35,
        speed: cfg.cruiseSpeed * 0.45,
        gear: isHumanRacer(i, matchType) ? 1 : 3,
        nitro: 100,
        boostTimer: 0,
        crashTimer: 0,
        blockedByPost: false,
        isHuman: isP1 || isP2,
        aiTargetLane: (Math.random() - 0.5) * 1.15,
        aiBaseFactor: 0.84 + Math.random() * 0.34,
        steerDir: 0,
      });
    }
    racersRef.current = list;
  };

  const startRace = () => {
    initRacers();
    startTimeRef.current = performance.now();
    finishedRef.current = false;
    setWinnerInfo(null);
    setElapsedMs(0);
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

  // Start continuous engine hum + upbeat 16-bit Top Gear style melody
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

      // Engine hum oscillator
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = mode === 'carros' ? 'sawtooth' : mode === 'motos' ? 'square' : 'triangle';
      osc.frequency.value = mode === 'carros' ? 75 : mode === 'motos' ? 98 : 65;
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      gain.gain.value = mode === 'atletismo' || mode === 'bicicleta' ? 0.015 : 0.042;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      engineOscRef.current = osc;
      engineGainRef.current = gain;

      // Retro arcade racing melody loop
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
        nGain.gain.setValueAtTime(0.032, audioCtxRef.current.currentTime);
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

  const setGear = (idx: number, nextGear: number) => {
    const r = racersRef.current[idx];
    if (!r) return;
    const clamped = Math.max(1, Math.min(5, nextGear));
    if (clamped > r.gear) {
      r.speed = Math.min(cfg.boostSpeed, r.speed * 1.09 + 14);
    }
    r.gear = clamped;
  };

  // Single sequential gear button: 1ª -> 2ª -> 3ª -> 4ª -> 5ª -> 1ª
  const cycleGear = (idx: number) => {
    const r = racersRef.current[idx];
    if (!r || phase !== 'racing') return;
    const next = r.gear >= 5 ? 1 : r.gear + 1;
    if (next > r.gear) {
      r.speed = Math.min(cfg.boostSpeed, r.speed * 1.09 + 14);
    }
    r.gear = next;
  };

  const triggerTurbo = (idx: number) => {
    const r = racersRef.current[idx];
    if (!r || phase !== 'racing' || r.nitro < 25 || r.boostTimer > 0) return;
    r.nitro = Math.max(0, r.nitro - 26);
    r.boostTimer = 2100;
    r.speed = Math.min(cfg.boostSpeed * 1.12, r.speed + 78);
  };

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current[k] = true;
      if (phase === 'racing') {
        if (k === 'w' || k === ' ') {
          e.preventDefault();
          triggerTurbo(0);
        }
        if (k === 'e') cycleGear(0);
        if (k === 'q') setGear(0, (racersRef.current[0]?.gear || 1) - 1);
        if (k === 'arrowup' && matchType === 'split_1v1') {
          e.preventDefault();
          triggerTurbo(1);
        }
        if (k === 'arrowup' && matchType === 'cpu') {
          e.preventDefault();
          triggerTurbo(0);
        }
        if (['1', '2', '3', '4', '5'].includes(k)) {
          setGear(0, Number(k));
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

  // Render one detailed SNES Top Gear viewport
  const drawViewport = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    viewer: RacerState,
    allRacers: RacerState[],
    position: number,
    finishDist: number,
    raceMode: RaceMode,
    nowMs: number
  ) => {
    const horizonY = h * 0.39;
    const curve = getTrackCurve(viewer.dist);

    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, '#0b1024');
    sky.addColorStop(0.55, '#1e3a8a');
    sky.addColorStop(1, '#ffd62e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizonY);

    // Sun glow
    ctx.fillStyle = 'rgba(253, 224, 71, 0.32)';
    ctx.beginPath();
    ctx.arc(w * 0.5 - curve * 40, horizonY - 12, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(w * 0.5 - curve * 40, horizonY - 12, 18, 0, Math.PI * 2);
    ctx.fill();

    // Distant Andes mountains silhouette
    ctx.fillStyle = '#0c3b2a';
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    for (let x = 0; x <= w; x += 22) {
      const shift = curve * 60;
      const peak = Math.sin((x + shift) * 0.022) * 18 + Math.cos((x + shift) * 0.05) * 9;
      ctx.lineTo(x, horizonY - 10 - Math.abs(peak));
    }
    ctx.lineTo(w, horizonY);
    ctx.closePath();
    ctx.fill();

    // Draw perspective road strips + roadside posts
    const roadH = h - horizonY;
    const stripes = 50;
    for (let i = 0; i < stripes; i += 1) {
      const t0 = i / stripes;
      const t1 = (i + 1) / stripes;
      const y0 = horizonY + Math.pow(t0, 1.8) * roadH;
      const y1 = horizonY + Math.pow(t1, 1.8) * roadH;
      const zWorld = viewer.dist + (1 - t0) * 165;
      const stripeAlt = Math.floor(zWorld / 14) % 2 === 0;

      // Grass shoulders
      ctx.fillStyle = stripeAlt ? '#15803d' : '#16a34a';
      ctx.fillRect(0, y0, w, y1 - y0 + 1);

      const centerOffset =
        curve * Math.pow(1 - t0, 1.6) * (w * 0.44) - viewer.lane * t0 * (w * 0.34);
      const halfRoad = (0.055 + t0 * 0.41) * w;
      const cx = w / 2 + centerOffset;

      // Rumble strips
      const rumbleW = halfRoad * 1.12;
      ctx.fillStyle = stripeAlt ? '#ffd62e' : '#f8fafc';
      ctx.fillRect(cx - rumbleW, y0, rumbleW * 2, y1 - y0 + 1);

      // Asphalt surface
      const isFinishLine = finishDist - zWorld < 24 && finishDist - zWorld > -12;
      if (isFinishLine) {
        ctx.fillStyle = stripeAlt ? '#ffffff' : '#111827';
      } else {
        ctx.fillStyle = stripeAlt ? '#293548' : '#3d4c63';
      }
      ctx.fillRect(cx - halfRoad, y0, halfRoad * 2, y1 - y0 + 1);

      // Center dashed lane divider
      if (stripeAlt && !isFinishLine) {
        ctx.fillStyle = '#fca5a5';
        const dashW = Math.max(2, halfRoad * 0.036);
        ctx.fillRect(cx - dashW / 2, y0, dashW, y1 - y0 + 1);
      }

      // Outer edge crisp white lines
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      const edgeW = Math.max(1, halfRoad * 0.025);
      ctx.fillRect(cx - halfRoad + 2, y0, edgeW, y1 - y0 + 1);
      ctx.fillRect(cx + halfRoad - edgeW - 2, y0, edgeW, y1 - y0 + 1);

      // Blocking roadside posts/bollards on both shoulders!
      if (Math.floor(zWorld / 28) !== Math.floor((zWorld - 3.6) / 28)) {
        const postScale = 0.25 + t0 * 0.95;
        const postH = 26 * postScale;
        const postW = 6 * postScale;
        const offsetFromEdge = halfRoad * 1.24;
        [-1, 1].forEach((side) => {
          const px = cx + side * offsetFromEdge;
          // shadow
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(px - postW * 0.8, y0 - 2, postW * 1.8, 3);
          // wood/steel post
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(px - postW / 2, y0 - postH, postW, postH);
          // red reflector stripe
          ctx.fillStyle = '#ffd62e';
          ctx.fillRect(px - postW / 2, y0 - postH + postH * 0.14, postW, postH * 0.22);
          // yellow cap
          ctx.fillStyle = '#ffd62e';
          ctx.fillRect(px - postW / 2 - 1, y0 - postH - 2, postW + 2, 3 * postScale);
        });
      }
    }

    // Visible rival vehicles sorted far-to-near (slightly smaller crisp scale)
    const rivals = allRacers
      .filter((r) => r.id !== viewer.id)
      .map((r) => ({ r, dz: r.dist - viewer.dist }))
      .filter((item) => item.dz > 3 && item.dz < 185)
      .sort((a, b) => b.dz - a.dz);

    rivals.forEach(({ r, dz }) => {
      const p = 1 - dz / 185;
      const y = horizonY + Math.pow(p, 1.82) * roadH;
      const centerOffset =
        curve * Math.pow(1 - p, 1.6) * (w * 0.44) - viewer.lane * p * (w * 0.34);
      const halfRoad = (0.055 + p * 0.41) * w;
      const sx = w / 2 + centerOffset + r.lane * halfRoad * 0.85;
      const scale = 0.22 + p * 0.62;
      drawDetailedSprite(ctx, sx, y, scale, r.color, raceMode, r.boostTimer > 0, r.name, r.steerDir, nowMs, r.crashTimer > 0);
    });

    // Player's own vehicle (smaller crisp SNES size)
    drawDetailedSprite(
      ctx,
      w / 2,
      h - 10,
      0.86,
      viewer.color,
      raceMode,
      viewer.boostTimer > 0,
      viewer.name,
      viewer.steerDir,
      nowMs,
      viewer.crashTimer > 0
    );

    // Off-road flashing directional arrow warning!
    if (Math.abs(viewer.lane) > 0.94) {
      const blink = Math.floor(nowMs / 180) % 2 === 0;
      const arrowLabel = viewer.lane < 0 ? 'VOLVER →' : '← VOLVER';
      ctx.save();
      ctx.fillStyle = blink ? 'rgba(239,51,64,0.92)' : 'rgba(239, 51, 64,0.92)';
      ctx.fillRect(w / 2 - 74, horizonY + 12, 148, 28);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(w / 2 - 74, horizonY + 12, 148, 28);
      ctx.fillStyle = blink ? '#ffffff' : '#0f172a';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(viewer.blockedByPost ? `POSTE · ${arrowLabel}` : arrowLabel, w / 2, horizonY + 30);
      ctx.restore();
    }

    // Collision flash badge
    if (viewer.crashTimer > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(239, 51, 64, 0.85)';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('¡CHOQUE!', w / 2, h - 60);
      ctx.restore();
    }

    // Top Gear SNES position badge + speed & GEAR HUD
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.fillRect(8, 8, 92, 26);
    ctx.strokeStyle = '#ffd62e';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(8, 8, 92, 26);
    ctx.fillStyle = '#ffd62e';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`POS ${position}°/${allRacers.length}`, 13, 25);

    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.fillRect(w - 130, 8, 122, 26);
    ctx.strokeStyle = viewer.boostTimer > 0 ? '#ffd62e' : '#38bdf8';
    ctx.strokeRect(w - 130, 8, 122, 26);
    ctx.fillStyle = viewer.boostTimer > 0 ? '#ffd62e' : '#38bdf8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`${Math.round(viewer.speed)} km/h · ${viewer.gear}ª`, w - 123, 25);
  };

  // Detailed SNES 2D animated sprites for all 4 modes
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

    // Subtle steering tilt
    if (steerDir !== 0 && raceMode !== 'carros') {
      ctx.rotate(steerDir * 0.14);
    }

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(0, 0, raceMode === 'carros' ? 28 : 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (raceMode === 'carros') {
      // Wide rear tires
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-26, -14, 11, 14);
      ctx.fillRect(15, -14, 11, 14);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-25, -12, 9, 4);
      ctx.fillRect(16, -12, 9, 4);

      // Exhaust pipes
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-13, -7, 5, 4);
      ctx.fillRect(8, -7, 5, 4);

      // Lower bumper + body chassis
      ctx.fillStyle = '#111827';
      ctx.fillRect(-23, -12, 46, 5);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-24, -12);
      ctx.lineTo(-22, -26);
      ctx.lineTo(22, -26);
      ctx.lineTo(24, -12);
      ctx.closePath();
      ctx.fill();

      // Rear reflective strip + brake lights
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(-21, -22, 42, 6);
      ctx.fillStyle = '#ff2a2a';
      ctx.fillRect(-20, -21, 9, 4);
      ctx.fillRect(11, -21, 9, 4);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-10, -21, 4, 4);
      ctx.fillRect(6, -21, 4, 4);

      // Cabin & sloped rear windshield
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-17, -26);
      ctx.lineTo(-12, -37);
      ctx.lineTo(12, -37);
      ctx.lineTo(17, -26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(-14, -27);
      ctx.lineTo(-10, -35);
      ctx.lineTo(10, -35);
      ctx.lineTo(14, -27);
      ctx.closePath();
      ctx.fill();
      // Roof highlight
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(-9, -36, 18, 2);

      // Rear spoiler wing
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-20, -32, 4, 7);
      ctx.fillRect(16, -32, 4, 7);
      ctx.fillStyle = color;
      ctx.fillRect(-25, -34, 50, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-23, -34, 46, 1.5);
    } else if (raceMode === 'motos') {
      // Wide sportbike rear tire
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-6, -18, 12, 18);
      // Exhaust pipe
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(6, -15, 5, 10);
      // Tail fairing
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-11, -16);
      ctx.lineTo(-7, -30);
      ctx.lineTo(7, -30);
      ctx.lineTo(11, -16);
      ctx.closePath();
      ctx.fill();
      // Taillight
      ctx.fillStyle = '#ff2a2a';
      ctx.fillRect(-6, -24, 12, 3);
      // Rider shoulders & leather suit
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.ellipse(0, -35, 11, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      // Rider colored jacket stripe
      ctx.fillStyle = color;
      ctx.fillRect(-4, -43, 8, 14);
      // Full-face helmet + glossy highlight
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, -47, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-5, -49, 10, 3);
    } else if (raceMode === 'bicicleta') {
      const pedal = Math.sin(nowMs * 0.018);
      // Spoked rear wheel
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-2.5, -20, 5, 20);
      // Pedaling legs
      ctx.fillStyle = '#fecaca';
      ctx.fillRect(-9, -21 + pedal * 4, 4, 10);
      ctx.fillRect(5, -21 - pedal * 4, 4, 10);
      // Frame & saddle
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-8, -24, 16, 3);
      // Cyclist jersey
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, -33, 9, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-9, -34, 18, 2.5);
      // Aero helmet
      ctx.fillStyle = '#ffd62e';
      ctx.beginPath();
      ctx.arc(0, -45, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-3, -49, 6, 2);
    } else {
      // Atletismo runner with animated stride
      const stride = Math.sin(nowMs * 0.02);
      // Shoes & legs
      ctx.fillStyle = '#fecaca';
      ctx.fillRect(-7, -16 + stride * 5, 5, 13);
      ctx.fillRect(2, -16 - stride * 5, 5, 13);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-8, -4 + stride * 5, 7, 4);
      ctx.fillRect(1, -4 - stride * 5, 7, 4);
      // Shorts
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-9, -21, 18, 7);
      // Jersey tank top
      ctx.fillStyle = color;
      ctx.fillRect(-9, -36, 18, 16);
      // Swinging arms
      ctx.fillStyle = '#fecaca';
      ctx.fillRect(-13, -34 - stride * 4, 4, 12);
      ctx.fillRect(9, -34 + stride * 4, 4, 12);
      // Head & headband
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(0, -43, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd62e';
      ctx.fillRect(-7, -46, 14, 2.8);
    }

    // Turbo flames
    if (boosting) {
      ctx.fillStyle = '#ffd62e';
      ctx.beginPath();
      ctx.moveTo(-11, -4);
      ctx.lineTo(-7, 13);
      ctx.lineTo(-3, -4);
      ctx.moveTo(3, -4);
      ctx.lineTo(7, 13);
      ctx.lineTo(11, -4);
      ctx.fill();
      ctx.fillStyle = '#ffd62e';
      ctx.beginPath();
      ctx.moveTo(-9, -4);
      ctx.lineTo(-7, 7);
      ctx.lineTo(-5, -4);
      ctx.moveTo(5, -4);
      ctx.lineTo(7, 7);
      ctx.lineTo(9, -4);
      ctx.fill();
    }

    // Collision sparks
    if (crashed) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      for (let s = 0; s < 6; s += 1) {
        const ang = (s / 6) * Math.PI * 2 + nowMs * 0.02;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 8, -20 + Math.sin(ang) * 8);
        ctx.lineTo(Math.cos(ang) * 20, -20 + Math.sin(ang) * 20);
        ctx.stroke();
      }
    }

    if (scale < 0.84) {
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(-18, -58, 36, 12);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label.slice(0, 6), 0, -49);
      ctx.textAlign = 'left';
    }

    ctx.restore();
  };

  useEffect(() => {
    if (phase !== 'racing') return;
    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.033, Math.max(0.008, (now - last) / 1000));
      last = now;
      const list = racersRef.current;

      list.forEach((r, idx) => {
        if (r.boostTimer > 0) r.boostTimer = Math.max(0, r.boostTimer - dt * 1000);
        if (r.crashTimer > 0) r.crashTimer = Math.max(0, r.crashTimer - dt * 1000);
        r.nitro = Math.min(100, r.nitro + dt * 9.5);
        r.blockedByPost = false;

        const gearMult = GEAR_FACTORS[Math.max(0, Math.min(4, r.gear - 1))];
        const baseTarget = r.isHuman
          ? cfg.cruiseSpeed * gearMult
          : cfg.cruiseSpeed * r.aiBaseFactor;
        const targetTop = r.boostTimer > 0 ? Math.max(cfg.boostSpeed, baseTarget * 1.28) : baseTarget;

        if (r.isHuman) {
          const leftKey =
            idx === 0
              ? keysRef.current['a'] || (matchType === 'cpu' && keysRef.current['arrowleft'])
              : keysRef.current['arrowleft'];
          const rightKey =
            idx === 0
              ? keysRef.current['d'] || (matchType === 'cpu' && keysRef.current['arrowright'])
              : keysRef.current['arrowright'];

          r.steerDir = leftKey ? -1 : rightKey ? 1 : 0;
          if (leftKey) r.lane = Math.max(-1.55, r.lane - dt * 1.95);
          if (rightKey) r.lane = Math.min(1.55, r.lane + dt * 1.95);
          const curvePull = getTrackCurve(r.dist) * 0.16;
          r.lane = Math.max(-1.55, Math.min(1.55, r.lane - curvePull * dt));

          // Off-road grass penalty & blocking roadside posts!
          const absLane = Math.abs(r.lane);
          let surfaceMult = 1;
          if (absLane > 0.94) {
            surfaceMult = 0.42;
          }
          if (absLane > 1.15) {
            // Hitting roadside posts blocks forward motion strongly until you steer back onto road
            r.blockedByPost = true;
            surfaceMult = 0.14;
            r.speed = Math.min(r.speed, cfg.cruiseSpeed * 0.2);
          }

          r.speed += (targetTop * surfaceMult - r.speed) * Math.min(1, dt * 4.8);
        } else {
          if (Math.random() < dt * 0.65) {
            r.aiTargetLane = (Math.random() - 0.5) * 1.2;
          }
          const prevLane = r.lane;
          r.lane += (r.aiTargetLane - r.lane) * Math.min(1, dt * 1.6);
          r.steerDir = Math.abs(r.lane - prevLane) > 0.004 ? (r.lane > prevLane ? 1 : -1) : 0;
          const rubberBand = Math.sin(now * 0.0009 + idx) * 12;
          r.speed += (targetTop + rubberBand - r.speed) * Math.min(1, dt * 3.2);
        }

        // Crash slowdown
        const effectiveSpeed = r.crashTimer > 0 ? r.speed * 0.58 : r.speed;
        r.dist += effectiveSpeed * dt * 1.12;
      });

      // Modulate engine hum pitch live from P1 speed & gear
      const lead = list[0];
      if (lead && engineOscRef.current && audioCtxRef.current) {
        const baseFreq = mode === 'carros' ? 68 : mode === 'motos' ? 92 : 58;
        const targetHz = baseFreq + (lead.speed / Math.max(1, cfg.topKmh)) * 185 + lead.gear * 14 + (lead.boostTimer > 0 ? 48 : 0);
        engineOscRef.current.frequency.setTargetAtTime(targetHz, audioCtxRef.current.currentTime, 0.06);
      }

      // Vehicle-to-vehicle collisions for ALL race modes
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
          const a = list[i];
          const b = list[j];
          const dz = Math.abs(a.dist - b.dist);
          const dl = Math.abs(a.lane - b.lane);
          if (dz < 11 && dl < 0.25) {
            const push = a.lane <= b.lane ? -0.14 : 0.14;
            a.lane = Math.max(-1.45, Math.min(1.45, a.lane + push));
            b.lane = Math.max(-1.45, Math.min(1.45, b.lane - push));
            a.speed *= 0.72;
            b.speed *= 0.72;
            a.crashTimer = 420;
            b.crashTimer = 420;
          }
        }
      }

      const sorted = [...list].sort((a, b) => b.dist - a.dist);
      const getPos = (id: number) => sorted.findIndex((x) => x.id === id) + 1;

      const p1 = list[0];
      const p2 = list[1];
      if (p1 && canvas1Ref.current) {
        const ctx1 = canvas1Ref.current.getContext('2d');
        if (ctx1) {
          drawViewport(ctx1, canvas1Ref.current.width, canvas1Ref.current.height, p1, list, getPos(0), cfg.finishDist, mode, now);
        }
        setP1Hud({
          pos: getPos(0),
          kmh: Math.round(p1.speed),
          nitro: Math.round(p1.nitro),
          gear: p1.gear,
          pct: Math.min(100, (p1.dist / cfg.finishDist) * 100),
          offRoad: p1.lane < -0.94 ? -1 : p1.lane > 0.94 ? 1 : 0,
        });
      }
      if (p2 && canvas2Ref.current) {
        const ctx2 = canvas2Ref.current.getContext('2d');
        if (ctx2) {
          drawViewport(ctx2, canvas2Ref.current.width, canvas2Ref.current.height, p2, list, getPos(1), cfg.finishDist, mode, now);
        }
        setP2Hud({
          pos: getPos(1),
          kmh: Math.round(p2.speed),
          nitro: Math.round(p2.nitro),
          gear: p2.gear,
          pct: Math.min(100, (p2.dist / cfg.finishDist) * 100),
          offRoad: p2.lane < -0.94 ? -1 : p2.lane > 0.94 ? 1 : 0,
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

      if (!finishedRef.current && sorted[0] && sorted[0].dist >= cfg.finishDist) {
        finishedRef.current = true;
        const winRacer = sorted[0];
        const isP1 = winRacer.id === 0;
        const p1Pos = getPos(0);
        setWinnerInfo({ name: winRacer.name, color: winRacer.color, isP1 });
        setPhase('finished');
        const score = isP1 ? 500 : Math.max(60, (totalRacers - p1Pos + 1) * 45);
        onMatchFinish(isP1 ? 'win' : 'loss', score, mode);
        return;
      }

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, cfg, mode, matchType, totalRacers, onMatchFinish]);

  const steerButton = (idx: number, delta: number) => {
    const r = racersRef.current[idx];
    if (!r || phase !== 'racing') return;
    r.lane = Math.max(-1.55, Math.min(1.55, r.lane + delta));
    r.steerDir = delta < 0 ? -1 : 1;
  };

  const minimapPath = Array.from({ length: 40 }, (_, i) => {
    const p = getMinimapPoint((i / 39) * 100);
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  }).join(' ');

  return (
    <div className={fullscreen ? 'w-full h-full flex flex-col bg-slate-950 p-1.5 gap-1.5 overflow-hidden' : 'space-y-3'}>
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
            disabled={phase === 'racing'}
            onClick={() => setMatchType((m) => (m === 'split_1v1' ? 'cpu' : 'split_1v1'))}
            className={`min-h-[36px] px-3 rounded-lg text-[11px] font-extrabold cursor-pointer ${
              matchType === 'split_1v1'
                ? 'bg-[#ffd62e] text-slate-950'
                : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
            }`}
          >
            {matchType === 'split_1v1' ? 'Pantalla dividida 1v1' : '1 jugador vs Bots'}
          </button>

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

      {/* Main Top Gear Split-Screen + Curved Circuit Minimap */}
      <div className={`relative grid grid-cols-[1fr_68px] sm:grid-cols-[1fr_92px] gap-2 ${fullscreen ? 'flex-1 w-full h-full min-h-0' : ''}`}>
        <div className={`min-w-0 ${fullscreen ? 'flex flex-col gap-1.5 h-full min-h-0' : 'space-y-2'}`}>
          {/* P1 Viewport */}
          <div className={`relative ${fullscreen ? 'flex-1 min-h-0' : 'space-y-1'}`}>
            <div className={`rounded-2xl overflow-hidden border-2 border-[#ffd62e] bg-slate-950 shadow-md ${fullscreen ? 'w-full h-full' : ''}`}>
              <canvas ref={canvas1Ref} width={540} height={190} className={fullscreen ? 'w-full h-full object-fill block' : 'w-full h-40 sm:h-48 block'} />
            </div>
            {/* P1 Controls: Steer + ONE Gear Cycle Button + TURBO */}
            <div className={fullscreen ? 'absolute inset-x-2 bottom-2 z-10 flex items-center justify-between gap-1.5 pointer-events-none' : 'flex flex-wrap items-center justify-between gap-1.5'}>
              <div className="flex items-center gap-1.5 pointer-events-auto">
                <button
                  type="button"
                  onClick={() => steerButton(0, -0.3)}
                  disabled={phase !== 'racing'}
                  className={`min-h-[38px] px-3.5 rounded-lg font-black text-xs cursor-pointer disabled:opacity-40 ${
                    fullscreen
                      ? 'bg-black/30 hover:bg-black/50 backdrop-blur-xs border border-white/40 text-white'
                      : p1Hud.offRoad === 1
                        ? 'bg-[#ffd62e] text-slate-950 animate-pulse'
                        : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                >
                  ← (A)
                </button>
                <button
                  type="button"
                  onClick={() => steerButton(0, 0.3)}
                  disabled={phase !== 'racing'}
                  className={`min-h-[38px] px-3.5 rounded-lg font-black text-xs cursor-pointer disabled:opacity-40 ${
                    fullscreen
                      ? 'bg-black/30 hover:bg-black/50 backdrop-blur-xs border border-white/40 text-white'
                      : p1Hud.offRoad === -1
                        ? 'bg-[#ffd62e] text-slate-950 animate-pulse'
                        : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                >
                  (D) →
                </button>
              </div>

              <div className="flex items-center gap-1.5 pointer-events-auto">
                <button
                  type="button"
                  disabled={phase !== 'racing'}
                  onClick={() => cycleGear(0)}
                  className={`min-h-[38px] px-3.5 rounded-lg font-black text-xs shadow cursor-pointer disabled:opacity-40 tabular-nums ${
                    fullscreen
                      ? 'bg-[#ffd62e]/45 hover:bg-[#ffd62e]/70 backdrop-blur-xs border border-white/40 text-slate-950'
                      : 'bg-[#ffd62e] hover:bg-amber-500 text-slate-950'
                  }`}
                >
                  CAMBIO {p1Hud.gear}ª / 5ª ↑
                </button>

                <button
                  type="button"
                  onClick={() => triggerTurbo(0)}
                  disabled={phase !== 'racing' || p1Hud.nitro < 25}
                  className={`min-h-[38px] px-3 rounded-lg font-black text-xs inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 ${
                    fullscreen
                      ? 'bg-[#ffd62e]/40 hover:bg-[#ffd62e]/70 backdrop-blur-xs border border-white/40 text-slate-950'
                      : 'bg-[#ffd62e] hover:bg-[#f59e0b] text-slate-950'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>TURBO {p1Hud.nitro}%</span>
                </button>
              </div>
            </div>
          </div>

          {/* P2 Viewport */}
          {matchType === 'split_1v1' && (
            <div className={`relative ${fullscreen ? 'flex-1 min-h-0' : 'space-y-1'}`}>
              <div className={`rounded-2xl overflow-hidden border-2 border-sky-500 bg-slate-950 shadow-md ${fullscreen ? 'w-full h-full' : ''}`}>
                <canvas ref={canvas2Ref} width={540} height={190} className={fullscreen ? 'w-full h-full object-fill block' : 'w-full h-40 sm:h-48 block'} />
              </div>
              <div className={fullscreen ? 'absolute inset-x-2 bottom-2 z-10 flex items-center justify-between gap-1.5 pointer-events-none' : 'flex flex-wrap items-center justify-between gap-1.5'}>
                <div className="flex items-center gap-1.5 pointer-events-auto">
                  <button
                    type="button"
                    onClick={() => steerButton(1, -0.3)}
                    disabled={phase !== 'racing'}
                    className={`min-h-[38px] px-3.5 rounded-lg font-black text-xs cursor-pointer disabled:opacity-40 ${
                      fullscreen
                        ? 'bg-black/30 hover:bg-black/50 backdrop-blur-xs border border-white/40 text-white'
                        : p2Hud.offRoad === 1
                          ? 'bg-[#ffd62e] text-slate-950 animate-pulse'
                          : 'bg-slate-200 dark:bg-slate-800'
                    }`}
                  >
                    P2 ←
                  </button>
                  <button
                    type="button"
                    onClick={() => steerButton(1, 0.3)}
                    disabled={phase !== 'racing'}
                    className={`min-h-[38px] px-3.5 rounded-lg font-black text-xs cursor-pointer disabled:opacity-40 ${
                      fullscreen
                        ? 'bg-black/30 hover:bg-black/50 backdrop-blur-xs border border-white/40 text-white'
                        : p2Hud.offRoad === -1
                          ? 'bg-[#ffd62e] text-slate-950 animate-pulse'
                          : 'bg-slate-200 dark:bg-slate-800'
                    }`}
                  >
                    P2 →
                  </button>
                </div>

                <div className="flex items-center gap-1.5 pointer-events-auto">
                  <button
                    type="button"
                    disabled={phase !== 'racing'}
                    onClick={() => cycleGear(1)}
                    className={`min-h-[38px] px-3.5 rounded-lg font-black text-xs shadow cursor-pointer disabled:opacity-40 tabular-nums ${
                      fullscreen
                        ? 'bg-sky-600/45 hover:bg-sky-600/70 backdrop-blur-xs border border-white/40 text-white'
                        : 'bg-sky-600 hover:bg-sky-500 text-white'
                    }`}
                  >
                    CAMBIO {p2Hud.gear}ª / 5ª ↑
                  </button>

                  <button
                    type="button"
                    onClick={() => triggerTurbo(1)}
                    disabled={phase !== 'racing' || p2Hud.nitro < 25}
                    className={`min-h-[38px] px-3 rounded-lg font-black text-xs inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 ${
                      fullscreen
                        ? 'bg-sky-400/40 hover:bg-sky-400/70 backdrop-blur-xs border border-white/40 text-white'
                        : 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>TURBO {p2Hud.nitro}%</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Curved Circuit Map (Top Gear SNES Style) */}
        <div className="rounded-2xl bg-slate-950 border-2 border-slate-700 p-1.5 flex flex-col items-center justify-between text-white select-none">
          <span className="text-[9px] font-black text-[#ffd62e] tracking-tight">META</span>
          <div className="relative flex-1 w-full my-1">
            <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="none">
              <polyline
                points={minimapPath}
                fill="none"
                stroke="#334155"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <polyline
                points={minimapPath}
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
                  Top Gear Vértice · {cfg.label}
                </h3>
                <p className="text-xs text-slate-200 max-w-md">
                  Usa un solo botón <b>CAMBIO</b> para subir de 1ª a 5ª, esquiva los choques y no te salgas de la carretera porque el pasto te frena y los <b>postes</b> te bloquean hasta que vuelvas al asfalto.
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

      {/* Unified Retro Gamepad Controller (P1) */}
      <RetroGamepad
        fullscreen={fullscreen}
        centerLabel={`${p1Hud.gear}ª · ${p1Hud.nitro}% NITRO`}
        dpadLabels={{ up: 'Subir cambio', down: 'Frenar / Neutro', left: 'Izquierda', right: 'Derecha' }}
        onDirectionPress={(dir) => {
          if (phase !== 'racing') return;
          if (dir === 'left') steerButton(0, -0.32);
          if (dir === 'right') steerButton(0, 0.32);
          if (dir === 'up') cycleGear(0);
        }}
        actions={[
          {
            id: 'left',
            label: 'Izq',
            disabled: phase !== 'racing',
            colorClass: fullscreen
              ? 'bg-slate-700/60 hover:bg-slate-600/85 border-white/60 text-white'
              : 'bg-slate-700 hover:bg-slate-600 border-slate-400 text-white',
            onPress: () => steerButton(0, -0.35),
          },
          {
            id: 'right',
            label: 'Der',
            disabled: phase !== 'racing',
            colorClass: fullscreen
              ? 'bg-slate-700/60 hover:bg-slate-600/85 border-white/60 text-white'
              : 'bg-slate-700 hover:bg-slate-600 border-slate-400 text-white',
            onPress: () => steerButton(0, 0.35),
          },
          {
            id: 'gear',
            label: `Cambio`,
            sublabel: `${p1Hud.gear}ª/5ª`,
            disabled: phase !== 'racing',
            colorClass: fullscreen
              ? 'bg-sky-600/60 hover:bg-sky-500/85 border-sky-200/80 text-white'
              : 'bg-sky-600 hover:bg-sky-500 border-sky-200 text-white',
            onPress: () => cycleGear(0),
          },
          {
            id: 'turbo',
            label: 'Turbo',
            sublabel: `${p1Hud.nitro}%`,
            icon: <Zap className="w-3.5 h-3.5" />,
            disabled: phase !== 'racing' || p1Hud.nitro < 25,
            colorClass: fullscreen
              ? 'bg-orange-600/60 hover:bg-orange-500/85 border-orange-200/80 text-white'
              : 'bg-orange-500 hover:bg-orange-400 border-orange-200 text-white',
            onPress: () => triggerTurbo(0),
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
