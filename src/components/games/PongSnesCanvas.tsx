import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { ArrowDown, ArrowUp, Pause, Play, RotateCcw, Snowflake, Trophy } from 'lucide-react';
import { arcadeSfx } from '../../lib/arcadeAudio';
import { showAppPopup } from '../../lib/appNotice';
import { RetroGamepad } from './RetroGamepad';

interface PongSnesCanvasProps {
  mode: 'online' | 'cpu';
  role: 'host' | 'guest';
  roomChannel: RealtimeChannel | null;
  player1Name: string;
  player2Name: string;
  muted: boolean;
  fullscreen?: boolean;
  onMatchFinished?: (winner: 'p1' | 'p2', score1: number, score2: number) => void;
}

type TableTheme = 'clasico' | 'hielo';

const W = 640;
const H = 380;
const PADDLE_W = 14;
const PADDLE_H = 84;
const PADDLE_MARGIN = 18;
const BALL_SIZE = 14;
const WIN_SCORE = 7;

export const PongSnesCanvas: React.FC<PongSnesCanvasProps> = ({
  mode,
  role,
  roomChannel,
  player1Name,
  player2Name,
  muted,
  fullscreen = false,
  onMatchFinished,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tableTheme, setTableTheme] = useState<TableTheme>('clasico');
  const [scores, setScores] = useState({ s1: 0, s2: 0 });
  const [lastScorer, setLastScorer] = useState<'p1' | 'p2' | null>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'finished'>(
    mode === 'online' ? 'playing' : 'ready'
  );
  const [cpuLevel, setCpuLevel] = useState<'suave' | 'medio' | 'pro'>('medio');

  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggerScoreFlash = useCallback((who: 'p1' | 'p2') => {
    setLastScorer(who);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setLastScorer(null), 1100);
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  const isAuthoritative = mode === 'cpu' || role === 'host';
  const myPaddleSide = mode === 'online' && role === 'guest' ? 'p2' : 'p1';

  const stateRef = useRef({
    p1y: H / 2 - PADDLE_H / 2,
    p2y: H / 2 - PADDLE_H / 2,
    bx: W / 2,
    by: H / 2,
    vx: 320,
    vy: 175,
    s1: 0,
    s2: 0,
    phase: (mode === 'online' ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'finished',
    keys: { up: false, down: false },
    lastBroadcastMs: 0,
    lastPaddleBroadcastMs: 0,
    reportedFinish: false,
  });

  const resetBall = useCallback(
    (serveToRight: boolean) => {
      const s = stateRef.current;
      s.bx = W / 2;
      s.by = H / 2;
      const angle = (Math.random() * 0.65 - 0.325) * Math.PI * 0.5;
      const speed = tableTheme === 'hielo' ? 390 : 325;
      s.vx = (serveToRight ? 1 : -1) * Math.cos(angle) * speed;
      s.vy = Math.sin(angle) * speed;
    },
    [tableTheme]
  );

  const resetMatch = useCallback(
    (broadcastRematch = true) => {
      const s = stateRef.current;
      s.s1 = 0;
      s.s2 = 0;
      s.p1y = H / 2 - PADDLE_H / 2;
      s.p2y = H / 2 - PADDLE_H / 2;
      s.phase = 'playing';
      s.reportedFinish = false;
      resetBall(Math.random() > 0.5);
      setScores({ s1: 0, s2: 0 });
      setPhase('playing');

      if (broadcastRematch && mode === 'online' && roomChannel) {
        roomChannel.send({
          type: 'broadcast',
          event: 'pong:rematch',
          payload: { by: role },
        });
      }
    },
    [mode, resetBall, role, roomChannel]
  );

  // Sync WebSocket events for online Pong
  useEffect(() => {
    if (mode !== 'online' || !roomChannel) return;

    const handleState = ({ payload }: { payload: Record<string, unknown> }) => {
      if (isAuthoritative) return;
      const s = stateRef.current;
      const prevS1 = s.s1;
      const prevS2 = s.s2;

      s.bx = Number(payload.bx ?? s.bx);
      s.by = Number(payload.by ?? s.by);
      s.vx = Number(payload.vx ?? s.vx);
      s.vy = Number(payload.vy ?? s.vy);
      s.p1y = Number(payload.p1y ?? s.p1y);
      s.s1 = Number(payload.s1 ?? s.s1);
      s.s2 = Number(payload.s2 ?? s.s2);
      const nextPhase = (payload.phase as typeof s.phase) || 'playing';

      if (s.s1 !== prevS1 || s.s2 !== prevS2) {
        setScores({ s1: s.s1, s2: s.s2 });
        if (s.s1 > prevS1) triggerScoreFlash('p1');
        else if (s.s2 > prevS2) triggerScoreFlash('p2');
        arcadeSfx.scorePoint(muted);
      }
      if (nextPhase !== s.phase) {
        s.phase = nextPhase;
        setPhase(nextPhase);
        if (nextPhase === 'finished') arcadeSfx.victory(muted);
      }
    };

    const handlePaddle = ({ payload }: { payload: Record<string, unknown> }) => {
      if (!isAuthoritative) return;
      stateRef.current.p2y = Math.max(0, Math.min(H - PADDLE_H, Number(payload.y ?? H / 2)));
    };

    const handleRematch = () => resetMatch(false);

    roomChannel
      .on('broadcast', { event: 'pong:state' }, handleState)
      .on('broadcast', { event: 'pong:paddle' }, handlePaddle)
      .on('broadcast', { event: 'pong:rematch' }, handleRematch);
  }, [isAuthoritative, mode, muted, resetMatch, roomChannel, triggerScoreFlash]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') stateRef.current.keys.up = true;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') stateRef.current.keys.down = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') stateRef.current.keys.up = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') stateRef.current.keys.down = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.04, (now - lastTime) / 1000);
      lastTime = now;
      const s = stateRef.current;
      const isIce = tableTheme === 'hielo';

      const paddleSpeed = isIce ? 430 : 380;
      let moveDir = 0;
      if (s.keys.up) moveDir -= 1;
      if (s.keys.down) moveDir += 1;

      if (moveDir !== 0 && s.phase === 'playing') {
        if (myPaddleSide === 'p1') {
          s.p1y = Math.max(0, Math.min(H - PADDLE_H, s.p1y + moveDir * paddleSpeed * dt));
        } else {
          s.p2y = Math.max(0, Math.min(H - PADDLE_H, s.p2y + moveDir * paddleSpeed * dt));
        }
      }

      if (mode === 'online' && !isAuthoritative && roomChannel && s.phase === 'playing') {
        if (now - s.lastPaddleBroadcastMs > 25) {
          s.lastPaddleBroadcastMs = now;
          roomChannel.send({
            type: 'broadcast',
            event: 'pong:paddle',
            payload: { y: Math.round(s.p2y) },
          });
        }
      }

      if (isAuthoritative && s.phase === 'playing') {
        if (mode === 'cpu') {
          const targetCenter = s.by - PADDLE_H / 2;
          const aiSpeed = cpuLevel === 'pro' ? 355 : cpuLevel === 'medio' ? 255 : 175;
          const diff = targetCenter - s.p2y;
          if (Math.abs(diff) > 6) {
            s.p2y += Math.sign(diff) * Math.min(Math.abs(diff), aiSpeed * dt);
            s.p2y = Math.max(0, Math.min(H - PADDLE_H, s.p2y));
          }
        }

        s.bx += s.vx * dt;
        s.by += s.vy * dt;

        // Top / bottom wall bounce
        if (s.by - BALL_SIZE / 2 <= 10) {
          s.by = 10 + BALL_SIZE / 2;
          s.vy = Math.abs(s.vy);
          arcadeSfx.wallBounce(muted);
        } else if (s.by + BALL_SIZE / 2 >= H - 10) {
          s.by = H - 10 - BALL_SIZE / 2;
          s.vy = -Math.abs(s.vy);
          arcadeSfx.wallBounce(muted);
        }

        const p1Right = PADDLE_MARGIN + PADDLE_W;
        if (
          s.vx < 0 &&
          s.bx - BALL_SIZE / 2 <= p1Right &&
          s.bx - BALL_SIZE / 2 >= PADDLE_MARGIN - 6 &&
          s.by + BALL_SIZE / 2 >= s.p1y &&
          s.by - BALL_SIZE / 2 <= s.p1y + PADDLE_H
        ) {
          const rel = (s.by - (s.p1y + PADDLE_H / 2)) / (PADDLE_H / 2);
          const speed = Math.min(isIce ? 720 : 620, Math.hypot(s.vx, s.vy) * (isIce ? 1.07 : 1.055));
          const angle = rel * (Math.PI / 3.2);
          s.bx = p1Right + BALL_SIZE / 2;
          s.vx = Math.cos(angle) * speed;
          s.vy = Math.sin(angle) * speed;
          arcadeSfx.paddleHit(muted);
        }

        const p2Left = W - PADDLE_MARGIN - PADDLE_W;
        if (
          s.vx > 0 &&
          s.bx + BALL_SIZE / 2 >= p2Left &&
          s.bx + BALL_SIZE / 2 <= W - PADDLE_MARGIN + 6 &&
          s.by + BALL_SIZE / 2 >= s.p2y &&
          s.by - BALL_SIZE / 2 <= s.p2y + PADDLE_H
        ) {
          const rel = (s.by - (s.p2y + PADDLE_H / 2)) / (PADDLE_H / 2);
          const speed = Math.min(isIce ? 720 : 620, Math.hypot(s.vx, s.vy) * (isIce ? 1.07 : 1.055));
          const angle = rel * (Math.PI / 3.2);
          s.bx = p2Left - BALL_SIZE / 2;
          s.vx = -Math.cos(angle) * speed;
          s.vy = Math.sin(angle) * speed;
          arcadeSfx.paddleHit(muted);
        }

        let scored = false;
        let who: 'p1' | 'p2' = 'p1';
        if (s.bx < -BALL_SIZE) {
          s.s2 += 1;
          who = 'p2';
          scored = true;
          resetBall(false);
        } else if (s.bx > W + BALL_SIZE) {
          s.s1 += 1;
          who = 'p1';
          scored = true;
          resetBall(true);
        }

        if (scored) {
          setScores({ s1: s.s1, s2: s.s2 });
          triggerScoreFlash(who);
          if (s.s1 >= WIN_SCORE || s.s2 >= WIN_SCORE) {
            s.phase = 'finished';
            setPhase('finished');
            arcadeSfx.victory(muted);
            if (!s.reportedFinish) {
              s.reportedFinish = true;
              const p1Won = s.s1 >= WIN_SCORE;
              showAppPopup({
                tone: p1Won ? 'victory' : 'defeat',
                badge: 'Pong SNES',
                title: p1Won ? '¡GANASTE!' : `Ganó ${player2Name}`,
                body: `Marcador final: ${s.s1} - ${s.s2}`,
              });
              onMatchFinished?.(p1Won ? 'p1' : 'p2', s.s1, s.s2);
            }
          } else {
            arcadeSfx.scorePoint(muted);
          }
        }

        if (mode === 'online' && roomChannel && (scored || now - s.lastBroadcastMs > 33)) {
          s.lastBroadcastMs = now;
          roomChannel.send({
            type: 'broadcast',
            event: 'pong:state',
            payload: {
              bx: Math.round(s.bx),
              by: Math.round(s.by),
              vx: Math.round(s.vx),
              vy: Math.round(s.vy),
              p1y: Math.round(s.p1y),
              s1: s.s1,
              s2: s.s2,
              phase: s.phase,
            },
          });
        }
      } else if (!isAuthoritative && s.phase === 'playing') {
        s.bx = Math.max(0, Math.min(W, s.bx + s.vx * dt));
        s.by = Math.max(BALL_SIZE / 2, Math.min(H - BALL_SIZE / 2, s.by + s.vy * dt));
      }

      // Draw 3D-Perspective Table Tennis / Air Hockey Ice Rink
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        if (isIce) {
          // Glossy 3D Ice Air Hockey Rink
          const iceGrad = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.65);
          iceGrad.addColorStop(0, '#f0f9ff');
          iceGrad.addColorStop(0.6, '#bae6fd');
          iceGrad.addColorStop(1, '#7dd3fc');
          ctx.fillStyle = iceGrad;
          ctx.fillRect(0, 0, W, H);

          // Glossy diagonal light streak
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.beginPath();
          ctx.moveTo(100, 0);
          ctx.lineTo(250, 0);
          ctx.lineTo(60, H);
          ctx.lineTo(0, H);
          ctx.closePath();
          ctx.fill();

          // Red/Blue Air Hockey markings
          ctx.strokeStyle = 'rgba(239, 51, 64, 0.72)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(W / 2, 10);
          ctx.lineTo(W / 2, H - 10);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(W / 2, H / 2, 54, 0, Math.PI * 2);
          ctx.stroke();

          // Goal creases left/right
          ctx.strokeStyle = 'rgba(2, 132, 199, 0.8)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(10, H / 2, 70, -Math.PI / 2, Math.PI / 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(W - 10, H / 2, 70, Math.PI / 2, -Math.PI / 2);
          ctx.stroke();

          // 3D beveled metallic rails
          ctx.strokeStyle = '#0c4a6e';
          ctx.lineWidth = 10;
          ctx.strokeRect(5, 5, W - 10, H - 10);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(10, 10, W - 20, H - 20);
        } else {
          // 3D-feel SNES Classic Green Table
          const tableGrad = ctx.createRadialGradient(W / 2, H / 2, 30, W / 2, H / 2, W * 0.65);
          tableGrad.addColorStop(0, '#146b3a');
          tableGrad.addColorStop(0.7, '#0c4a26');
          tableGrad.addColorStop(1, '#052613');
          ctx.fillStyle = tableGrad;
          ctx.fillRect(0, 0, W, H);

          // Glossy overhead light reflection
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.beginPath();
          ctx.ellipse(W / 2, H * 0.35, W * 0.42, H * 0.25, 0, 0, Math.PI * 2);
          ctx.fill();

          // Crisp white lines + subtle 3D inner bevel
          ctx.strokeStyle = 'rgba(236, 253, 245, 0.55)';
          ctx.lineWidth = 4;
          ctx.strokeRect(10, 10, W - 20, H - 20);

          // 3D Net shadow & mesh
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(W / 2 + 2, 10, 5, H - 20);
          ctx.setLineDash([10, 8]);
          ctx.strokeStyle = 'rgba(255,255,255,0.75)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(W / 2, 10);
          ctx.lineTo(W / 2, H - 10);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(W / 2, H / 2, 50, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Draw 2.5D Paddles or Circular Ice Strikers
        if (isIce) {
          // Left Striker (Gold/Red Mallet)
          const p1cx = PADDLE_MARGIN + PADDLE_W / 2 + 6;
          const p1cy = s.p1y + PADDLE_H / 2;
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.beginPath();
          ctx.arc(p1cx + 3, p1cy + 4, 24, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffd62e';
          ctx.beginPath();
          ctx.arc(p1cx, p1cy, 23, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#7f1d1d';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = '#ffd62e';
          ctx.beginPath();
          ctx.arc(p1cx, p1cy, 10, 0, Math.PI * 2);
          ctx.fill();

          // Right Striker (Blue/White Mallet)
          const p2cx = W - PADDLE_MARGIN - PADDLE_W / 2 - 6;
          const p2cy = s.p2y + PADDLE_H / 2;
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.beginPath();
          ctx.arc(p2cx + 3, p2cy + 4, 24, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0284c7';
          ctx.beginPath();
          ctx.arc(p2cx, p2cy, 23, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0c4a6e';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.arc(p2cx, p2cy, 10, 0, Math.PI * 2);
          ctx.fill();

          // Round Hockey Puck with 3D rim
          ctx.fillStyle = 'rgba(0,0,0,0.32)';
          ctx.beginPath();
          ctx.arc(s.bx + 2, s.by + 3, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(s.bx, s.by, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffd62e';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.beginPath();
          ctx.arc(s.bx - 3, s.by - 3, 4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 3D drop shadows on paddles
          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          ctx.fillRect(PADDLE_MARGIN + 4, s.p1y + 5, PADDLE_W, PADDLE_H);
          ctx.fillRect(W - PADDLE_MARGIN - PADDLE_W + 4, s.p2y + 5, PADDLE_W, PADDLE_H);

          // P1 3D Gold Paddle
          ctx.fillStyle = '#ffd62e';
          ctx.fillRect(PADDLE_MARGIN, s.p1y, PADDLE_W, PADDLE_H);
          ctx.fillStyle = '#fff9c4';
          ctx.fillRect(PADDLE_MARGIN, s.p1y, 4, PADDLE_H);
          ctx.fillStyle = '#b91c1c';
          ctx.fillRect(PADDLE_MARGIN + PADDLE_W - 4, s.p1y, 4, PADDLE_H);

          // P2 3D Sky Paddle
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(W - PADDLE_MARGIN - PADDLE_W, s.p2y, PADDLE_W, PADDLE_H);
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(W - PADDLE_MARGIN - PADDLE_W, s.p2y, 4, PADDLE_H);
          ctx.fillStyle = '#0369a1';
          ctx.fillRect(W - PADDLE_MARGIN - 4, s.p2y, 4, PADDLE_H);

          // 3D Ball with glow + shadow
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.beginPath();
          ctx.arc(s.bx + 3, s.by + 5, BALL_SIZE / 2 + 1, 0, Math.PI * 2);
          ctx.fill();
          const bGrad = ctx.createRadialGradient(s.bx - 2, s.by - 2, 1, s.bx, s.by, BALL_SIZE / 2 + 1);
          bGrad.addColorStop(0, '#ffffff');
          bGrad.addColorStop(1, '#cbd5e1');
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.arc(s.bx, s.by, BALL_SIZE / 2 + 1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [cpuLevel, isAuthoritative, mode, muted, myPaddleSide, onMatchFinished, resetBall, roomChannel, tableTheme, triggerScoreFlash]);

  const handlePointerMove = (clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || stateRef.current.phase !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    const scaleY = H / rect.height;
    const y = (clientY - rect.top) * scaleY - PADDLE_H / 2;
    const clamped = Math.max(0, Math.min(H - PADDLE_H, y));
    if (myPaddleSide === 'p1') stateRef.current.p1y = clamped;
    else stateRef.current.p2y = clamped;
  };

  const winnerName = scores.s1 >= WIN_SCORE ? player1Name : player2Name;

  return (
    <div className={fullscreen ? 'w-full h-full flex flex-col gap-1.5 px-1.5 pt-1 pb-0 overflow-hidden bg-slate-950' : 'space-y-4'}>
      {/* Mode Switcher: Ping Pong Clásico vs Ping Pong de Hielo (Disco) */}
      <div className={`flex flex-wrap items-center justify-between gap-2 ${fullscreen ? 'shrink-0' : ''}`}>
        <div className="inline-flex rounded-2xl bg-slate-200 dark:bg-slate-800 p-1 gap-1">
          <button
            type="button"
            onClick={() => setTableTheme('clasico')}
            className={`${fullscreen ? 'min-h-[28px] px-2.5 text-[11px]' : 'min-h-[36px] px-3.5 text-xs'} py-1 rounded-xl font-extrabold cursor-pointer transition-colors ${
              tableTheme === 'clasico'
                ? 'bg-[#16b84e] text-white shadow'
                : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            🏓 Ping Pong 3D
          </button>
          <button
            type="button"
            onClick={() => setTableTheme('hielo')}
            className={`${fullscreen ? 'min-h-[28px] px-2.5 text-[11px]' : 'min-h-[36px] px-3.5 text-xs'} py-1 rounded-xl font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors ${
              tableTheme === 'hielo'
                ? 'bg-sky-500 text-white shadow'
                : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            <Snowflake className="w-3.5 h-3.5" />
            <span>Disco de Hielo (Hockey)</span>
          </button>
        </div>
      </div>

      {/* Prominent Retro Arcade LED Scoreboard */}
      <div className={`rounded-2xl bg-gradient-to-b from-[#0b1218] to-[#111c24] text-white ${fullscreen ? 'shrink-0 px-2.5 py-1' : 'p-3.5 sm:p-4'} border-2 border-slate-700/80 shadow-[0_8px_24px_rgba(0,0,0,0.38)]`}>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
          <div
            className={`rounded-2xl px-3 py-2 border transition-all ${
              lastScorer === 'p1'
                ? 'bg-amber-500/25 border-[#ffd62e] shadow-[0_0_18px_rgba(239, 51, 64,0.45)]'
                : 'bg-black/40 border-amber-500/35'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#ffd62e] shrink-0" />
              <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wide text-amber-300 truncate">
                P1 · {player1Name}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-0.5">
              <span className="font-mono text-3xl sm:text-5xl font-black tabular-nums leading-none text-[#ffd62e]">
                {String(scores.s1).padStart(2, '0')}
              </span>
              {lastScorer === 'p1' ? (
                <span className="text-[10px] font-black uppercase text-[#ffd62e] animate-pulse">+1</span>
              ) : myPaddleSide === 'p1' ? (
                <span className="text-[10px] font-bold text-emerald-400">tú</span>
              ) : null}
            </div>
          </div>

          <div className="text-center px-1.5 sm:px-2">
            <p className="text-[10px] uppercase tracking-[0.2em] font-black text-emerald-400">
              {tableTheme === 'hielo' ? 'Hielo' : 'Mesa 3D'}
            </p>
            <p className="font-mono text-lg sm:text-2xl font-black text-slate-400 leading-tight">VS</p>
            <p className="text-[10px] font-bold text-slate-400 whitespace-nowrap">A {WIN_SCORE} pts</p>
          </div>

          <div
            className={`rounded-2xl px-3 py-2 border transition-all text-right ${
              lastScorer === 'p2'
                ? 'bg-sky-500/25 border-[#38bdf8] shadow-[0_0_18px_rgba(56,189,248,0.45)]'
                : 'bg-black/40 border-sky-500/35'
            }`}
          >
            <div className="flex items-center justify-end gap-1.5 min-w-0">
              <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wide text-sky-300 truncate">
                {player2Name} · P2
              </span>
              <span className="w-2.5 h-2.5 rounded-sm bg-[#38bdf8] shrink-0" />
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-0.5 flex-row-reverse">
              <span className="font-mono text-3xl sm:text-5xl font-black tabular-nums leading-none text-[#38bdf8]">
                {String(scores.s2).padStart(2, '0')}
              </span>
              {lastScorer === 'p2' ? (
                <span className="text-[10px] font-black uppercase text-[#38bdf8] animate-pulse">+1</span>
              ) : myPaddleSide === 'p2' ? (
                <span className="text-[10px] font-bold text-emerald-400">tú</span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Difficulty & Actions */}
      {mode === 'cpu' && !fullscreen && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Nivel CPU:</span>
            {(['suave', 'medio', 'pro'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setCpuLevel(lvl)}
                className={`min-h-[34px] px-3 py-1 rounded-lg font-bold cursor-pointer ${
                  cpuLevel === lvl
                    ? 'bg-[#16b84e] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {phase === 'playing' ? (
              <button
                type="button"
                onClick={() => {
                  stateRef.current.phase = 'paused';
                  setPhase('paused');
                }}
                className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>pausar</span>
              </button>
            ) : phase === 'paused' ? (
              <button
                type="button"
                onClick={() => {
                  stateRef.current.phase = 'playing';
                  setPhase('playing');
                }}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-[#16b84e] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>seguir</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => resetMatch(false)}
              className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>reiniciar</span>
            </button>
          </div>
        </div>
      )}

      {/* 3D Framed Playfield */}
      <div className={`rounded-[20px] p-1.5 bg-gradient-to-b from-slate-600 via-slate-800 to-slate-950 shadow-[0_18px_36px_rgba(0,0,0,0.55)] ${fullscreen ? 'flex-1 min-h-0 flex items-center justify-center' : ''}`}>
        <div className={`relative rounded-xl overflow-hidden border-2 border-slate-900 bg-[#0c3b22] ${fullscreen ? 'w-full h-full flex items-center justify-center' : ''}`}>
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            onMouseMove={(e) => handlePointerMove(e.clientY)}
            onTouchMove={(e) => {
              if (e.touches[0]) handlePointerMove(e.touches[0].clientY);
            }}
            className={`${fullscreen ? 'w-full h-full object-contain' : 'w-full h-auto'} block touch-none select-none cursor-ns-resize`}
          />

          {phase === 'ready' && (
            <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center p-6 text-center text-white space-y-4">
              <p className="font-display text-2xl font-extrabold">
                {tableTheme === 'hielo' ? 'Disco de Hielo (Air Hockey)' : 'Ping Pong 3D SNES'} · A {WIN_SCORE}
              </p>
              <p className="text-xs sm:text-sm text-emerald-100 max-w-md">
                Desliza el dedo sobre la mesa o usa las flechas ↑/↓, W/S o los botones inferiores.
              </p>
              <button
                type="button"
                onClick={() => resetMatch(false)}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>empezar partido</span>
              </button>
            </div>
          )}

          {phase === 'finished' && (
            <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center p-6 text-center text-white space-y-3">
              <Trophy className="w-10 h-10 text-[#ffd62e]" />
              <h3 className="font-display text-2xl font-extrabold">Ganó {winnerName}</h3>
              <p className="font-mono text-sm text-emerald-200 tabular-nums">
                Marcador final: {scores.s1} - {scores.s2}
              </p>
              <button
                type="button"
                onClick={() => resetMatch(true)}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>revancha</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Unified SNES Gamepad Controller */}
      <RetroGamepad
        fullscreen={fullscreen}
        paused={phase === 'paused'}
        centerLabel={phase === 'paused' ? 'EN PAUSA' : `${scores.s1} - ${scores.s2}`}
        onStart={() => {
          if (phase === 'paused') {
            stateRef.current.phase = 'playing';
            setPhase('playing');
          } else if (phase === 'ready') {
            stateRef.current.phase = 'playing';
            setPhase('playing');
          } else {
            resetMatch(phase === 'finished');
          }
        }}
        onPause={() => {
          if (phase === 'playing') {
            stateRef.current.phase = 'paused';
            setPhase('paused');
          } else if (phase === 'paused') {
            stateRef.current.phase = 'playing';
            setPhase('playing');
          }
        }}
        dpadLabels={{ up: 'Subir paleta', down: 'Bajar paleta', left: 'Subir', right: 'Bajar' }}
        onDirectionHoldStart={(dir) => {
          if (dir === 'up' || dir === 'left') stateRef.current.keys.up = true;
          if (dir === 'down' || dir === 'right') stateRef.current.keys.down = true;
        }}
        onDirectionHoldEnd={(dir) => {
          if (dir === 'up' || dir === 'left') stateRef.current.keys.up = false;
          if (dir === 'down' || dir === 'right') stateRef.current.keys.down = false;
        }}
        actions={[
          {
            id: 'up',
            label: 'Subir',
            icon: <ArrowUp className="w-4 h-4" />,
            colorClass: fullscreen
              ? 'bg-[#16b84e]/55 hover:bg-[#16b84e]/85 border-emerald-200/80 text-white'
              : 'bg-[#16b84e] hover:bg-[#1ed45b] border-emerald-200 text-white',
            onHoldStart: () => { stateRef.current.keys.up = true; },
            onHoldEnd: () => { stateRef.current.keys.up = false; },
          },
          {
            id: 'down',
            label: 'Bajar',
            icon: <ArrowDown className="w-4 h-4" />,
            colorClass: fullscreen
              ? 'bg-sky-600/55 hover:bg-sky-500/85 border-sky-200/80 text-white'
              : 'bg-sky-600 hover:bg-sky-500 border-sky-200 text-white',
            onHoldStart: () => { stateRef.current.keys.down = true; },
            onHoldEnd: () => { stateRef.current.keys.down = false; },
          },
          {
            id: 'pause',
            label: phase === 'paused' ? 'Seguir' : 'Pausa',
            icon: phase === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />,
            disabled: mode !== 'cpu' || (phase !== 'playing' && phase !== 'paused'),
            onPress: () => {
              const next = phase === 'playing' ? 'paused' : 'playing';
              stateRef.current.phase = next;
              setPhase(next);
            },
          },
          {
            id: 'theme',
            label: tableTheme === 'hielo' ? 'Verde' : 'Hielo',
            icon: <Snowflake className="w-4 h-4" />,
            onPress: () => setTableTheme((t) => (t === 'clasico' ? 'hielo' : 'clasico')),
          },
          {
            id: 'restart',
            label: phase === 'finished' ? 'Revancha' : 'Saque',
            icon: <RotateCcw className="w-4 h-4" />,
            colorClass: fullscreen
              ? 'bg-[#ffd62e]/60 hover:bg-[#ffd62e]/90 border-white text-slate-950'
              : 'bg-[#ffd62e] hover:bg-amber-400 border-white text-slate-950',
            onPress: () => resetMatch(phase === 'finished'),
          },
        ]}
      />
    </div>
  );
};
