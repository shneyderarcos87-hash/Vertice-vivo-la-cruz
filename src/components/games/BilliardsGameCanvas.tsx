import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { RotateCcw, Sparkles, Trophy, Volume2, VolumeX } from 'lucide-react';
import { arcadeSfx } from '../../lib/arcadeAudio';

export type BilliardsVariant = '8_ball' | '3_cushion';

const FELT_COLORS = [
  { id: 'emerald', label: 'Verde', main: '#0f7a3f', edge: '#064e27' },
  { id: 'royal', label: 'Azul', main: '#1d4ed8', edge: '#1e3a8a' },
  { id: 'wine', label: 'Vino', main: '#991b1b', edge: '#450a0a' },
  { id: 'purple', label: 'Morado', main: '#6d28d9', edge: '#3b0764' },
  { id: 'slate', label: 'Pizarra', main: '#334155', edge: '#0f172a' },
] as const;

interface BilliardsGameCanvasProps {
  mode: 'online' | 'cpu';
  role: 'host' | 'guest';
  roomChannel: RealtimeChannel | null;
  player1Name: string;
  player2Name: string;
  muted?: boolean;
  fullscreen?: boolean;
  onMatchFinished?: (winner: 'p1' | 'p2' | 'draw', score: number) => void;
}

interface Ball {
  id: number; // 0 = cue white, 1..15 = 8-ball, 16=yellow, 17=red (3-cushion)
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  stripe?: boolean;
  label?: string;
  pocketed: boolean;
}

// Logical canvas coordinates
const W = 820;
const H = 460;
const PAD_X = 64;
const PAD_Y = 58;
const RAIL_L = PAD_X;
const RAIL_R = W - PAD_X;
const RAIL_T = PAD_Y;
const RAIL_B = H - PAD_Y;
const TABLE_W = RAIL_R - RAIL_L;
const TABLE_H = RAIL_B - RAIL_T;
const BALL_R = 12;
const POCKET_R = 23;

const POCKETS = [
  { x: RAIL_L + 4, y: RAIL_T + 4 },
  { x: (RAIL_L + RAIL_R) / 2, y: RAIL_T - 2 },
  { x: RAIL_R - 4, y: RAIL_T + 4 },
  { x: RAIL_L + 4, y: RAIL_B - 4 },
  { x: (RAIL_L + RAIL_R) / 2, y: RAIL_B + 2 },
  { x: RAIL_R - 4, y: RAIL_B - 4 },
];

const EIGHT_BALL_COLORS: Record<number, { color: string; stripe: boolean }> = {
  1: { color: '#facc15', stripe: false },
  2: { color: '#2563eb', stripe: false },
  3: { color: '#dc2626', stripe: false },
  4: { color: '#7e22ce', stripe: false },
  5: { color: '#ea580c', stripe: false },
  6: { color: '#16a34a', stripe: false },
  7: { color: '#991b1b', stripe: false },
  8: { color: '#111827', stripe: false },
  9: { color: '#facc15', stripe: true },
  10: { color: '#2563eb', stripe: true },
  11: { color: '#dc2626', stripe: true },
  12: { color: '#7e22ce', stripe: true },
  13: { color: '#ea580c', stripe: true },
  14: { color: '#16a34a', stripe: true },
  15: { color: '#991b1b', stripe: true },
};

function create8BallRack(): Ball[] {
  const balls: Ball[] = [
    {
      id: 0,
      x: RAIL_L + TABLE_W * 0.25,
      y: (RAIL_T + RAIL_B) / 2,
      vx: 0,
      vy: 0,
      radius: BALL_R,
      color: '#f8fafc',
      pocketed: false,
    },
  ];
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
  const startX = RAIL_L + TABLE_W * 0.72;
  const startY = (RAIL_T + RAIL_B) / 2;
  const dx = BALL_R * 2 * 0.88;
  const dy = BALL_R * 2 * 1.02;
  let idx = 0;
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col <= row; col += 1) {
      const id = order[idx++];
      const meta = EIGHT_BALL_COLORS[id];
      balls.push({
        id,
        x: startX + row * dx,
        y: startY + (col - row / 2) * dy,
        vx: 0,
        vy: 0,
        radius: BALL_R,
        color: meta.color,
        stripe: meta.stripe,
        label: String(id),
        pocketed: false,
      });
    }
  }
  return balls;
}

function create3CushionRack(): Ball[] {
  const midY = (RAIL_T + RAIL_B) / 2;
  return [
    {
      id: 0,
      x: RAIL_L + TABLE_W * 0.26,
      y: midY - 38,
      vx: 0,
      vy: 0,
      radius: BALL_R + 1,
      color: '#f8fafc',
      pocketed: false,
    },
    {
      id: 16,
      x: RAIL_L + TABLE_W * 0.26,
      y: midY + 40,
      vx: 0,
      vy: 0,
      radius: BALL_R + 1,
      color: '#fde047',
      pocketed: false,
    },
    {
      id: 17,
      x: RAIL_L + TABLE_W * 0.74,
      y: midY,
      vx: 0,
      vy: 0,
      radius: BALL_R + 1,
      color: '#ef4444',
      pocketed: false,
    },
  ];
}

