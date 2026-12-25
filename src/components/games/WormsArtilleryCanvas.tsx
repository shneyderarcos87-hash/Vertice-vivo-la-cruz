import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Bomb, Clock, Crosshair, RotateCcw, Shield, Trophy, Wind } from 'lucide-react';
import { RetroGamepad } from './RetroGamepad';

interface WormsArtilleryCanvasProps {
  onMatchFinish: (result: 'win' | 'loss', score: number) => void;
  fullscreen?: boolean;
}

const W = 1140;
const H = 410;
const GRAVITY = 355;
const TURN_SECONDS = 30;

type BombKind = 'rapida' | 'bazooka' | 'pesada' | 'dinamita' | 'remota';

const BOMB_TYPES: Record<
  BombKind,
  { label: string; fuseSec: number; radius: number; maxDmg: number; speedMult: number; color: string; short: string; timerTag: string }
> = {
  rapida: {
    label: 'Bazooka rápida',
    short: 'Rápida',
    timerTag: '3s',
    fuseSec: 3,
    radius: 26,
    maxDmg: 32,
    speedMult: 1.08,
    color: '#38bdf8',
  },
  bazooka: {
    label: 'Bazooka media',
    short: 'Media',
    timerTag: '10s',
    fuseSec: 10,
    radius: 38,
    maxDmg: 52,
    speedMult: 1.0,
    color: '#ffd62e',
  },
  pesada: {
    label: 'Bazooka pesada',
    short: 'Pesada',
    timerTag: 'Impacto',
    fuseSec: 0, // instant impact plum!
    radius: 54,
    maxDmg: 74,
    speedMult: 0.9,
    color: '#f97316',
  },
  dinamita: {
    label: 'Dinamita',
    short: 'Dinamita',
    timerTag: '5s',
    fuseSec: 5,
    radius: 68,
    maxDmg: 88,
    speedMult: 0.84,
    color: '#ffd62e',
  },
  remota: {
    label: 'Bomba remota',
    short: 'Remota',
    timerTag: 'FIRE',
    fuseSec: 999,
    radius: 62,
    maxDmg: 82,
    speedMult: 0.94,
    color: '#a855f7',
  },
};

const INITIAL_AMMO: Record<BombKind, number> = {
  rapida: 5,
  bazooka: 5,
  pesada: 5,
  dinamita: 5,
  remota: 5,
};

interface WormUnit {
  id: string;
  label: string; // P1..P5
  team: 'green' | 'red';
  x: number;
  hp: number;
  shield: boolean;
}

interface SupplyCrate {
  id: number;
  x: number;
  y: number;
  kind: 'shield' | 'ammo';
  landed: boolean;
}

interface DebrisParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
}

function buildInitialTerrain(): number[] {
  const heights = new Array<number>(W).fill(H * 0.78);
  for (let x = 0; x < W; x += 1) {
    const norm = x / W;
    const base = H * 0.78 + Math.sin(norm * Math.PI * 3.0) * 14;
    const mainPeak = Math.abs(norm - 0.5) < 0.14 ? Math.cos(((norm - 0.5) / 0.14) * (Math.PI / 2)) * 168 : 0;
    const peakLeft = Math.abs(norm - 0.30) < 0.08 ? Math.cos(((norm - 0.30) / 0.08) * (Math.PI / 2)) * 78 : 0;
    const peakRight = Math.abs(norm - 0.70) < 0.08 ? Math.cos(((norm - 0.70) / 0.08) * (Math.PI / 2)) * 82 : 0;
    const foothillLeft = Math.abs(norm - 0.18) < 0.06 ? Math.cos(((norm - 0.18) / 0.06) * (Math.PI / 2)) * 32 : 0;
    const foothillRight = Math.abs(norm - 0.82) < 0.06 ? Math.cos(((norm - 0.82) / 0.06) * (Math.PI / 2)) * 32 : 0;
    heights[x] = Math.max(92, Math.min(H - 22, base - mainPeak - peakLeft - peakRight - foothillLeft - foothillRight));
  }
  return heights;
}

function buildTeams(): WormUnit[] {
  const greens: WormUnit[] = [48, 108, 168, 228, 288].map((x, idx) => ({
    id: `g-${idx}`,
    label: `P${idx + 1}`,
    team: 'green',
    x,
    hp: 100,
    shield: false,
  }));
  const reds: WormUnit[] = [852, 912, 972, 1032, 1092].map((x, idx) => ({
    id: `r-${idx}`,
    label: `P${idx + 1}`,
    team: 'red',
    x,
    hp: 100,
    shield: false,
  }));
  return [...greens, ...reds];
}