export const BilliardsGameCanvas: React.FC<BilliardsGameCanvasProps> = ({
  mode,
  role,
  roomChannel,
  player1Name,
  player2Name,
  muted = false,
  fullscreen = false,
  onMatchFinished,
}) => {
  const [variant, setVariant] = useState<BilliardsVariant>('8_ball');
  const [turn, setTurn] = useState<'p1' | 'p2'>('p1');
  const [power, setPower] = useState<number>(68);
  const [aimAngle, setAimAngle] = useState<number>(0);
  const [isMoving, setIsMoving] = useState<boolean>(false);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [scores, setScores] = useState<{ p1: number; p2: number }>({ p1: 0, p2: 0 });
  const [groups, setGroups] = useState<{ p1: 'solids' | 'stripes' | null; p2: 'solids' | 'stripes' | null }>({
    p1: null,
    p2: null,
  });
  const [statusText, setStatusText] = useState<string>('Hala hacia atrás sobre la mesa para apuntar');
  const [winner, setWinner] = useState<'p1' | 'p2' | null>(null);
  const [cushionBanner, setCushionBanner] = useState<string | null>(null);
  const [feltColorId, setFeltColorId] = useState<(typeof FELT_COLORS)[number]['id']>('emerald');
  const [charging, setCharging] = useState(false);
  const [aimLocked, setAimLocked] = useState(false);
  const isDraggingAimRef = useRef(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<Ball[]>(create8BallRack());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const chargeTimerRef = useRef<number | null>(null);
  const feltColorRef = useRef<(typeof FELT_COLORS)[number]>(FELT_COLORS[0]);

  const movingRef = useRef(false);
  const shotPullRef = useRef(0);
  const variantRef = useRef<BilliardsVariant>('8_ball');
  const turnRef = useRef<'p1' | 'p2'>('p1');
  const winnerRef = useRef<'p1' | 'p2' | null>(null);
  const groupsRef = useRef<{ p1: 'solids' | 'stripes' | null; p2: 'solids' | 'stripes' | null }>({
    p1: null,
    p2: null,
  });
  const scoresRef = useRef({ p1: 0, p2: 0 });

  // Per-shot telemetry
  const shotPocketedRef = useRef<number[]>([]);
  const shotCushionsRef = useRef<number>(0);
  const shotHitYellowRef = useRef<boolean>(false);
  const shotHitRedRef = useRef<boolean>(false);
  const shotCushionsBeforeSecondRef = useRef<number>(0);
  const shotShooterRef = useRef<'p1' | 'p2'>('p1');

  const isMyTurn = mode === 'cpu' ? turn === 'p1' : role === 'host' ? turn === 'p1' : turn === 'p2';
  const effectiveSound = soundOn && !muted;

  useEffect(() => {
    variantRef.current = variant;
  }, [variant]);
  useEffect(() => {
    turnRef.current = turn;
  }, [turn]);
  useEffect(() => {
    winnerRef.current = winner;
  }, [winner]);
  useEffect(() => {
    groupsRef.current = groups;
  }, [groups]);
  useEffect(() => {
    scoresRef.current = scores;
  }, [scores]);

  useEffect(() => {
    feltColorRef.current = FELT_COLORS.find((f) => f.id === feltColorId) || FELT_COLORS[0];
  }, [feltColorId]);

  useEffect(() => {
    setFeltColorId(variant === '3_cushion' ? 'purple' : 'emerald');
  }, [variant]);

  const playClack = useCallback(
    (kind: 'ball' | 'rail' | 'pocket' | 'cue' | 'score', intensity = 0.7) => {
      if (!effectiveSound) return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') void ctx.resume();
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        const vol = Math.min(0.28, Math.max(0.03, intensity * 0.22));
        if (kind === 'ball') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(1400 + intensity * 700, now);
          osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);
          gain.gain.setValueAtTime(vol, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
          osc.start(now);
          osc.stop(now + 0.055);
        } else if (kind === 'rail') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(220, now);
          osc.frequency.exponentialRampToValueAtTime(95, now + 0.06);
          gain.gain.setValueAtTime(vol * 0.75, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
          osc.start(now);
          osc.stop(now + 0.075);
        } else if (kind === 'pocket') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(280, now);
          osc.frequency.exponentialRampToValueAtTime(75, now + 0.16);
          gain.gain.setValueAtTime(0.2, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          osc.start(now);
          osc.stop(now + 0.19);
        } else if (kind === 'score') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(523, now);
          osc.frequency.setValueAtTime(659, now + 0.09);
          osc.frequency.setValueAtTime(784, now + 0.18);
          gain.gain.setValueAtTime(0.2, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
          osc.start(now);
          osc.stop(now + 0.38);
        } else {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(620, now);
          osc.frequency.exponentialRampToValueAtTime(180, now + 0.055);
          gain.gain.setValueAtTime(0.18, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
          osc.start(now);
          osc.stop(now + 0.07);
        }
      } catch {
        // ignore audio errors
      }
    },
    [effectiveSound]
  );

  const resetTable = useCallback(
    (nextVariant: BilliardsVariant, broadcastIt = true) => {
      ballsRef.current = nextVariant === '8_ball' ? create8BallRack() : create3CushionRack();
      movingRef.current = false;
      setIsMoving(false);
      setVariant(nextVariant);
      setTurn('p1');
      setScores({ p1: 0, p2: 0 });
      setGroups({ p1: null, p2: null });
      setWinner(null);
      setCushionBanner(null);
      setAimAngle(0);
      setStatusText(
        nextVariant === '8_ball'
          ? '8 Bolas · Rompe el triángulo con fuerza'
          : '3 Bandas · Toca amarilla y roja tras 3+ bandas'
      );

      if (broadcastIt && mode === 'online' && roomChannel) {
        roomChannel.send({
          type: 'broadcast',
          event: 'pool:reset',
          payload: { variant: nextVariant, by: role },
        });
      }
    },
    [mode, role, roomChannel]
  );

  const executeShot = useCallback(
    (angle: number, pwr: number, shooter: 'p1' | 'p2', broadcastIt: boolean) => {
      const cue = ballsRef.current.find((b) => b.id === 0);
      if (!cue || cue.pocketed || movingRef.current || winnerRef.current) return;

      const speed = 280 + (pwr / 100) * 690;
      cue.vx = Math.cos(angle) * speed;
      cue.vy = Math.sin(angle) * speed;
      movingRef.current = true;
      setIsMoving(true);
      setAimLocked(false);
      shotPullRef.current = 0;

      shotShooterRef.current = shooter;
      shotPocketedRef.current = [];
      shotCushionsRef.current = 0;
      shotHitYellowRef.current = false;
      shotHitRedRef.current = false;
      shotCushionsBeforeSecondRef.current = 0;

      arcadeSfx.cueStrike(!effectiveSound, pwr / 100);
      setStatusText(shooter === 'p1' ? `${player1Name} disparó...` : `${player2Name} disparó...`);

      if (broadcastIt && mode === 'online' && roomChannel) {
        roomChannel.send({
          type: 'broadcast',
          event: 'pool:shot',
          payload: { angle, pwr, shooter, by: role },
        });
      }
    },
    [mode, playClack, player1Name, player2Name, role, roomChannel]
  );

  const finishTurnEvaluation = useCallback(() => {
    const shooter = shotShooterRef.current;
    const other: 'p1' | 'p2' = shooter === 'p1' ? 'p2' : 'p1';
    const curVariant = variantRef.current;

    if (curVariant === '3_cushion') {
      const hitBoth = shotHitYellowRef.current && shotHitRedRef.current;
      const validCarambola = hitBoth && shotCushionsBeforeSecondRef.current >= 3;
      if (validCarambola) {
        const nextScores = { ...scoresRef.current, [shooter]: scoresRef.current[shooter] + 1 };
        setScores(nextScores);
        playClack('score');
        setCushionBanner(`¡CARAMBOLA DE ${shotCushionsBeforeSecondRef.current} BANDAS!`);
        window.setTimeout(() => setCushionBanner(null), 1800);
        if (nextScores[shooter] >= 5) {
          setWinner(shooter);
          setStatusText(`¡Ganó ${shooter === 'p1' ? player1Name : player2Name} (5 carambolas)!`);
          onMatchFinished?.(shooter, nextScores[shooter] * 100);
          return;
        }
        setStatusText(`¡Punto válido! Sigue ${shooter === 'p1' ? player1Name : player2Name} (${nextScores.p1}-${nextScores.p2})`);
      } else {
        setTurn(other);
        setStatusText(
          hitBoth
            ? `Faltaron bandas (${shotCushionsBeforeSecondRef.current}/3) · Turno de ${other === 'p1' ? player1Name : player2Name}`
            : `Turno de ${other === 'p1' ? player1Name : player2Name}`
        );
      }
      return;
    }

    // 8-ball turn evaluation
    const pocketed = shotPocketedRef.current;
    const cueScratched = pocketed.includes(0);
    const eightPocketed = pocketed.includes(8);
    const objectBallsPocketed = pocketed.filter((id) => id >= 1 && id <= 15 && id !== 8);

    if (cueScratched) {
      const cue = ballsRef.current.find((b) => b.id === 0);
      if (cue) {
        cue.pocketed = false;
        cue.x = RAIL_L + TABLE_W * 0.25;
        cue.y = (RAIL_T + RAIL_B) / 2;
        cue.vx = 0;
        cue.vy = 0;
      }
    }

    if (eightPocketed) {
      const myGroup = groupsRef.current[shooter];
      const myRemaining = ballsRef.current.filter((b) => {
        if (b.pocketed || b.id === 0 || b.id === 8) return false;
        if (myGroup === 'solids') return b.id < 8;
        if (myGroup === 'stripes') return b.id > 8;
        return true;
      }).length;
      const winSide = !cueScratched && myGroup !== null && myRemaining === 0 ? shooter : other;
      setWinner(winSide);
      playClack('score');
      setStatusText(`¡Bola 8! Gana ${winSide === 'p1' ? player1Name : player2Name}`);
      onMatchFinished?.(winSide, Math.max(100, (scoresRef.current[winSide] + 1) * 100));
      return;
    }

    if (objectBallsPocketed.length > 0 && !cueScratched) {
      let nextGroups = { ...groupsRef.current };
      if (!nextGroups.p1 && !nextGroups.p2) {
        const firstId = objectBallsPocketed[0];
        const shooterType = firstId < 8 ? 'solids' : 'stripes';
        const otherType = firstId < 8 ? 'stripes' : 'solids';
        nextGroups = shooter === 'p1' ? { p1: shooterType, p2: otherType } : { p2: shooterType, p1: otherType };
        setGroups(nextGroups);
      }
      const nextScores = { ...scoresRef.current, [shooter]: scoresRef.current[shooter] + objectBallsPocketed.length };
      setScores(nextScores);
      setStatusText(`¡Entró bola! Sigue ${shooter === 'p1' ? player1Name : player2Name}`);
    } else {
      setTurn(other);
      setStatusText(
        cueScratched
          ? `¡Blanca al hoyo! Turno de ${other === 'p1' ? player1Name : player2Name}`
          : `Turno de ${other === 'p1' ? player1Name : player2Name}`
      );
    }
  }, [onMatchFinished, playClack, player1Name, player2Name]);

  // Listen to online opponent broadcasts
  useEffect(() => {
    if (mode !== 'online' || !roomChannel) return;
    roomChannel
      .on('broadcast', { event: 'pool:shot' }, ({ payload }) => {
        if (!payload || payload.by === role) return;
        executeShot(Number(payload.angle) || 0, Number(payload.pwr) || 65, payload.shooter as 'p1' | 'p2', false);
      })
      .on('broadcast', { event: 'pool:reset' }, ({ payload }) => {
        if (!payload || payload.by === role) return;
        resetTable((payload.variant as BilliardsVariant) || '8_ball', false);
      });
  }, [executeShot, mode, resetTable, role, roomChannel]);

  // Smart CPU AI turn
  useEffect(() => {
    if (mode !== 'cpu' || turn !== 'p2' || isMoving || winner) return;
    const timer = window.setTimeout(() => {
      const cue = ballsRef.current.find((b) => b.id === 0);
      if (!cue) return;
      const targets = ballsRef.current.filter((b) => !b.pocketed && b.id !== 0);
      if (targets.length === 0) return;

      if (variant === '3_cushion') {
        const target = targets[Math.floor(Math.random() * targets.length)];
        const ang = Math.atan2(target.y - cue.y, target.x - cue.x) + (Math.random() - 0.5) * 0.28;
        setAimAngle(ang);
        executeShot(ang, 72 + Math.random() * 20, 'p2', false);
      } else {
        const cpuGroup = groupsRef.current.p2;
        let poolTargets = targets.filter((b) => {
          if (b.id === 8) return false;
          if (cpuGroup === 'solids') return b.id < 8;
          if (cpuGroup === 'stripes') return b.id > 8;
          return true;
        });
        if (poolTargets.length === 0) poolTargets = targets;
        const chosen = poolTargets[Math.floor(Math.random() * poolTargets.length)];
        const ang = Math.atan2(chosen.y - cue.y, chosen.x - cue.x) + (Math.random() - 0.5) * 0.08;
        setAimAngle(ang);
        executeShot(ang, 58 + Math.random() * 28, 'p2', false);
      }
    }, 950);
    return () => window.clearTimeout(timer);
  }, [executeShot, isMoving, mode, turn, variant, winner]);

  // Pointer aiming directly on table canvas
  const updateAimFromClient = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !isMyTurn || isMoving || winner) return;
    const cue = ballsRef.current.find((b) => b.id === 0);
    if (!cue || cue.pocketed) return;
    const rect = canvas.getBoundingClientRect();
    const targetRatio = W / H;
    const boxRatio = rect.width / Math.max(1, rect.height);
    let drawW = rect.width;
    let drawH = rect.height;
    let offX = 0;
    let offY = 0;
    if (boxRatio > targetRatio) {
      drawW = rect.height * targetRatio;
      offX = (rect.width - drawW) / 2;
    } else {
      drawH = rect.width / targetRatio;
      offY = (rect.height - drawH) / 2;
    }
    const x = ((clientX - rect.left - offX) / Math.max(1, drawW)) * W;
    const y = ((clientY - rect.top - offY) / Math.max(1, drawH)) * H;
    // Reversed cue aiming: pulling/touching behind the cue ball aims straight forward
    const ang = Math.atan2(cue.y - y, cue.x - x);
    setAimAngle(ang);
  };

  // Main silky 60fps physics + rendering loop (4 substeps/frame)
  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const frame = (now: number) => {
      const dtTotal = Math.min(0.032, Math.max(0.002, (now - last) / 1000));
      last = now;
      const balls = ballsRef.current;
      const curVariant = variantRef.current;
      const SUBSTEPS = 4;
      const dt = dtTotal / SUBSTEPS;

      if (movingRef.current) {
        for (let s = 0; s < SUBSTEPS; s += 1) {
          // Integrate positions + rolling friction
          for (const b of balls) {
            if (b.pocketed) continue;
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            const speed = Math.hypot(b.vx, b.vy);
            if (speed > 0.01) {
              const damp = Math.pow(0.46, dt); // smooth felt deceleration
              const linearDrag = 34 * dt;
              const nextSpeed = Math.max(0, speed * damp - linearDrag);
              const ratio = nextSpeed / speed;
              b.vx *= ratio;
              b.vy *= ratio;
            } else {
              b.vx = 0;
              b.vy = 0;
            }
          }

          // Pocket capture (8-Ball ONLY)
          if (curVariant === '8_ball') {
            for (const b of balls) {
              if (b.pocketed) continue;
              for (const p of POCKETS) {
                if (Math.hypot(b.x - p.x, b.y - p.y) < POCKET_R) {
                  b.pocketed = true;
                  b.vx = 0;
                  b.vy = 0;
                  shotPocketedRef.current.push(b.id);
                  playClack('pocket');
                  break;
                }
              }
            }
          }

          // Cushion bounce collisions
          for (const b of balls) {
            if (b.pocketed) continue;
            let hitRail = false;
            if (b.x - b.radius < RAIL_L) {
              b.x = RAIL_L + b.radius;
              b.vx = Math.abs(b.vx) * 0.86;
              hitRail = true;
            } else if (b.x + b.radius > RAIL_R) {
              b.x = RAIL_R - b.radius;
              b.vx = -Math.abs(b.vx) * 0.86;
              hitRail = true;
            }
            if (b.y - b.radius < RAIL_T) {
              b.y = RAIL_T + b.radius;
              b.vy = Math.abs(b.vy) * 0.86;
              hitRail = true;
            } else if (b.y + b.radius > RAIL_B) {
              b.y = RAIL_B - b.radius;
              b.vy = -Math.abs(b.vy) * 0.86;
              hitRail = true;
            }
            if (hitRail) {
              if (b.id === 0) shotCushionsRef.current += 1;
              if (s === 0 && Math.hypot(b.vx, b.vy) > 40) playClack('rail', Math.min(1, Math.hypot(b.vx, b.vy) / 500));
            }
          }

          // Elastic ball-to-ball collisions
          for (let i = 0; i < balls.length; i += 1) {
            for (let j = i + 1; j < balls.length; j += 1) {
              const a = balls[i];
              const b = balls[j];
              if (a.pocketed || b.pocketed) continue;
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const dist = Math.hypot(dx, dy);
              const minDist = a.radius + b.radius;
              if (dist > 0.0001 && dist < minDist) {
                const nx = dx / dist;
                const ny = dy / dist;
                const overlap = (minDist - dist) / 2;
                a.x -= nx * overlap;
                a.y -= ny * overlap;
                b.x += nx * overlap;
                b.y += ny * overlap;

                const dvx = a.vx - b.vx;
                const dvy = a.vy - b.vy;
                const relVel = dvx * nx + dvy * ny;
                if (relVel > 0) {
                  const impulse = relVel * 0.96;
                  a.vx -= impulse * nx;
                  a.vy -= impulse * ny;
                  b.vx += impulse * nx;
                  b.vy += impulse * ny;

                  // 3-Cushion carambola tracking
                  if (curVariant === '3_cushion' && (a.id === 0 || b.id === 0)) {
                    const otherId = a.id === 0 ? b.id : a.id;
                    const prevBoth = shotHitYellowRef.current && shotHitRedRef.current;
                    if (otherId === 16) shotHitYellowRef.current = true;
                    if (otherId === 17) shotHitRedRef.current = true;
                    if (!prevBoth && shotHitYellowRef.current && shotHitRedRef.current) {
                      shotCushionsBeforeSecondRef.current = shotCushionsRef.current;
                    }
                  }

                  if (relVel > 35) {
                    playClack('ball', Math.min(1, relVel / 450));
                  }
                }
              }
            }
          }
        }

        const stillMoving = balls.some((b) => !b.pocketed && (Math.abs(b.vx) > 2.2 || Math.abs(b.vy) > 2.2));
        if (!stillMoving) {
          balls.forEach((b) => { b.vx = 0; b.vy = 0; });
          movingRef.current = false;
          setIsMoving(false);
          finishTurnEvaluation();
        }
      }

      // Draw Table + Balls + Cue Stick
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, W, H);
          const felt = feltColorRef.current;

          // Custom 2D Mahogany Wood Cabinet with Bevel
          const woodGrad = ctx.createLinearGradient(0, 0, W, H);
          woodGrad.addColorStop(0, '#5a2d0c');
          woodGrad.addColorStop(0.5, '#3b1d08');
          woodGrad.addColorStop(1, '#261104');
          ctx.fillStyle = woodGrad;
          ctx.fillRect(0, 0, W, H);

          // Inner brass rim glow
          ctx.fillStyle = '#ca9a2e';
          ctx.fillRect(RAIL_L - 6, RAIL_T - 6, TABLE_W + 12, TABLE_H + 12);

          // Custom Felt Gradient with Soft Overhead Table Lamp
          const feltGrad = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.56);
          feltGrad.addColorStop(0, felt.main);
          feltGrad.addColorStop(1, felt.edge);
          ctx.fillStyle = feltGrad;
          ctx.fillRect(RAIL_L, RAIL_T, TABLE_W, TABLE_H);

          // Diamond Sights along rails
          ctx.fillStyle = '#f5e1a4';
          for (let i = 1; i <= 7; i += 1) {
            const dxSight = RAIL_L + (TABLE_W / 8) * i;
            ctx.beginPath(); ctx.arc(dxSight, RAIL_T - 20, 2.5, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(dxSight, RAIL_B + 20, 2.5, 0, Math.PI * 2); ctx.fill();
          }
          for (let i = 1; i <= 3; i += 1) {
            const dySight = RAIL_T + (TABLE_H / 4) * i;
            ctx.beginPath(); ctx.arc(RAIL_L - 20, dySight, 2.5, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(RAIL_R + 20, dySight, 2.5, 0, Math.PI * 2); ctx.fill();
          }

          // Center break line & spot
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(RAIL_L + TABLE_W * 0.25, RAIL_T);
          ctx.lineTo(RAIL_L + TABLE_W * 0.25, RAIL_B);
          ctx.stroke();

          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.beginPath();
          ctx.arc(RAIL_L + TABLE_W * 0.72, (RAIL_T + RAIL_B) / 2, 4, 0, Math.PI * 2);
          ctx.fill();

          // 8-ball pockets
          if (curVariant === '8_ball') {
            for (const p of POCKETS) {
              ctx.fillStyle = '#090b0f';
              ctx.beginPath();
              ctx.arc(p.x, p.y, POCKET_R - 2, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#ca9a2e';
              ctx.lineWidth = 2.5;
              ctx.stroke();
            }
          }

          // Full-length raycast aim guideline (bounces once off cushion!) & wooden cue stick
          const cue = balls.find((b) => b.id === 0);
          if (cue && !cue.pocketed && !movingRef.current && isMyTurn && !winnerRef.current) {
            const dx = Math.cos(aimAngle);
            const dy = Math.sin(aimAngle);

            let rx = cue.x;
            let ry = cue.y;
            let rdx = dx;
            let rdy = dy;
            ctx.save();
            ctx.strokeStyle = 'rgba(255,255,255,0.88)';
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.moveTo(rx, ry);
            for (let bounce = 0; bounce < 2; bounce += 1) {
              const tL = rdx < -0.0001 ? (RAIL_L + BALL_R - rx) / rdx : Infinity;
              const tR = rdx > 0.0001 ? (RAIL_R - BALL_R - rx) / rdx : Infinity;
              const tT = rdy < -0.0001 ? (RAIL_T + BALL_R - ry) / rdy : Infinity;
              const tB = rdy > 0.0001 ? (RAIL_B - BALL_R - ry) / rdy : Infinity;
              const tMin = Math.min(tL, tR, tT, tB, bounce === 0 ? 900 : 220);
              rx += rdx * tMin;
              ry += rdy * tMin;
              ctx.lineTo(rx, ry);
              if (tMin === tL || tMin === tR) rdx = -rdx;
              else if (tMin === tT || tMin === tB) rdy = -rdy;
              else break;
            }
            ctx.stroke();
            ctx.restore();

            ctx.strokeStyle = 'rgba(255,214,46,0.95)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(rx, ry, 7, 0, Math.PI * 2);
            ctx.stroke();

            // Wooden cue stick pulling back with power
            const pullback = 20 + (power / 100) * 44 + shotPullRef.current;
            const len = 175;
            const x1 = cue.x - dx * pullback;
            const y1 = cue.y - dy * pullback;
            const x2 = cue.x - dx * (pullback + len);
            const y2 = cue.y - dy * (pullback + len);

            ctx.lineCap = 'round';
            ctx.strokeStyle = 'rgba(0,0,0,0.45)';
            ctx.lineWidth = 10;
            ctx.beginPath();
            ctx.moveTo(x1 + 3, y1 + 4);
            ctx.lineTo(x2 + 3, y2 + 4);
            ctx.stroke();

            const cueGrad = ctx.createLinearGradient(x1, y1, x2, y2);
            cueGrad.addColorStop(0, '#38bdf8');
            cueGrad.addColorStop(0.05, '#fef3c7');
            cueGrad.addColorStop(0.45, '#d97706');
            cueGrad.addColorStop(1, '#451a03');
            ctx.strokeStyle = cueGrad;
            ctx.lineWidth = 7;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          }

          // Glossy 3D Spheres
          for (const b of balls) {
            if (b.pocketed) continue;
            // Contact shadow
            ctx.fillStyle = 'rgba(0,0,0,0.38)';
            ctx.beginPath();
            ctx.ellipse(b.x + 2.5, b.y + 4, b.radius * 0.96, b.radius * 0.72, 0, 0, Math.PI * 2);
            ctx.fill();

            // Ball base
            ctx.fillStyle = b.stripe ? '#f8fafc' : b.color;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
            ctx.fill();

            // Stripe band
            if (b.stripe) {
              ctx.save();
              ctx.beginPath();
              ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
              ctx.clip();
              ctx.fillStyle = b.color;
              ctx.fillRect(b.x - b.radius, b.y - b.radius * 0.56, b.radius * 2, b.radius * 1.12);
              ctx.restore();
            }

            // Number circle on 8-ball balls
            if (b.label) {
              ctx.fillStyle = '#ffffff';
              ctx.beginPath();
              ctx.arc(b.x, b.y, b.radius * 0.48, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#0f172a';
              ctx.font = 'bold 8.5px sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(b.label, b.x, b.y + 0.5);
            }

            // Specular highlight
            const spec = ctx.createRadialGradient(
              b.x - b.radius * 0.35,
              b.y - b.radius * 0.35,
              1,
              b.x,
              b.y,
              b.radius
            );
            spec.addColorStop(0, 'rgba(255,255,255,0.82)');
            spec.addColorStop(0.28, 'rgba(255,255,255,0.18)');
            spec.addColorStop(0.75, 'rgba(0,0,0,0)');
            spec.addColorStop(1, 'rgba(0,0,0,0.42)');
            ctx.fillStyle = spec;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
            ctx.fill();
          }

          // Top cushion counter pill in 3-cushion mode
          if (curVariant === '3_cushion' && movingRef.current) {
            ctx.fillStyle = 'rgba(15,23,42,0.82)';
            ctx.fillRect(W / 2 - 74, 14, 148, 28);
            ctx.strokeStyle = '#ffd62e';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(W / 2 - 74, 14, 148, 28);
            ctx.fillStyle = '#ffd62e';
            ctx.font = 'bold 13px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`Bandas: ${shotCushionsRef.current} / 3`, W / 2, 28);
          }
        }
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [aimAngle, finishTurnEvaluation, isMyTurn, playClack, power]);

  return (
    <div className={fullscreen ? 'w-full h-full flex flex-col justify-between bg-[#090d14] px-1 pt-1 pb-0 gap-1 text-white overflow-hidden' : 'space-y-2 w-full'}>
      {/* Compact Modality Switcher & Score Bar */}
      <div className={`rounded-xl bg-[#111827] border border-slate-700 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-white ${fullscreen ? 'pr-24' : ''}`}>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => resetTable('8_ball', true)}
            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-black cursor-pointer border transition-all ${
              variant === '8_ball'
                ? 'bg-[#16b84e] border-emerald-200 text-white shadow'
                : 'bg-slate-800 border-slate-600 text-slate-300'
            }`}
          >
            8 Bolas (Verde)
          </button>
          <button
            type="button"
            onClick={() => resetTable('3_cushion', true)}
            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-black cursor-pointer border transition-all ${
              variant === '3_cushion'
                ? 'bg-purple-600 border-purple-200 text-white shadow'
                : 'bg-slate-800 border-slate-600 text-slate-300'
            }`}
          >
            3 Bandas
          </button>
          <div className="flex items-center gap-1 ml-1">
            {FELT_COLORS.map((fc) => (
              <button
                key={fc.id}
                type="button"
                title={`Paño ${fc.label}`}
                onClick={() => setFeltColorId(fc.id)}
                className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                  feltColorId === fc.id ? 'border-white scale-110' : 'border-white/30'
                }`}
                style={{ backgroundColor: fc.main }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] font-black">
          <span className={`px-2 py-0.5 rounded-md ${turn === 'p1' ? 'bg-gradient-to-b from-[#fef08a] to-[#eab308] text-slate-950 shadow' : 'bg-gradient-to-b from-slate-700 to-slate-900 text-slate-200 border border-slate-500/50'}`}>
            {player1Name}: {scores.p1}{variant === '3_cushion' ? ' car.' : ''}{groups.p1 ? ` (${groups.p1 === 'solids' ? 'Lisas' : 'Rayadas'})` : ''}
          </span>
          <span className="text-slate-400">vs</span>
          <span className={`px-2 py-0.5 rounded-md ${turn === 'p2' ? 'bg-gradient-to-b from-[#fef08a] to-[#eab308] text-slate-950 shadow' : 'bg-gradient-to-b from-slate-700 to-slate-900 text-slate-200 border border-slate-500/50'}`}>
            {player2Name}: {scores.p2}{variant === '3_cushion' ? ' car.' : ''}{groups.p2 ? ` (${groups.p2 === 'solids' ? 'Lisas' : 'Rayadas'})` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-600 flex items-center justify-center cursor-pointer"
            aria-label="Sonido"
          >
            {soundOn ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
          </button>
          <button
            type="button"
            onClick={() => resetTable(variant, true)}
            className="min-h-[28px] px-2 rounded-lg bg-slate-800 border border-slate-600 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reiniciar</span>
          </button>
        </div>
      </div>

      {/* Expanded Main 3D Metallic Billiards Table Stage */}
      <div
        className={`relative w-full mx-auto rounded-2xl overflow-hidden border-[4px] border-slate-300/70 shadow-[0_14px_40px_rgba(0,0,0,0.65),inset_0_2px_6px_rgba(255,255,255,0.3)] bg-gradient-to-b from-slate-700 via-slate-900 to-black flex items-center justify-center ${
          fullscreen
            ? 'flex-1 min-h-0'
            : 'aspect-[820/460] max-h-[78vh]'
        }`}
      >
        {variant === '8_ball' && (
          <div className="pointer-events-none absolute top-1.5 left-1.5 z-10 flex items-center gap-1 px-2 py-1 rounded-full bg-black/75 border border-white/25 backdrop-blur-xs max-w-[75%] overflow-x-auto">
            <span className="text-[9px] font-black text-slate-300 uppercase shrink-0">Bolas:</span>
            {ballsRef.current.filter((b) => b.pocketed && b.id !== 0).length === 0 ? (
              <span className="text-[9px] text-slate-400">0 embocadas</span>
            ) : (
              ballsRef.current
                .filter((b) => b.pocketed && b.id !== 0)
                .map((b) => (
                  <span
                    key={b.id}
                    className="w-4 h-4 rounded-full text-[8px] font-black flex items-center justify-center border border-white/70 shadow shrink-0"
                    style={{
                      backgroundColor: b.color,
                      color: b.id === 1 || b.id === 9 ? '#0f172a' : '#ffffff',
                    }}
                  >
                    {b.id}
                  </span>
                ))
            )}
          </div>
        )}
        {variant === '3_cushion' && (
          <div className="pointer-events-none absolute top-1.5 left-1.5 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gradient-to-r from-slate-900/90 to-purple-950/90 border border-purple-300/45 text-[10px] font-black text-amber-300 tabular-nums shadow">
            <span>CARAMBOLAS:</span>
            <span className="text-white">{scores.p1}</span>
            <span className="text-slate-400">—</span>
            <span className="text-white">{scores.p2}</span>
          </div>
        )}
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={(e) => {
            if (!isMyTurn || isMoving || winner) return;
            isDraggingAimRef.current = true;
            setAimLocked(false);
            updateAimFromClient(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            // Only move cue while actively dragging — NEVER shift aim on hover toward the Shoot button
            if (!isDraggingAimRef.current || aimLocked) return;
            updateAimFromClient(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            if (!isDraggingAimRef.current) return;
            isDraggingAimRef.current = false;
            setAimLocked(true);
            setStatusText('Mira fija · listo para darle al botón Tirar');
          }}
          onPointerCancel={() => {
            isDraggingAimRef.current = false;
          }}
          className="w-full h-full object-contain block cursor-crosshair touch-none"
        />
        {aimLocked && !isMoving && isMyTurn && !winner && (
          <button
            type="button"
            onClick={() => {
              setAimLocked(false);
              setStatusText('Arrastra o toca la mesa para cambiar dirección');
            }}
            className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-slate-950/85 border border-[#ffd62e] text-[10px] font-black text-[#ffd62e] cursor-pointer shadow"
          >
            🔒 Mira fija (tocar para mover)
          </button>
        )}

        {cushionBanner && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-slate-950 font-display font-black text-xs sm:text-sm shadow-xl border-2 border-white flex items-center gap-1.5 animate-bounce">
            <Sparkles className="w-4 h-4" />
            <span>{cushionBanner}</span>
          </div>
        )}

        {winner && (
          <div className="absolute inset-0 bg-black/70 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-4 text-center">
            <Trophy className="w-12 h-12 text-[#ffd62e]" />
            <h3 className="font-display font-black text-2xl text-white">
              ¡Ganó {winner === 'p1' ? player1Name : player2Name}!
            </h3>
            <p className="text-xs text-slate-200">{statusText}</p>
            <button
              type="button"
              onClick={() => resetTable(variant, true)}
              className="min-h-[42px] px-5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-black text-sm cursor-pointer inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Jugar revancha</span>
            </button>
          </div>
        )}
      </div>

      {/* Compact Shot Power & Controls Bar */}
      <div className="rounded-xl bg-[#111827] border border-slate-700 px-3 py-2 flex flex-wrap items-center justify-between gap-2.5 text-white">
        <div className="text-[11px] font-bold text-[#ffd62e] min-w-[140px]">{statusText}</div>

        <div className="flex items-center gap-2.5 flex-1 max-w-md">
          <span className="text-[11px] font-black text-slate-300 shrink-0 tabular-nums">Fuerza {power}%</span>
          <input
            type="range"
            min={15}
            max={100}
            value={power}
            onChange={(e) => setPower(Number(e.target.value))}
            aria-label="Fuerza del tiro"
            className="flex-1 accent-[#ffd62e] cursor-pointer"
          />
        </div>

        <button
          type="button"
          disabled={!isMyTurn || isMoving || Boolean(winner)}
          onPointerDown={() => {
            if (!isMyTurn || isMoving || winner) return;
            setCharging(true);
            setPower(18);
            if (chargeTimerRef.current) window.clearInterval(chargeTimerRef.current);
            chargeTimerRef.current = window.setInterval(() => {
              setPower((p) => (p >= 100 ? 18 : p + 3));
            }, 40);
          }}
          onPointerUp={() => {
            if (!charging) return;
            setCharging(false);
            if (chargeTimerRef.current) {
              window.clearInterval(chargeTimerRef.current);
              chargeTimerRef.current = null;
            }
            executeShot(aimAngle, power, mode === 'online' && role === 'guest' ? 'p2' : 'p1', mode === 'online');
          }}
          onPointerLeave={() => {
            if (charging) {
              setCharging(false);
              if (chargeTimerRef.current) {
                window.clearInterval(chargeTimerRef.current);
                chargeTimerRef.current = null;
              }
            }
          }}
          className="min-h-[38px] px-5 rounded-xl bg-gradient-to-b from-[#6ee846] to-[#16a34a] border-2 border-[#d4ffc2] text-white font-display font-black text-sm shadow-md cursor-pointer disabled:opacity-45 select-none"
        >
          {isMoving ? 'Rodando...' : charging ? `Cargando ${power}%` : isMyTurn ? 'Mantener para tirar' : 'Turno rival'}
        </button>
      </div>
    </div>
  );
};