export const WormsArtilleryCanvas: React.FC<WormsArtilleryCanvasProps> = ({
  onMatchFinish,
  fullscreen = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const terrainRef = useRef<number[]>(buildInitialTerrain());
  const wormsRef = useRef<WormUnit[]>(buildTeams());
  const cratesRef = useRef<SupplyCrate[]>([]);
  const nextCrateIdRef = useRef(1);
  const activeGreenIdxRef = useRef(0);
  const activeRedIdxRef = useRef(0);
  const turnCountRef = useRef(0);
  const projectileRef = useRef<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    team: 'green' | 'red';
    kind: BombKind;
    fuseLeft: number;
    landed: boolean;
  } | null>(null);
  const explosionRef = useRef<{ x: number; y: number; r: number; life: number } | null>(null);
  const debrisRef = useRef<DebrisParticle[]>([]);
  const chargeTimerRef = useRef<number | null>(null);
  const chargingRef = useRef(false);
  const powerRef = useRef(20);

  const [angle, setAngle] = useState(48);
  const [chargePower, setChargePower] = useState(20);
  const [isCharging, setIsCharging] = useState(false);
  const [selectedBomb, setSelectedBomb] = useState<BombKind>('bazooka');
  const [ammo, setAmmo] = useState<Record<BombKind, number>>({ ...INITIAL_AMMO });
  const [turnTimeLeft, setTurnTimeLeft] = useState(TURN_SECONDS);
  const [wind, setWind] = useState(() => Math.round((Math.random() - 0.5) * 26));
  const [turn, setTurn] = useState<'green' | 'red' | 'flying' | 'remote_wait' | 'done'>('green');
  const [greenAlive, setGreenAlive] = useState(5);
  const [redAlive, setRedAlive] = useState(5);
  const [greenHpPct, setGreenHpPct] = useState(100);
  const [redHpPct, setRedHpPct] = useState(100);
  const [log, setLog] = useState('Mueve tu gusano (P1–P5), ajusta el Medidor de grados y mantén DISPARAR. ¡Recoge las Ayudas!');

  const getActiveWorm = useCallback((team: 'green' | 'red'): WormUnit | null => {
    const list = wormsRef.current.filter((w) => w.team === team && w.hp > 0);
    if (list.length === 0) return null;
    const idx = team === 'green' ? activeGreenIdxRef.current % list.length : activeRedIdxRef.current % list.length;
    return list[idx];
  }, []);

  const syncTeamStats = () => {
    const greens = wormsRef.current.filter((w) => w.team === 'green');
    const reds = wormsRef.current.filter((w) => w.team === 'red');
    const gAlive = greens.filter((w) => w.hp > 0).length;
    const rAlive = reds.filter((w) => w.hp > 0).length;
    const gHp = Math.round(greens.reduce((s, w) => s + w.hp, 0) / 5);
    const rHp = Math.round(reds.reduce((s, w) => s + w.hp, 0) / 5);
    setGreenAlive(gAlive);
    setRedAlive(rAlive);
    setGreenHpPct(gHp);
    setRedHpPct(rHp);
    return { gAlive, rAlive };
  };

  const maybeSpawnCrate = useCallback(() => {
    if (cratesRef.current.length >= 2) return;
    if (turnCountRef.current % 2 === 1 || cratesRef.current.length === 0) {
      const kind: 'shield' | 'ammo' = Math.random() < 0.5 ? 'shield' : 'ammo';
      cratesRef.current.push({
        id: nextCrateIdRef.current++,
        x: 110 + Math.random() * (W - 220),
        y: 22,
        kind,
        landed: false,
      });
    }
  }, []);

  const collectCrateFor = useCallback((worm: WormUnit, crate: SupplyCrate) => {
    if (crate.kind === 'shield') {
      worm.shield = true;
      setLog(`🛡️ ¡${worm.team === 'green' ? 'Verde' : 'Rojo'} ${worm.label} recogió un Escudo protector!`);
    } else {
      if (worm.team === 'green') {
        setAmmo((prev) => ({
          rapida: prev.rapida + 2,
          bazooka: prev.bazooka + 2,
          pesada: prev.pesada + 2,
          dinamita: prev.dinamita + 2,
          remota: prev.remota + 2,
        }));
      }
      setLog(`🎁 ¡Ayuda recogida por ${worm.label}! +2 Munición en todas las armas.`);
    }
  }, []);

  const spawnDebris = (cx: number, cy: number, color: string) => {
    const arr: DebrisParticle[] = [];
    for (let i = 0; i < 24; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 190;
      arr.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 70,
        color: i % 3 === 0 ? '#78350f' : i % 3 === 1 ? '#ffd62e' : color,
        size: 2.5 + Math.random() * 4.5,
        life: 1,
      });
    }
    debrisRef.current = arr;
  };

  const carveCrater = (cx: number, cy: number, radius: number) => {
    const t = terrainRef.current;
    const startX = Math.max(0, Math.floor(cx - radius));
    const endX = Math.min(W - 1, Math.ceil(cx + radius));
    for (let x = startX; x <= endX; x += 1) {
      const dx = x - cx;
      const chord = Math.sqrt(Math.max(0, radius * radius - dx * dx));
      const craterBottom = cy + chord * 0.92;
      if (t[x] < craterBottom) {
        t[x] = Math.min(H - 10, craterBottom);
      }
    }
  };

  const applyDamage = useCallback(
    (cx: number, cy: number, kind: BombKind) => {
      const bCfg = BOMB_TYPES[kind];
      const t = terrainRef.current;
      wormsRef.current.forEach((w) => {
        if (w.hp <= 0) return;
        const wy = t[Math.round(w.x)] - 8;
        const dist = Math.hypot(w.x - cx, wy - cy);
        if (dist < bCfg.radius * 1.54) {
          if (w.shield) {
            w.shield = false;
            setLog(`🛡️ ¡El Escudo de ${w.label} absorbió la explosión!`);
            return;
          }
          const dmg = Math.round((1 - dist / (bCfg.radius * 1.54)) * bCfg.maxDmg);
          w.hp = Math.max(0, w.hp - Math.max(8, dmg));
        }
      });
      const { gAlive, rAlive } = syncTeamStats();

      if (rAlive === 0) {
        setTurn('done');
        setLog('¡Ganó el Equipo Verde! Destruyeron a los 5 gusanos rivales.');
        onMatchFinish('win', gAlive * 130);
        return true;
      }
      if (gAlive === 0) {
        setTurn('done');
        setLog('Ganó el Equipo Rojo. ¡Prueba revancha!');
        onMatchFinish('loss', (5 - rAlive) * 65);
        return true;
      }
      return false;
    },
    [onMatchFinish]
  );

  const fireFrom = useCallback(
    (team: 'green' | 'red', shotAngleDeg: number, shotPower: number, kind: BombKind) => {
      const shooter = getActiveWorm(team);
      if (!shooter) return;
      const bCfg = BOMB_TYPES[kind];
      const rad = (shotAngleDeg * Math.PI) / 180;
      const speed = (205 + shotPower * 5.2) * bCfg.speedMult;
      const dir = team === 'green' ? 1 : -1;

      if (team === 'green') {
        setAmmo((prev) => {
          const updated = { ...prev, [kind]: Math.max(0, prev[kind] - 1) };
          if (updated[kind] === 0) {
            const nextKey = (Object.keys(updated) as BombKind[]).find((k) => updated[k] > 0);
            if (nextKey) setSelectedBomb(nextKey);
          }
          return updated;
        });
      }

      projectileRef.current = {
        x: shooter.x + dir * 12,
        y: terrainRef.current[Math.round(shooter.x)] - 14,
        vx: Math.cos(rad) * speed * dir,
        vy: -Math.sin(rad) * speed,
        team,
        kind,
        fuseLeft: bCfg.fuseSec,
        landed: false,
      };
      setTurn(kind === 'remota' && team === 'green' ? 'remote_wait' : 'flying');
      if (kind === 'remota' && team === 'green') {
        setLog('¡Bomba remota lanzada! Pulsa el botón FIRE cuando quieras detonarla.');
      } else if (kind === 'pesada') {
        setLog('¡Pesada en vuelo! Explota al instante al tocar el objetivo (¡plum!).');
      }
    },
    [getActiveWorm]
  );

  const startCpuTurn = useCallback(() => {
    setTurn('red');
    window.setTimeout(() => {
      const kinds: BombKind[] = ['bazooka', 'rapida', 'pesada'];
      const cpuKind = kinds[Math.floor(Math.random() * kinds.length)];
      const cpuAngle = 40 + Math.random() * 28;
      const cpuPow = 60 + Math.random() * 35;
      fireFrom('red', cpuAngle, cpuPow, cpuKind);
    }, 650);
  }, [fireFrom]);

  const detonateProjectileNow = useCallback(() => {
    const proj = projectileRef.current;
    if (!proj) return;
    const bCfg = BOMB_TYPES[proj.kind];
    const blastX = Math.max(0, Math.min(W - 1, proj.x));
    const blastY = Math.max(0, Math.min(H - 1, proj.y));
    const usedTeam = proj.team;
    const usedKind = proj.kind;
    projectileRef.current = null;

    // Shooting a crate collects it for the active shooter
    const activeShooter = getActiveWorm(usedTeam);
    if (activeShooter) {
      cratesRef.current = cratesRef.current.filter((c) => {
        if (Math.hypot(c.x - blastX, c.y - blastY) < bCfg.radius + 18) {
          collectCrateFor(activeShooter, c);
          return false;
        }
        return true;
      });
    }

    carveCrater(blastX, blastY, bCfg.radius);
    explosionRef.current = { x: blastX, y: blastY, r: bCfg.radius, life: 1 };
    spawnDebris(blastX, blastY, bCfg.color);
    const ended = applyDamage(blastX, blastY, usedKind);
    if (ended) return;

    turnCountRef.current += 1;
    maybeSpawnCrate();

    if (usedTeam === 'green') {
      activeGreenIdxRef.current += 1;
      setLog(`¡Explosión de ${bCfg.label}! Turno del Equipo Rojo...`);
      startCpuTurn();
    } else {
      activeRedIdxRef.current += 1;
      setWind(Math.round((Math.random() - 0.5) * 26));
      setTurnTimeLeft(TURN_SECONDS);
      setLog('¡Tu turno, Equipo Verde! Tienes 30s para moverte y disparar.');
      setTurn('green');
    }
  }, [applyDamage, collectCrateFor, getActiveWorm, maybeSpawnCrate, startCpuTurn]);

  // 30-second turn timer for player green
  useEffect(() => {
    if (turn !== 'green') return;
    const timerId = window.setInterval(() => {
      setTurnTimeLeft((prev) => {
        if (prev <= 1) {
          activeGreenIdxRef.current += 1;
          setLog('⏰ ¡Se acabó el tiempo (30s)! Turno del Equipo Rojo...');
          startCpuTurn();
          return TURN_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [turn, startCpuTurn]);

  // Move active green worm left/right along slopes & collect crates
  const moveActiveWorm = useCallback(
    (dx: number) => {
      if (turn !== 'green') return;
      const active = getActiveWorm('green');
      if (!active) return;
      const nextX = Math.max(18, Math.min(W - 18, active.x + dx));
      const t = terrainRef.current;
      if (t[Math.round(active.x)] - t[Math.round(nextX)] < 20) {
        active.x = nextX;
        const wy = t[Math.round(active.x)];
        cratesRef.current = cratesRef.current.filter((c) => {
          if (Math.hypot(c.x - active.x, c.y - wy) < 26) {
            collectCrateFor(active, c);
            return false;
          }
          return true;
        });
      }
    },
    [collectCrateFor, getActiveWorm, turn]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (turn !== 'green') return;
      if (e.key === 'ArrowLeft') moveActiveWorm(-8);
      if (e.key === 'ArrowRight') moveActiveWorm(8);
      if (e.key === 'ArrowUp') setAngle((a) => Math.min(85, a + 2));
      if (e.key === 'ArrowDown') setAngle((a) => Math.max(10, a - 2));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moveActiveWorm, turn]);

  // Smooth hold-to-charge power handlers
  const beginCharge = () => {
    if (turn !== 'green' || chargingRef.current) return;
    if (ammo[selectedBomb] <= 0) {
      setLog('¡Sin munición en esta arma! Elige otra o recoge una Ayuda.');
      return;
    }
    chargingRef.current = true;
    setIsCharging(true);
    powerRef.current = 18;
    setChargePower(18);
    chargeTimerRef.current = window.setInterval(() => {
      powerRef.current = Math.min(100, powerRef.current + 1.8);
      setChargePower(Math.round(powerRef.current));
    }, 24);
  };

  const releaseChargeAndFire = () => {
    if (!chargingRef.current) return;
    chargingRef.current = false;
    setIsCharging(false);
    if (chargeTimerRef.current) {
      window.clearInterval(chargeTimerRef.current);
      chargeTimerRef.current = null;
    }
    fireFrom('green', angle, powerRef.current, selectedBomb);
  };

  useEffect(() => {
    return () => {
      if (chargeTimerRef.current) window.clearInterval(chargeTimerRef.current);
    };
  }, []);

  // Draw shaded 2.5D segmented worm sprite + P1..P5 label + Shield ring
  const drawWormSprite = (
    ctx: CanvasRenderingContext2D,
    w: WormUnit,
    wy: number,
    isCurrent: boolean,
    aimAngleDeg: number
  ) => {
    const dir = w.team === 'green' ? 1 : -1;
    const lightCol = w.team === 'green' ? '#86efac' : '#fca5a5';
    const midCol = w.team === 'green' ? '#22c55e' : '#ef4444';
    const darkCol = w.team === 'green' ? '#14532d' : '#7f1d1d';
    const bandColor = w.team === 'green' ? '#ffd62e' : '#f8fafc';

    // Ground contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(w.x, wy + 1, 11, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shield bubble if active
    if (w.shield) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.beginPath();
      ctx.arc(w.x, wy - 10, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (isCurrent) {
      ctx.fillStyle = '#ffd62e';
      ctx.beginPath();
      ctx.moveTo(w.x, wy - 44);
      ctx.lineTo(w.x - 5.5, wy - 52);
      ctx.lineTo(w.x + 5.5, wy - 52);
      ctx.fill();
    }

    const segments = [
      { ox: -dir * 8.5, oy: -3, r: 3.6 },
      { ox: -dir * 4.5, oy: -4.8, r: 4.3 },
      { ox: -dir * 0.8, oy: -8, r: 5.0 },
      { ox: dir * 1.2, oy: -13.2, r: 5.8 },
    ];

    segments.forEach((seg) => {
      const gx = w.x + seg.ox;
      const gy = wy + seg.oy;
      const grad = ctx.createRadialGradient(gx - seg.r * 0.3, gy - seg.r * 0.35, 0.5, gx, gy, seg.r);
      grad.addColorStop(0, lightCol);
      grad.addColorStop(0.55, midCol);
      grad.addColorStop(1, darkCol);
      ctx.fillStyle = grad;
      ctx.strokeStyle = darkCol;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(gx, gy, seg.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Headband
    ctx.strokeStyle = bandColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(w.x + dir * 1.2 - 5.2, wy - 15.2);
    ctx.lineTo(w.x + dir * 1.2 + 5.2, wy - 15.2);
    ctx.stroke();

    // Eyes
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(w.x + dir * 3.8, wy - 13.5, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(w.x + dir * 4.5, wy - 13.5, 1, 0, Math.PI * 2);
    ctx.fill();

    // Bazooka launcher
    if (isCurrent) {
      const rad = (aimAngleDeg * Math.PI) / 180;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w.x - dir * 3, wy - 10);
      ctx.lineTo(w.x + Math.cos(rad) * 16 * dir, wy - 10 - Math.sin(rad) * 16);
      ctx.stroke();
      ctx.strokeStyle = '#ffd62e';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Per-worm HP bar + P1..P5 label
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(w.x - 14, wy - 27, 28, 4.5);
    ctx.fillStyle = w.team === 'green' ? '#4ade80' : '#fb7185';
    ctx.fillRect(w.x - 14, wy - 27, (w.hp / 100) * 28, 4.5);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${w.label} · ${w.hp}%`, w.x, wy - 30);
    ctx.textAlign = 'left';
  };

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;

      // Update falling parachute supply crates
      cratesRef.current.forEach((c) => {
        if (!c.landed) {
          c.y += 42 * dt;
          const ix = Math.max(0, Math.min(W - 1, Math.round(c.x)));
          if (c.y >= terrainRef.current[ix] - 9) {
            c.y = terrainRef.current[ix] - 9;
            c.landed = true;
          }
        } else {
          const ix = Math.max(0, Math.min(W - 1, Math.round(c.x)));
          if (c.y < terrainRef.current[ix] - 9) {
            c.landed = false;
          }
        }
      });

      const proj = projectileRef.current;
      if (proj) {
        const bCfg = BOMB_TYPES[proj.kind];

        if (!proj.landed) {
          proj.vx += wind * 1.45 * dt;
          proj.vy += GRAVITY * dt;
          proj.x += proj.vx * dt;
          proj.y += proj.vy * dt;
        } else if (proj.kind !== 'remota') {
          proj.fuseLeft -= dt;
        }

        const ix = Math.round(proj.x);
        const outOfBounds = proj.x < -12 || proj.x >= W + 12 || proj.y > H + 12;
        const hitGround = ix >= 0 && ix < W && proj.y >= terrainRef.current[ix];
        const hitWorm = wormsRef.current.some((w) => {
          if (w.hp <= 0) return false;
          const wy = terrainRef.current[Math.round(w.x)] - 8;
          return Math.hypot(w.x - proj.x, wy - proj.y) < 12;
        });

        let shouldDetonate = false;
        if (outOfBounds) {
          shouldDetonate = true;
        } else if (proj.kind === 'remota') {
          if (hitGround && !proj.landed) {
            proj.y = terrainRef.current[Math.max(0, Math.min(W - 1, ix))] - 5;
            if (Math.abs(proj.vy) > 105) {
              proj.vy = -proj.vy * 0.34;
              proj.vx = proj.vx * 0.44;
            } else {
              proj.landed = true;
              proj.vx = 0;
              proj.vy = 0;
            }
          }
        } else if (bCfg.fuseSec === 0) {
          if (hitGround || hitWorm) shouldDetonate = true;
        } else {
          if (hitGround && !proj.landed) {
            proj.y = terrainRef.current[Math.max(0, Math.min(W - 1, ix))] - 4;
            if (Math.abs(proj.vy) > 105) {
              proj.vy = -proj.vy * 0.38;
              proj.vx = proj.vx * 0.52;
            } else {
              proj.landed = true;
              proj.vx = 0;
              proj.vy = 0;
            }
          }
          if (proj.landed && proj.fuseLeft <= 0) shouldDetonate = true;
        }

        if (shouldDetonate) {
          detonateProjectileNow();
        }
      }

      if (explosionRef.current) {
        explosionRef.current.life -= dt * 1.9;
        if (explosionRef.current.life <= 0) explosionRef.current = null;
      }

      if (debrisRef.current.length > 0) {
        debrisRef.current = debrisRef.current
          .map((d) => ({
            ...d,
            vy: d.vy + 290 * dt,
            x: d.x + d.vx * dt,
            y: d.y + d.vy * dt,
            life: d.life - dt * 1.2,
          }))
          .filter((d) => d.life > 0);
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#0369a1');
        sky.addColorStop(0.62, '#38bdf8');
        sky.addColorStop(1, '#e0f2fe');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Clouds
        ctx.fillStyle = 'rgba(255,255,255,0.48)';
        ctx.beginPath();
        ctx.ellipse(190, 62, 62, 19, 0, 0, Math.PI * 2);
        ctx.ellipse(570, 48, 86, 22, 0, 0, Math.PI * 2);
        ctx.ellipse(930, 74, 58, 17, 0, 0, Math.PI * 2);
        ctx.fill();

        const t = terrainRef.current;
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x < W; x += 1) ctx.lineTo(x, t[x]);
        ctx.lineTo(W, H);
        ctx.closePath();
        const groundGrad = ctx.createLinearGradient(0, 90, 0, H);
        groundGrad.addColorStop(0, '#92400e');
        groundGrad.addColorStop(0.5, '#451a03');
        groundGrad.addColorStop(1, '#1c1917');
        ctx.fillStyle = groundGrad;
        ctx.fill();

        ctx.strokeStyle = '#16a34a';
        ctx.lineWidth = 5;
        ctx.beginPath();
        for (let x = 0; x < W; x += 2) {
          if (x === 0) ctx.moveTo(x, t[x]);
          else ctx.lineTo(x, t[x]);
        }
        ctx.stroke();

        // Draw falling parachute supply crates (Ayudas)
        cratesRef.current.forEach((c) => {
          if (!c.landed) {
            // Parachute canopy + cords
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(c.x - 10, c.y - 16);
            ctx.lineTo(c.x - 5, c.y - 6);
            ctx.moveTo(c.x + 10, c.y - 16);
            ctx.lineTo(c.x + 5, c.y - 6);
            ctx.stroke();
            ctx.fillStyle = '#fee2e2';
            ctx.beginPath();
            ctx.arc(c.x, c.y - 16, 11, Math.PI, 0);
            ctx.fill();
          }
          ctx.fillStyle = c.kind === 'shield' ? '#0284c7' : '#d97706';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.6;
          ctx.fillRect(c.x - 8, c.y - 8, 16, 16);
          ctx.strokeRect(c.x - 8, c.y - 8, 16, 16);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(c.kind === 'shield' ? 'S' : '+', c.x, c.y + 3);
          ctx.textAlign = 'left';
        });

        // Aiming arc previews using current hold-charge power
        if (turn === 'green') {
          const shooter = getActiveWorm('green');
          if (shooter) {
            const bCfg = BOMB_TYPES[selectedBomb];
            const rad = (angle * Math.PI) / 180;
            const previewPower = isCharging ? powerRef.current : 56;
            const speed = (205 + previewPower * 5.2) * bCfg.speedMult;
            let px = shooter.x + 12;
            let py = t[Math.round(shooter.x)] - 14;
            let vx = Math.cos(rad) * speed;
            let vy = -Math.sin(rad) * speed;
            for (let step = 0; step < 24; step += 1) {
              const dtSim = 0.052;
              vx += wind * 1.45 * dtSim;
              vy += GRAVITY * dtSim;
              px += vx * dtSim;
              py += vy * dtSim;
              if (px < 0 || px >= W || py > H) break;
              ctx.fillStyle = isCharging
                ? `rgba(239, 51, 64,${Math.max(0.25, 1 - step * 0.032)})`
                : `rgba(255,255,255,${Math.max(0.22, 0.9 - step * 0.032)})`;
              ctx.beginPath();
              ctx.arc(px, py, Math.max(1.8, 4 - step * 0.11), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        const activeG = getActiveWorm('green');
        wormsRef.current.forEach((w) => {
          if (w.hp <= 0) return;
          drawWormSprite(ctx, w, t[Math.round(w.x)], turn === 'green' && activeG?.id === w.id, angle);
        });

        // Draw projectile with live countdown
        if (proj) {
          const bCfg = BOMB_TYPES[proj.kind];
          ctx.fillStyle = bCfg.color;
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(proj.x, proj.y, proj.kind === 'dinamita' || proj.kind === 'remota' ? 7 : 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          if (proj.kind === 'remota') {
            ctx.strokeStyle = '#e9d5ff';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(proj.x, proj.y, 12 + Math.sin(now * 0.02) * 3, 0, Math.PI * 2);
            ctx.stroke();
          } else if (proj.landed && proj.fuseLeft > 0) {
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(proj.x - 13, proj.y - 22, 26, 13);
            ctx.fillStyle = '#ffd62e';
            ctx.font = 'bold 9px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`${proj.fuseLeft.toFixed(1)}s`, proj.x, proj.y - 12);
            ctx.textAlign = 'left';
          }
        }

        // Rich multi-layer explosion with shockwave ring
        if (explosionRef.current) {
          const ex = explosionRef.current;
          ctx.strokeStyle = `rgba(255,255,255,${ex.life * 0.85})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(ex.x, ex.y, ex.r * (1.45 - ex.life * 0.45), 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 190, 40, ${ex.life * 0.9})`;
          ctx.beginPath();
          ctx.arc(ex.x, ex.y, ex.r * (1.22 - ex.life * 0.22), 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(239, 51, 64, ${ex.life * 0.6})`;
          ctx.beginPath();
          ctx.arc(ex.x, ex.y, ex.r * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }

        debrisRef.current.forEach((d) => {
          ctx.fillStyle = d.color;
          ctx.globalAlpha = Math.max(0, d.life);
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        });
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [angle, wind, turn, selectedBomb, isCharging, getActiveWorm, detonateProjectileNow]);

  const resetGame = () => {
    terrainRef.current = buildInitialTerrain();
    wormsRef.current = buildTeams();
    cratesRef.current = [];
    turnCountRef.current = 0;
    activeGreenIdxRef.current = 0;
    activeRedIdxRef.current = 0;
    projectileRef.current = null;
    explosionRef.current = null;
    debrisRef.current = [];
    setAmmo({ ...INITIAL_AMMO });
    setSelectedBomb('bazooka');
    setTurnTimeLeft(TURN_SECONDS);
    syncTeamStats();
    setWind(Math.round((Math.random() - 0.5) * 26));
    setTurn('green');
    setLog('¡Mapa amplio reconstruido! P1–P5 verdes vs P1–P5 rojos · 5 municiones por arma.');
  };

  return (
    <div
      className={
        fullscreen
          ? 'w-full h-full flex flex-col justify-between bg-gradient-to-b from-sky-900 via-sky-800 to-emerald-950 p-2 text-white gap-2 overflow-hidden'
          : 'rounded-3xl bg-gradient-to-b from-sky-800 via-sky-700 to-emerald-950 border border-sky-400/50 p-3 sm:p-4 text-white space-y-3 shadow-xl'
      }
    >
      {/* Panoramic Battlefield with Transparent In-Canvas HUD */}
      <div className={`relative w-full mx-auto rounded-2xl overflow-hidden border-2 border-white/30 bg-sky-300 shadow-inner ${fullscreen ? 'flex-1 min-h-0 flex items-center justify-center' : ''}`}>
        <canvas ref={canvasRef} width={W} height={H} className={fullscreen ? 'w-full h-full object-contain block' : 'w-full h-auto block'} />

        <div className="pointer-events-none absolute top-2 inset-x-2 flex items-center justify-between gap-2 text-[10px] sm:text-xs font-extrabold">
          <div className="px-2.5 py-1 rounded-xl bg-emerald-950/70 backdrop-blur-xs border border-emerald-400/50 tabular-nums">
            Verdes: {greenAlive}/5 · {greenHpPct}%
          </div>
          <div className="flex items-center gap-1.5">
            <div className={`px-2.5 py-1 rounded-xl backdrop-blur-xs border inline-flex items-center gap-1 tabular-nums ${
              turn === 'green' && turnTimeLeft <= 8
                ? 'bg-amber-700/85 border-amber-300 animate-pulse'
                : 'bg-slate-950/65 border-white/25'
            }`}>
              <Clock className="w-3.5 h-3.5 text-[#ffd62e]" />
              <span>{turn === 'green' ? `${turnTimeLeft}s` : '--'}</span>
            </div>
            <div className="px-2.5 py-1 rounded-xl bg-slate-950/65 backdrop-blur-xs border border-white/25 inline-flex items-center gap-1 tabular-nums">
              <Wind className="w-3.5 h-3.5 text-[#ffd62e]" />
              <span>{wind > 0 ? `→ +${wind}` : wind < 0 ? `← ${wind}` : '0'}</span>
            </div>
          </div>
          <div className="px-2.5 py-1 rounded-xl bg-amber-950/70 backdrop-blur-xs border border-amber-400/50 tabular-nums">
            Rojos: {redAlive}/5 · {redHpPct}%
          </div>
        </div>

        {turn === 'done' && (
          <div className="absolute inset-0 bg-black/72 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-4 text-center z-20">
            <Trophy className="w-10 h-10 text-[#ffd62e]" />
            <p className="font-display font-extrabold text-xl">{log}</p>
            <button
              type="button"
              onClick={resetGame}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#16b84e] font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Nueva partida 5v5
            </button>
          </div>
        )}
      </div>

      {/* 5-Weapon Arsenal Selector with Ammo Count & Exact Timer Tag */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
        {(Object.keys(BOMB_TYPES) as BombKind[]).map((key) => {
          const b = BOMB_TYPES[key];
          const active = selectedBomb === key;
          const left = ammo[key];
          return (
            <button
              key={key}
              type="button"
              disabled={turn !== 'green' || left <= 0}
              onClick={() => setSelectedBomb(key)}
              className={`min-h-[42px] px-2 py-1 rounded-xl border text-[11px] font-extrabold transition-all cursor-pointer disabled:opacity-40 flex flex-col items-center leading-tight ${
                active
                  ? 'bg-[#ffd62e] text-slate-950 border-white shadow-md'
                  : 'bg-black/30 text-white border-white/20 hover:bg-black/45'
              }`}
            >
              <span>{b.short}</span>
              <span className={`text-[9px] font-mono ${active ? 'text-slate-800' : 'text-amber-200'}`}>
                {b.timerTag} · x{left}
              </span>
            </button>
          );
        })}
      </div>

      {/* Remote Bomb Detonate Trigger (labeled FIRE) */}
      {turn === 'remote_wait' && (
        <button
          type="button"
          onClick={detonateProjectileNow}
          className="w-full min-h-[50px] rounded-2xl bg-purple-600 hover:bg-purple-500 border-2 border-[#ffd62e] text-white font-display font-black text-base tracking-wider shadow-[0_0_24px_rgba(168,85,247,0.75)] animate-pulse flex items-center justify-center gap-2 cursor-pointer"
        >
          <Bomb className="w-5 h-5" />
          <span>FIRE · DETONAR REMOTA</span>
        </button>
      )}

      {/* Controls Row: Move Left/Right + Horizontal Medidor de grados + Hold-to-Charge Fire Button */}
      <div className={`flex flex-wrap items-center justify-between gap-2 sm:gap-3 rounded-2xl p-2.5 sm:p-3 ${fullscreen ? 'bg-black/30 backdrop-blur-xs border border-white/25' : 'bg-black/28'}`}>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={turn !== 'green'}
            onClick={() => moveActiveWorm(-14)}
            aria-label="Mover gusano a la izquierda"
            className="w-11 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/20 flex items-center justify-center cursor-pointer disabled:opacity-40"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            disabled={turn !== 'green'}
            onClick={() => moveActiveWorm(14)}
            aria-label="Mover gusano a la derecha"
            className="w-11 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/20 flex items-center justify-center cursor-pointer disabled:opacity-40"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        {/* Horizontal Medidor de grados */}
        <div className="flex-1 min-w-[200px] bg-slate-950/60 border border-white/15 rounded-xl px-3 py-2 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="text-sky-200 uppercase tracking-wider">Medidor de grados</span>
            <span className="text-[#ffd62e] font-mono text-xs tabular-nums">{angle}°</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAngle((a) => Math.max(10, a - 4))}
              className="w-7 h-7 rounded bg-white/15 hover:bg-white/25 text-xs font-black cursor-pointer shrink-0"
            >
              -
            </button>
            <input
              type="range"
              min={10}
              max={85}
              value={angle}
              onChange={(e) => setAngle(Number(e.target.value))}
              aria-label="Medidor de grados"
              className="flex-1 accent-[#ffd62e] cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setAngle((a) => Math.min(85, a + 4))}
              className="w-7 h-7 rounded bg-white/15 hover:bg-white/25 text-xs font-black cursor-pointer shrink-0"
            >
              +
            </button>
          </div>
          <div className="flex justify-between text-[8px] font-mono text-slate-400 px-8">
            <span>10°</span>
            <span>30°</span>
            <span>50°</span>
            <span>70°</span>
            <span>85°</span>
          </div>
        </div>

        {/* Hold-to-Charge Power Bar + Fire Button */}
        <div className="flex-1 min-w-[185px] space-y-1.5">
          <div className="flex justify-between text-[10px] font-bold">
            <span className="text-amber-200">{isCharging ? '¡Suelta para lanzar!' : 'Mantén para cargar fuerza'}</span>
            <span className="tabular-nums text-[#ffd62e]">{chargePower}%</span>
          </div>
          <div className="h-3 rounded-full bg-slate-900 border border-white/20 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#16b84e] via-[#ffd62e] to-[#ffd62e] transition-all duration-75"
              style={{ width: `${chargePower}%` }}
            />
          </div>
          <button
            type="button"
            disabled={turn !== 'green' || ammo[selectedBomb] <= 0}
            onPointerDown={beginCharge}
            onPointerUp={releaseChargeAndFire}
            onPointerLeave={() => {
              if (chargingRef.current) releaseChargeAndFire();
            }}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#ffd62e] hover:bg-amber-600 active:scale-[0.98] text-slate-950 font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 select-none cursor-pointer disabled:opacity-45"
          >
            <Crosshair className="w-4 h-4" />
            <span>
              {turn === 'red'
                ? 'Turno rojo...'
                : turn === 'flying'
                  ? 'En vuelo...'
                  : turn === 'remote_wait'
                    ? 'Pulsa FIRE arriba'
                    : isCharging
                      ? `CARGANDO ${chargePower}%`
                      : `DISPARAR (${BOMB_TYPES[selectedBomb].short})`}
            </span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-100/90 font-semibold">
        <span className="inline-flex items-center gap-1">
          <Shield className="w-3.5 h-3.5 text-sky-300" />
          <span>Ayudas en paracaídas: <b>S</b> Escudo · <b>+</b> +2 Munición</span>
        </span>
        <span className="truncate">{log}</span>
      </div>

      {/* Unified Retro Gamepad Controller */}
      <RetroGamepad
        fullscreen={fullscreen}
        centerLabel={`${angle}° · ${chargePower}%`}
        dpadLabels={{ up: 'Subir ángulo', down: 'Bajar ángulo', left: 'Mover izq.', right: 'Mover der.' }}
        onDirectionPress={(dir) => {
          if (dir === 'left' && turn === 'green') moveActiveWorm(-16);
          if (dir === 'right' && turn === 'green') moveActiveWorm(16);
          if (dir === 'up') setAngle((a) => Math.min(85, a + 4));
          if (dir === 'down') setAngle((a) => Math.max(10, a - 4));
        }}
        actions={[
          {
            id: 'bomb',
            label: 'Bomba',
            sublabel: BOMB_TYPES[selectedBomb].short,
            icon: <Bomb className="w-3.5 h-3.5" />,
            disabled: turn !== 'green',
            onPress: () => {
              const keys = Object.keys(BOMB_TYPES) as BombKind[];
              const curIdx = keys.indexOf(selectedBomb);
              for (let i = 1; i <= keys.length; i++) {
                const candidate = keys[(curIdx + i) % keys.length];
                if (ammo[candidate] > 0) {
                  setSelectedBomb(candidate);
                  break;
                }
              }
            },
          },
          {
            id: 'angle_up',
            label: 'Áng +',
            sublabel: `${angle}°`,
            onPress: () => setAngle((a) => Math.min(85, a + 6)),
          },
          {
            id: 'fire',
            label: turn === 'remote_wait' ? 'Detonar' : isCharging ? `${chargePower}%` : 'Disparo',
            icon: <Crosshair className="w-4 h-4" />,
            disabled: (turn !== 'green' && turn !== 'remote_wait') || (turn === 'green' && ammo[selectedBomb] <= 0),
            colorClass: fullscreen
              ? 'bg-orange-600/60 hover:bg-orange-500/90 border-orange-100 text-white'
              : 'bg-orange-500 hover:bg-orange-400 border-orange-100 text-white',
            onPress: turn === 'remote_wait' ? detonateProjectileNow : undefined,
            onHoldStart: turn === 'green' ? beginCharge : undefined,
            onHoldEnd: turn === 'green' ? () => { if (chargingRef.current) releaseChargeAndFire(); } : undefined,
          },
          {
            id: 'detonate',
            label: 'Remota',
            disabled: turn !== 'remote_wait',
            colorClass: fullscreen
              ? 'bg-purple-600/60 hover:bg-purple-500/90 border-purple-200 text-white'
              : 'bg-purple-600 hover:bg-purple-500 border-purple-200 text-white',
            onPress: detonateProjectileNow,
          },
          {
            id: 'reset',
            label: 'Nueva',
            icon: <RotateCcw className="w-4 h-4" />,
            colorClass: fullscreen
              ? 'bg-[#ffd62e]/60 hover:bg-[#ffd62e]/90 border-white text-slate-950'
              : 'bg-[#ffd62e] hover:bg-amber-400 border-white text-slate-950',
            onPress: resetGame,
          },
        ]}
      />
    </div>
  );
};
