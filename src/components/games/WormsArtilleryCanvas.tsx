import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Bomb, Clock, Crosshair, RotateCcw, Shield, Trophy, Wind } from 'lucide-react';
import { RetroGamepad } from './RetroGamepad';
import { arcadeSfx } from '../../lib/arcadeAudio';
import { showAppPopup } from '../../lib/appNotice';

interface WormsArtilleryCanvasProps {
  onMatchFinish: (result: 'win' | 'loss', score: number) => void;
  fullscreen?: boolean;
  muted?: boolean;
}

const W = 1140;
const H = 410;
const GRAVITY = 355;
const TURN_SECONDS = 30;

type BombKind = 'rapida' | 'bazooka' | 'pesada' | 'dinamita' | 'remota' | 'banana' | 'santa' | 'teledirigido' | 'oveja' | 'metralleta';

const WARZONE_BACKGROUNDS: Array<{ id: string; label: string; src: string }> = [
  { id: 'ocaso', label: 'Ruinas Ocaso', src: '/assets/aistudio/images__8__950f4e61.jpg' },
  { id: 'nuclear', label: 'Nube Nuclear', src: '/assets/aistudio/images__7__9d5f49b2.jpg' },
  { id: 'cristal', label: 'Ciudad Cristal', src: '/assets/aistudio/images__9__ba8fe5b1.jpg' },
];

const BOMB_TYPES: Record<
  BombKind,
  { label: string; fuseSec: number; radius: number; maxDmg: number; speedMult: number; color: string; short: string; timerTag: string; icon: string }
> = {
  rapida: {
    label: 'Granada rápida',
    short: 'Granada',
    timerTag: '3s',
    fuseSec: 3,
    radius: 28,
    maxDmg: 34,
    speedMult: 1.08,
    color: '#38bdf8',
    icon: '/assets/worms/grenade.png',
  },
  bazooka: {
    label: 'Bazooka media',
    short: 'Bazooka',
    timerTag: 'Impacto',
    fuseSec: 0,
    radius: 40,
    maxDmg: 52,
    speedMult: 1.0,
    color: '#ffd62e',
    icon: '/assets/worms/bazooka.png',
  },
  pesada: {
    label: 'Mortero pesado',
    short: 'Mortero',
    timerTag: 'Impacto',
    fuseSec: 0,
    radius: 54,
    maxDmg: 72,
    speedMult: 0.9,
    color: '#f97316',
    icon: '/assets/worms/mortar.png',
  },
  dinamita: {
    label: 'Dinamita',
    short: 'Dinamita',
    timerTag: '4s',
    fuseSec: 4,
    radius: 68,
    maxDmg: 88,
    speedMult: 0.84,
    color: '#ef4444',
    icon: '/assets/worms/dynamite.png',
  },
  remota: {
    label: 'Misil remoto',
    short: 'Remota',
    timerTag: 'FIRE',
    fuseSec: 999,
    radius: 62,
    maxDmg: 82,
    speedMult: 0.94,
    color: '#a855f7',
    icon: '/assets/worms/missile.png',
  },
  banana: {
    label: 'Bomba Banana',
    short: 'Banana',
    timerTag: '3s',
    fuseSec: 3,
    radius: 60,
    maxDmg: 78,
    speedMult: 0.96,
    color: '#facc15',
    icon: '/assets/worms/banana.png',
  },
  santa: {
    label: 'Granada Santa',
    short: 'Santa',
    timerTag: '4s',
    fuseSec: 4,
    radius: 78,
    maxDmg: 95,
    speedMult: 0.86,
    color: '#fde047',
    icon: '/assets/worms/holy.png',
  },
  teledirigido: {
    label: 'Misil Teledirigido',
    short: 'Guiado',
    timerTag: 'Auto',
    fuseSec: 0,
    radius: 56,
    maxDmg: 76,
    speedMult: 0.96,
    color: '#38bdf8',
    icon: '/assets/worms/missile.png',
  },
  oveja: {
    label: 'Oveja Voladora',
    short: 'Oveja',
    timerTag: 'BOOM',
    fuseSec: 0,
    radius: 74,
    maxDmg: 92,
    speedMult: 0.88,
    color: '#f8fafc',
    icon: '/assets/worms/grenade.png',
  },
  metralleta: {
    label: 'Metralleta (4×)',
    short: 'Ráfaga',
    timerTag: '4×',
    fuseSec: 0,
    radius: 26,
    maxDmg: 28,
    speedMult: 1.38,
    color: '#facc15',
    icon: '/assets/worms/bazooka.png',
  },
};

const INITIAL_AMMO: Record<BombKind, number> = {
  rapida: 6,
  bazooka: 6,
  pesada: 4,
  dinamita: 4,
  remota: 4,
  banana: 3,
  santa: 2,
  teledirigido: 3,
  oveja: 2,
  metralleta: 5,
};

interface WormUnit {
  id: string;
  label: string; // P1..P5
  team: 'green' | 'red';
  x: number;
  hp: number;
  shield: boolean;
  hairStyle: 'spiky' | 'afro' | 'mohawk' | 'cap' | 'wavy';
  jumpOffset: number;
  jumpVy: number;
  vx: number;
  crouching: boolean;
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

const HAIR_STYLES: Array<WormUnit['hairStyle']> = ['spiky', 'afro', 'mohawk', 'cap', 'wavy'];

function buildTeams(): WormUnit[] {
  const greens: WormUnit[] = [48, 108, 168, 228, 288].map((x, idx) => ({
    id: `g-${idx}`,
    label: `P${idx + 1}`,
    team: 'green',
    x,
    hp: 100,
    shield: false,
    hairStyle: HAIR_STYLES[idx % HAIR_STYLES.length],
    jumpOffset: 0,
    jumpVy: 0,
    vx: 0,
    crouching: false,
  }));
  const reds: WormUnit[] = [852, 912, 972, 1032, 1092].map((x, idx) => ({
    id: `r-${idx}`,
    label: `P${idx + 1}`,
    team: 'red',
    x,
    hp: 100,
    shield: false,
    hairStyle: HAIR_STYLES[(idx + 2) % HAIR_STYLES.length],
    jumpOffset: 0,
    jumpVy: 0,
    vx: 0,
    crouching: false,
  }));
  return [...greens, ...reds];
}

export const WormsArtilleryCanvas: React.FC<WormsArtilleryCanvasProps> = ({
  onMatchFinish,
  fullscreen = false,
  muted = false,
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
  const [isPaused, setIsPaused] = useState(false);
  const isPausedRef = useRef(false);
  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);
  const [greenAlive, setGreenAlive] = useState(5);
  const [redAlive, setRedAlive] = useState(5);
  const [greenHpPct, setGreenHpPct] = useState(100);
  const [redHpPct, setRedHpPct] = useState(100);
  const [bgId, setBgId] = useState<string>(WARZONE_BACKGROUNDS[0].id);
  const [log, setLog] = useState('World War Worms: mueve tu gusano, elige tu arma y mantén DISPARAR.');

  // Dynamic camera refs (follow bomb + zoom on explosion + ease back out)
  const camRef = useRef({ x: W / 2, y: H / 2, zoom: 1 });
  const zoomFocusRef = useRef<{ x: number; y: number; until: number } | null>(null);
  const dmgPopupsRef = useRef<Array<{ x: number; y: number; text: string; life: number }>>([]);
  const bgImagesRef = useRef<Record<string, HTMLImageElement>>({});
  const weaponImgsRef = useRef<Record<string, HTMLImageElement>>({});
  const bgIdRef = useRef(bgId);
  bgIdRef.current = bgId;

  useEffect(() => {
    WARZONE_BACKGROUNDS.forEach((bg) => {
      const img = new Image();
      img.src = bg.src;
      bgImagesRef.current[bg.id] = img;
    });
    (Object.keys(BOMB_TYPES) as BombKind[]).forEach((k) => {
      const img = new Image();
      img.src = BOMB_TYPES[k].icon;
      weaponImgsRef.current[k] = img;
    });
  }, []);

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
      // Spawn crates strictly on left/right team flanks (never on center peak)
      const onLeftSide = Math.random() < 0.5;
      const x = onLeftSide ? 42 + Math.random() * 225 : W - 267 + Math.random() * 225;
      cratesRef.current.push({
        id: nextCrateIdRef.current++,
        x,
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
          banana: prev.banana + 1,
          santa: prev.santa + 1,
          teledirigido: prev.teledirigido + 1,
          oveja: prev.oveja + 1,
          metralleta: prev.metralleta + 2,
        }));
      }
      setLog(`🎁 ¡Ayuda recogida por ${worm.label}! +Munición en todo el arsenal.`);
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
      const damageRadius = bCfg.radius * 1.95;
      const knockRadius = bCfg.radius * 2.45;
      wormsRef.current.forEach((w) => {
        if (w.hp <= 0) return;
        const ix = Math.max(0, Math.min(W - 1, Math.round(w.x)));
        const wy = t[ix] - 8 - w.jumpOffset;
        const dx = w.x - cx;
        const dy = wy - cy;
        const dist = Math.hypot(dx, dy);
        if (dist < knockRadius) {
          const proximity = Math.max(0.28, 1 - dist / knockRadius);
          const launchDir = Math.abs(dx) < 3 ? (w.team === 'green' ? -1 : 1) : Math.sign(dx);
          const powerScale = 0.9 + bCfg.radius / 58;
          if (dist < damageRadius) {
            if (w.shield) {
              w.shield = false;
              w.vx += launchDir * proximity * 120;
              w.jumpVy = Math.max(w.jumpVy, 145 + proximity * 110);
              w.jumpOffset = Math.max(w.jumpOffset, 3);
              dmgPopupsRef.current.push({ x: w.x, y: wy - 20, text: '🛡️ BLOQ', life: 1.3 });
              setLog(`🛡️ ¡El Escudo de ${w.label} absorbió la explosión!`);
              return;
            }
            const dmg = Math.max(9, Math.round((1 - dist / damageRadius) * bCfg.maxDmg));
            w.hp = Math.max(0, w.hp - dmg);
            dmgPopupsRef.current.push({ x: w.x, y: wy - 18, text: `-${dmg}`, life: 1.4 });
          }
          // Launch worm away from blast so it bounces and takes bounce damage!
          if (w.hp > 0) {
            w.vx += launchDir * proximity * 230 * powerScale;
            w.jumpVy = Math.max(w.jumpVy, 185 + proximity * 255 * Math.min(1.35, powerScale));
            w.jumpOffset = Math.max(w.jumpOffset, 4);
          }
        }
      });
      const { gAlive, rAlive } = syncTeamStats();

      if (rAlive === 0) {
        setTurn('done');
        setLog('¡Ganó el Equipo Verde! Destruyeron a los 5 gusanos rivales.');
        showAppPopup({
          tone: 'victory',
          badge: 'Worms W.M.D.',
          title: '¡GANÓ EL EQUIPO VERDE!',
          body: `Destruyeron a los 5 gusanos rivales · Sobrevivieron ${gAlive}.`,
        });
        onMatchFinish('win', gAlive * 130);
        return true;
      }
      if (gAlive === 0) {
        setTurn('done');
        setLog('Ganó el Equipo Rojo. ¡Prueba revancha!');
        showAppPopup({
          tone: 'defeat',
          badge: 'Worms W.M.D.',
          title: '¡GANÓ EL EQUIPO ROJO!',
          body: 'Eliminaron a todo el Equipo Verde. ¡Pulsa Revancha!',
        });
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

      if (kind === 'metralleta' && team === 'green') {
        // Rapid 4-round burst directly along aiming vector!
        for (let b = 0; b < 4; b += 1) {
          window.setTimeout(() => {
            const bx = shooter.x + dir * (16 + b * 4);
            let px = bx;
            let py = terrainRef.current[Math.max(0, Math.min(W - 1, Math.round(shooter.x)))] - 14;
            let vx = Math.cos(rad) * speed * 1.15 * dir;
            let vy = -Math.sin(rad) * speed * 1.15;
            for (let step = 0; step < 52; step += 1) {
              vy += GRAVITY * 0.025;
              px += vx * 0.025;
              py += vy * 0.025;
              const ix = Math.max(0, Math.min(W - 1, Math.round(px)));
              const hitW = wormsRef.current.some((w) => w.hp > 0 && w.team !== team && Math.hypot(w.x - px, terrainRef.current[Math.round(w.x)] - 8 - py) < 16);
              if (hitW || py >= terrainRef.current[ix] || px < 0 || px >= W) {
                carveCrater(px, py, 20);
                explosionRef.current = { x: px, y: py, r: 22, life: 0.9 };
                zoomFocusRef.current = { x: px, y: py, until: performance.now() + 900 };
                spawnDebris(px, py, '#facc15');
                arcadeSfx.explosion(muted);
                applyDamage(px, py, 'metralleta');
                break;
              }
            }
          }, b * 110);
        }
        setTurn('flying');
        setLog('¡Ráfaga de metralleta disparada (4×)!');
        window.setTimeout(() => {
          const { gAlive, rAlive } = syncTeamStats();
          if (gAlive > 0 && rAlive > 0) {
            activeGreenIdxRef.current += 1;
            setTurn('red');
            window.setTimeout(() => {
              const kinds: BombKind[] = ['bazooka', 'rapida', 'pesada'];
              const cpuKind = kinds[Math.floor(Math.random() * kinds.length)];
              const cpuAngle = 40 + Math.random() * 28;
              const cpuPow = 60 + Math.random() * 35;
              fireFrom('red', cpuAngle, cpuPow, cpuKind);
            }, 600);
          }
        }, 720);
        return;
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
      } else if (kind === 'teledirigido') {
        setLog('¡Misil teledirigido en busca del objetivo!');
      } else if (kind === 'oveja') {
        setLog('¡Beee! ¡Oveja voladora en el aire!');
      } else if (kind === 'pesada') {
        setLog('¡Pesada en vuelo! Explota al instante al tocar el objetivo (¡plum!).');
      }
    },
    [applyDamage, getActiveWorm, muted]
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
    arcadeSfx.explosion(muted);
    explosionRef.current = { x: blastX, y: blastY, r: bCfg.radius, life: 1 };
    zoomFocusRef.current = { x: blastX, y: blastY, until: performance.now() + 1350 };
    spawnDebris(blastX, blastY, bCfg.color);
    const ended = applyDamage(blastX, blastY, usedKind);
    if (ended) return;

    turnCountRef.current += 1;
    maybeSpawnCrate();

    if (usedTeam === 'green') {
      activeGreenIdxRef.current += 1;
      setLog(`¡Explosión de ${bCfg.label}! Turno del Equipo Rojo...`);
      window.setTimeout(() => {
        const { gAlive, rAlive } = syncTeamStats();
        if (gAlive > 0 && rAlive > 0) startCpuTurn();
      }, 900);
    } else {
      activeRedIdxRef.current += 1;
      window.setTimeout(() => {
        const { gAlive, rAlive } = syncTeamStats();
        if (gAlive > 0 && rAlive > 0) {
          setWind(Math.round((Math.random() - 0.5) * 26));
          setTurnTimeLeft(TURN_SECONDS);
          setLog('¡Tu turno, Equipo Verde! Tienes 30s para moverte y disparar.');
          setTurn('green');
        }
      }, 900);
    }
  }, [applyDamage, collectCrateFor, getActiveWorm, maybeSpawnCrate, muted, startCpuTurn]);

  // 30-second turn timer for player green
  useEffect(() => {
    if (turn !== 'green') return;
    const timerId = window.setInterval(() => {
      if (isPausedRef.current) return;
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

  const jumpActiveWorm = useCallback(() => {
    if (turn !== 'green') return;
    const active = getActiveWorm('green');
    if (!active || active.jumpOffset > 1) return;
    active.crouching = false;
    active.jumpVy = 210;
    arcadeSfx.moveClick(muted);
  }, [getActiveWorm, muted, turn]);

  const setCrouchActiveWorm = useCallback(
    (crouch: boolean) => {
      const active = getActiveWorm('green');
      if (!active) return;
      active.crouching = crouch;
    },
    [getActiveWorm]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (turn !== 'green') return;
      if (e.key === 'ArrowLeft') moveActiveWorm(-8);
      if (e.key === 'ArrowRight') moveActiveWorm(8);
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setAngle((a) => Math.min(85, a + 3));
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setAngle((a) => Math.max(10, a - 3));
      }
      if (e.key === ' ') {
        e.preventDefault();
        jumpActiveWorm();
      }
      if (e.key.toLowerCase() === 'q') setAngle((a) => Math.max(10, a - 3));
      if (e.key.toLowerCase() === 'e') setAngle((a) => Math.min(85, a + 3));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [jumpActiveWorm, moveActiveWorm, turn]);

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

  // Draw tombstone for fallen worm
  const drawTombstone = (ctx: CanvasRenderingContext2D, w: WormUnit, groundY: number) => {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(w.x, groundY + 1, 9, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w.x - 7, groundY);
    ctx.lineTo(w.x - 7, groundY - 11);
    ctx.arc(w.x, groundY - 11, 7, Math.PI, 0);
    ctx.lineTo(w.x + 7, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 6.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('RIP', w.x, groundY - 8);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 6px monospace';
    ctx.fillText(w.label, w.x, groundY - 2);
    ctx.restore();
  };

  // Draw shaded 2.5D segmented worm sprite + distinct hairstyle + P1..P5 label + Shield ring
  const drawWormSprite = (
    ctx: CanvasRenderingContext2D,
    w: WormUnit,
    groundY: number,
    isCurrent: boolean,
    aimAngleDeg: number
  ) => {
    const wy = groundY - w.jumpOffset;
    const crouchSquash = w.crouching ? 0.65 : 1;
    const dir = w.team === 'green' ? 1 : -1;
    const lightCol = w.team === 'green' ? '#86efac' : '#fca5a5';
    const midCol = w.team === 'green' ? '#22c55e' : '#ef4444';
    const darkCol = w.team === 'green' ? '#14532d' : '#7f1d1d';
    const bandColor = w.team === 'green' ? '#ffd62e' : '#f8fafc';

    // Ground contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(w.x, groundY + 1, Math.max(5, 11 - w.jumpOffset * 0.12), 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shield bubble if active
    if (w.shield) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.beginPath();
      ctx.arc(w.x, wy - 10 * crouchSquash, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (isCurrent) {
      ctx.fillStyle = '#ffd62e';
      ctx.beginPath();
      ctx.moveTo(w.x, wy - 44 * crouchSquash);
      ctx.lineTo(w.x - 5.5, wy - 52 * crouchSquash);
      ctx.lineTo(w.x + 5.5, wy - 52 * crouchSquash);
      ctx.fill();
    }

    const segments = [
      { ox: -dir * 8.5, oy: -3 * crouchSquash, r: 3.6 },
      { ox: -dir * 4.5, oy: -4.8 * crouchSquash, r: 4.3 },
      { ox: -dir * 0.8, oy: -8 * crouchSquash, r: 5.0 },
      { ox: dir * 1.2, oy: -13.2 * crouchSquash, r: 5.8 },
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

    const headX = w.x + dir * 1.2;
    const headY = wy - 13.2 * crouchSquash;

    // Headband
    ctx.strokeStyle = bandColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(headX - 5.2, headY - 2);
    ctx.lineTo(headX + 5.2, headY - 2);
    ctx.stroke();

    // Distinct hairstyle per worm
    const hairColor = w.team === 'green' ? '#451a03' : '#1f2937';
    ctx.fillStyle = w.hairStyle === 'cap' ? (w.team === 'green' ? '#15803d' : '#991b1b') : hairColor;
    if (w.hairStyle === 'spiky') {
      ctx.beginPath();
      ctx.moveTo(headX - 5, headY - 4);
      ctx.lineTo(headX - 3, headY - 10);
      ctx.lineTo(headX, headY - 6);
      ctx.lineTo(headX + 2, headY - 11);
      ctx.lineTo(headX + 5, headY - 4);
      ctx.closePath();
      ctx.fill();
    } else if (w.hairStyle === 'afro') {
      ctx.beginPath();
      ctx.arc(headX, headY - 6.5, 5.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (w.hairStyle === 'mohawk') {
      ctx.fillStyle = w.team === 'green' ? '#facc15' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(headX - 2, headY - 4.5);
      ctx.lineTo(headX, headY - 12);
      ctx.lineTo(headX + 3.5, headY - 4.5);
      ctx.closePath();
      ctx.fill();
    } else if (w.hairStyle === 'cap') {
      ctx.beginPath();
      ctx.arc(headX, headY - 4, 5.6, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(headX + (dir > 0 ? 1 : -8), headY - 5, 7, 2);
    } else {
      ctx.beginPath();
      ctx.ellipse(headX - dir * 1, headY - 6, 5.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Eyes
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(headX + dir * 2.6, headY - 0.3, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(headX + dir * 3.3, headY - 0.3, 1, 0, Math.PI * 2);
    ctx.fill();

    // Bazooka launcher
    if (isCurrent) {
      const rad = (aimAngleDeg * Math.PI) / 180;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w.x - dir * 3, wy - 10 * crouchSquash);
      ctx.lineTo(w.x + Math.cos(rad) * 16 * dir, wy - 10 * crouchSquash - Math.sin(rad) * 16);
      ctx.stroke();
      ctx.strokeStyle = '#ffd62e';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Per-worm HP bar + P1..P5 label
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(w.x - 14, wy - 29 * crouchSquash, 28, 4.5);
    ctx.fillStyle = w.team === 'green' ? '#4ade80' : '#fb7185';
    ctx.fillRect(w.x - 14, wy - 29 * crouchSquash, (w.hp / 100) * 28, 4.5);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${w.label} · ${w.hp}%`, w.x, wy - 32 * crouchSquash);
    ctx.textAlign = 'left';
  };

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      if (isPausedRef.current) {
        raf = requestAnimationFrame(loop);
        return;
      }

      // Update worm knockback, aerial launch, terrain/wall bouncing, and bounce impact damage
      let needsTeamSync = false;
      const terr = terrainRef.current;
      wormsRef.current.forEach((w) => {
        if (w.hp <= 0) return;
        const moving = Math.abs(w.vx) > 3 || w.jumpOffset > 0 || w.jumpVy !== 0;
        if (!moving) return;

        const oldGround = terr[Math.max(0, Math.min(W - 1, Math.round(w.x)))];
        let nextX = w.x + w.vx * dt;

        // Bounce off left/right arena edges with wall-impact damage
        if (nextX < 14 || nextX > W - 14) {
          nextX = Math.max(14, Math.min(W - 14, nextX));
          const wallSpeed = Math.abs(w.vx);
          w.vx = -w.vx * 0.6;
          if (wallSpeed > 75) {
            const wallDmg = Math.min(14, Math.max(4, Math.round(wallSpeed / 26)));
            w.hp = Math.max(0, w.hp - wallDmg);
            const wy = oldGround - w.jumpOffset;
            dmgPopupsRef.current.push({ x: nextX, y: wy - 24, text: `-${wallDmg} ¡REBOTE!`, life: 1.35 });
            debrisRef.current.push(
              ...Array.from({ length: 6 }).map(() => ({
                x: nextX,
                y: wy - 8,
                vx: (Math.random() - 0.5) * 110,
                vy: -40 - Math.random() * 90,
                color: '#fde047',
                size: 2.5 + Math.random() * 2.5,
                life: 0.75,
              }))
            );
            arcadeSfx.captureOrHit(muted);
            needsTeamSync = true;
          }
        }

        const newGround = terr[Math.max(0, Math.min(W - 1, Math.round(nextX)))];
        w.x = nextX;
        // Adjust airborne offset when flying over slopes/craters
        if (w.jumpOffset > 0 || w.jumpVy > 0) {
          w.jumpOffset += newGround - oldGround;
          w.vx *= Math.pow(0.88, dt * 10);
        } else {
          w.vx *= Math.pow(0.18, dt * 10);
          if (Math.abs(w.vx) < 4) w.vx = 0;
        }

        w.jumpOffset += w.jumpVy * dt;
        w.jumpVy -= 560 * dt;

        if (w.jumpOffset <= 0) {
          const impactVy = Math.abs(w.jumpVy);
          w.jumpOffset = 0;
          if (impactVy > 125 && w.hp > 0) {
            const bounceDmg = Math.min(18, Math.max(4, Math.round(impactVy / 32)));
            w.hp = Math.max(0, w.hp - bounceDmg);
            dmgPopupsRef.current.push({
              x: w.x,
              y: newGround - 24,
              text: `-${bounceDmg} ¡REBOTE!`,
              life: 1.35,
            });
            debrisRef.current.push(
              ...Array.from({ length: 7 }).map(() => ({
                x: w.x,
                y: newGround - 3,
                vx: (Math.random() - 0.5) * 120,
                vy: -45 - Math.random() * 95,
                color: Math.random() < 0.5 ? '#a16207' : '#fde047',
                size: 2.5 + Math.random() * 2.5,
                life: 0.72,
              }))
            );
            arcadeSfx.moveClick(muted);
            w.jumpVy = impactVy * 0.48;
            w.vx *= 0.74;
            needsTeamSync = true;
          } else {
            w.jumpVy = 0;
          }
        }
      });

      if (needsTeamSync) {
        const { gAlive, rAlive } = syncTeamStats();
        if (turn !== 'done') {
          if (rAlive === 0) {
            setTurn('done');
            setLog('¡Ganó el Equipo Verde! Destruyeron a los 5 gusanos rivales.');
            showAppPopup({
              tone: 'victory',
              badge: 'Worms W.M.D.',
              title: '¡GANÓ EL EQUIPO VERDE!',
              body: `Destruyeron a los 5 gusanos rivales · Sobrevivieron ${gAlive}.`,
            });
            onMatchFinish('win', gAlive * 130);
          } else if (gAlive === 0) {
            setTurn('done');
            setLog('Ganó el Equipo Rojo. ¡Prueba revancha!');
            showAppPopup({
              tone: 'defeat',
              badge: 'Worms W.M.D.',
              title: '¡GANÓ EL EQUIPO ROJO!',
              body: 'Eliminaron a todo el Equipo Verde. ¡Pulsa Revancha!',
            });
            onMatchFinish('loss', (5 - rAlive) * 65);
          }
        }
      }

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
          if (proj.kind === 'teledirigido') {
            // Smooth homing guidance toward nearest living rival worm
            const enemies = wormsRef.current.filter((w) => w.hp > 0 && w.team !== proj.team);
            if (enemies.length > 0) {
              const target = enemies.reduce((best, cur) =>
                Math.hypot(cur.x - proj.x, terrainRef.current[Math.round(cur.x)] - proj.y) <
                Math.hypot(best.x - proj.x, terrainRef.current[Math.round(best.x)] - proj.y)
                  ? cur
                  : best
              );
              const ty = terrainRef.current[Math.round(target.x)] - 10;
              const dx = target.x - proj.x;
              const dy = ty - proj.y;
              const len = Math.max(1, Math.hypot(dx, dy));
              const desiredSpd = Math.hypot(proj.vx, proj.vy) || 340;
              proj.vx += ((dx / len) * desiredSpd - proj.vx) * Math.min(1, dt * 3.1);
              proj.vy += ((dy / len) * desiredSpd - proj.vy) * Math.min(1, dt * 3.1);
            }
          } else {
            proj.vx += wind * 1.45 * dt;
            proj.vy += (proj.kind === 'oveja' ? GRAVITY * 0.68 : GRAVITY) * dt;
          }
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

      if (dmgPopupsRef.current.length > 0) {
        dmgPopupsRef.current = dmgPopupsRef.current
          .map((p) => ({ ...p, y: p.y - 26 * dt, life: p.life - dt }))
          .filter((p) => p.life > 0);
      }

      // Smooth dynamic camera: close-up on active worm when idle -> zoom out when aiming/charging -> follow projectile & impact!
      let targetX = W / 2;
      let targetY = H / 2;
      let targetZoom = 1;
      const focus = zoomFocusRef.current;
      if (proj) {
        targetX = proj.x;
        targetY = proj.y;
        targetZoom = proj.landed ? 1.65 : 1.48;
      } else if (focus && now < focus.until) {
        targetX = focus.x;
        targetY = focus.y;
        targetZoom = 1.94;
      } else if (focus && now >= focus.until) {
        zoomFocusRef.current = null;
      } else if (turn === 'green' && !isCharging) {
        const aw = getActiveWorm('green');
        if (aw) {
          targetX = aw.x + 120;
          targetY = terrainRef.current[Math.max(0, Math.min(W - 1, Math.round(aw.x)))] - 26;
          targetZoom = 1.32;
        }
      }
      const lerpAmt = Math.min(1, dt * (proj ? 6.5 : 4.2));
      camRef.current.x += (targetX - camRef.current.x) * lerpAmt;
      camRef.current.y += (targetY - camRef.current.y) * lerpAmt;
      camRef.current.zoom += (targetZoom - camRef.current.zoom) * lerpAmt;

      const camZ = camRef.current.zoom;
      const halfVw = W / (2 * camZ);
      const halfVh = H / (2 * camZ);
      const clampedCx = Math.max(halfVw, Math.min(W - halfVw, camRef.current.x));
      const clampedCy = Math.max(halfVh, Math.min(H - halfVh, camRef.current.y));

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.scale(camZ, camZ);
        ctx.translate(-clampedCx, -clampedCy);

        const bgImg = bgImagesRef.current[bgIdRef.current];
        if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
          ctx.drawImage(bgImg, 0, 0, W, H);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
          ctx.fillRect(0, 0, W, H);
        } else {
          const sky = ctx.createLinearGradient(0, 0, 0, H);
          sky.addColorStop(0, '#0f172a');
          sky.addColorStop(0.62, '#4c1d95');
          sky.addColorStop(1, '#1e293b');
          ctx.fillStyle = sky;
          ctx.fillRect(0, 0, W, H);
        }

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
            for (let step = 0; step < 30; step += 1) {
              const dtSim = 0.044;
              vx += wind * 1.45 * dtSim;
              vy += GRAVITY * dtSim;
              px += vx * dtSim;
              py += vy * dtSim;
              if (px < 0 || px >= W || py > H) break;
              ctx.fillStyle = isCharging
                ? `rgba(253, 224, 71, ${Math.max(0.28, 1 - step * 0.025)})`
                : `rgba(255, 255, 255, ${Math.max(0.24, 0.92 - step * 0.025)})`;
              ctx.beginPath();
              ctx.arc(px, py, Math.max(1.6, 3.6 - step * 0.08), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        const activeG = getActiveWorm('green');
        wormsRef.current.forEach((w) => {
          const gy = t[Math.max(0, Math.min(W - 1, Math.round(w.x)))];
          if (w.hp <= 0) {
            drawTombstone(ctx, w, gy);
            return;
          }
          drawWormSprite(ctx, w, gy, turn === 'green' && activeG?.id === w.id, angle);
        });

        // Draw projectile with cropped weapon sprite + smoke trail
        if (proj) {
          const bCfg = BOMB_TYPES[proj.kind];
          if (proj.kind === 'oveja') {
            ctx.save();
            ctx.translate(proj.x, proj.y);
            if (!proj.landed) ctx.rotate(Math.atan2(proj.vy, proj.vx) * 0.25);
            // Fluffy white flying sheep
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, 0, 9, 0, Math.PI * 2);
            ctx.arc(-6, -2, 6, 0, Math.PI * 2);
            ctx.arc(6, -2, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#1e293b';
            ctx.beginPath();
            ctx.arc(9, -2, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(10.5, -3, 1.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else {
            const wImg = weaponImgsRef.current[proj.kind];
            if (wImg && wImg.complete && wImg.naturalWidth > 0) {
              ctx.save();
              ctx.translate(proj.x, proj.y);
              if (!proj.landed) ctx.rotate(Math.atan2(proj.vy, proj.vx));
              ctx.drawImage(wImg, -9, -9, 18, 18);
              ctx.restore();
            } else {
              ctx.fillStyle = bCfg.color;
              ctx.strokeStyle = '#0f172a';
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.arc(proj.x, proj.y, 4.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }
          }

          if (proj.kind === 'remota') {
            ctx.strokeStyle = '#e9d5ff';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(proj.x, proj.y, 8 + Math.sin(now * 0.02) * 2.5, 0, Math.PI * 2);
            ctx.stroke();
          } else if (proj.landed && proj.fuseLeft > 0) {
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(proj.x - 11, proj.y - 18, 22, 11);
            ctx.fillStyle = '#ffd62e';
            ctx.font = 'bold 8px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`${proj.fuseLeft.toFixed(1)}s`, proj.x, proj.y - 10);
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

        dmgPopupsRef.current.forEach((p) => {
          ctx.globalAlpha = Math.min(1, Math.max(0, p.life));
          ctx.font = 'bold 16px sans-serif';
          ctx.textAlign = 'center';
          ctx.strokeStyle = '#000';
          ctx.lineWidth = 3;
          ctx.strokeText(p.text, p.x, p.y);
          ctx.fillStyle = '#fde047';
          ctx.fillText(p.text, p.x, p.y);
          ctx.textAlign = 'left';
          ctx.globalAlpha = 1;
        });

        ctx.restore();
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [angle, wind, turn, selectedBomb, isCharging, getActiveWorm, detonateProjectileNow, muted, onMatchFinish]);

  const resetGame = () => {
    setIsPaused(false);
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
          ? 'w-full h-full flex flex-col justify-between bg-gradient-to-b from-sky-900 via-sky-800 to-emerald-950 px-1 pt-1 pb-0 text-white gap-1 overflow-hidden'
          : 'rounded-3xl bg-gradient-to-b from-sky-800 via-sky-700 to-emerald-950 border border-sky-400/50 p-1.5 sm:p-2.5 text-white space-y-1.5 shadow-xl'
      }
    >
      {/* Expanded Panoramic Battlefield Window (Main Focus — minimal surrounding chrome) */}
      <div
        className={`relative w-full mx-auto rounded-2xl overflow-hidden border-2 border-white/30 bg-sky-950 shadow-inner flex items-center justify-center ${
          fullscreen
            ? 'flex-1 min-h-0'
            : 'aspect-[1140/500] sm:aspect-[1140/470] max-h-[70vh]'
        }`}
      >
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className="w-full h-full object-contain block"
        />

        <div className={`pointer-events-none absolute top-1.5 inset-x-2 flex items-center justify-between gap-1.5 text-[10px] sm:text-xs font-extrabold ${fullscreen ? 'pr-20' : ''}`}>
          <div className="px-2 py-0.5 rounded-lg bg-emerald-950/75 backdrop-blur-xs border border-emerald-400/50 tabular-nums">
            Verdes: {greenAlive}/5 · {greenHpPct}%
          </div>
          <div className="flex items-center gap-1">
            <div className={`px-2 py-0.5 rounded-lg backdrop-blur-xs border inline-flex items-center gap-1 tabular-nums ${
              turn === 'green' && turnTimeLeft <= 8
                ? 'bg-amber-700/85 border-amber-300 animate-pulse'
                : 'bg-slate-950/70 border-white/25'
            }`}>
              <Clock className="w-3 h-3 text-[#ffd62e]" />
              <span>{turn === 'green' ? `${turnTimeLeft}s` : '--'}</span>
            </div>
            <div className="px-2 py-0.5 rounded-lg bg-slate-950/70 backdrop-blur-xs border border-white/25 inline-flex items-center gap-1 tabular-nums">
              <Wind className="w-3 h-3 text-[#ffd62e]" />
              <span>{wind > 0 ? `→ +${wind}` : wind < 0 ? `← ${wind}` : '0'}</span>
            </div>
          </div>
          <div className="px-2 py-0.5 rounded-lg bg-amber-950/75 backdrop-blur-xs border border-amber-400/50 tabular-nums">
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
              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#16b84e] font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Nueva partida 5v5
            </button>
          </div>
        )}
      </div>

      {/* Minimal Warzone Map Selector (log hidden to maximize arena space) */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 flex-wrap">
          {WARZONE_BACKGROUNDS.map((bg) => (
            <button
              key={bg.id}
              type="button"
              onClick={() => setBgId(bg.id)}
              className={`min-h-[20px] px-1.5 py-0.5 rounded text-[8.5px] font-black border cursor-pointer transition-colors ${
                bgId === bg.id
                  ? 'bg-[#ffd62e] text-slate-950 border-white'
                  : 'bg-black/40 text-slate-200 border-white/20 hover:bg-black/60'
              }`}
            >
              {bg.label}
            </button>
          ))}
        </div>
        <span className="text-[8.5px] font-bold text-[#ffd62e] tabular-nums">{angle}°</span>
      </div>

      {/* Ultra-compact Mini Weapon Buttons Strip (10 weapons, maximizes battlefield space) */}
      <div className="grid grid-cols-5 sm:grid-cols-10 gap-0.5">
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
              aria-label={`${b.label}, quedan ${left}`}
              title={`${b.label} (${b.timerTag})`}
              className={`min-h-[26px] px-0.5 py-0.5 rounded border text-[7px] font-extrabold transition-all cursor-pointer disabled:opacity-35 flex flex-col items-center justify-center leading-none gap-px ${
                active
                  ? 'bg-[#ffd62e] text-slate-950 border-white shadow-sm'
                  : 'bg-black/40 text-white border-white/20 hover:bg-black/60'
              }`}
            >
              {key === 'oveja' ? (
                <span className="text-[10px] leading-none">🐑</span>
              ) : key === 'teledirigido' ? (
                <span className="text-[10px] leading-none">🎯</span>
              ) : key === 'metralleta' ? (
                <span className="text-[10px] leading-none">🔫</span>
              ) : (
                <img src={b.icon} alt={b.short} className="w-3 h-3 object-contain" />
              )}
              <span className="truncate max-w-full">{b.short}</span>
              <span className={`text-[6.5px] font-mono ${active ? 'text-slate-800' : 'text-amber-200'}`}>
                x{left}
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
          className="w-full min-h-[38px] rounded-xl bg-purple-600 hover:bg-purple-500 border-2 border-[#ffd62e] text-white font-display font-black text-xs tracking-wider shadow-[0_0_16px_rgba(168,85,247,0.7)] animate-pulse flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Bomb className="w-4 h-4" />
          <span>FIRE · DETONAR REMOTA</span>
        </button>
      )}

      {/* Sleek Compact Controls Row: Move + Medidor de grados + Power/Fire */}
      <div className={`flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 rounded-xl px-2 py-1.5 ${fullscreen ? 'bg-black/35 backdrop-blur-xs border border-white/20 mb-24' : 'bg-black/28'}`}>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={turn !== 'green'}
            onClick={() => moveActiveWorm(-14)}
            aria-label="Mover gusano a la izquierda"
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/20 flex items-center justify-center cursor-pointer disabled:opacity-40"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={turn !== 'green'}
            onClick={() => moveActiveWorm(14)}
            aria-label="Mover gusano a la derecha"
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/20 flex items-center justify-center cursor-pointer disabled:opacity-40"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Compact Medidor de grados */}
        <div className="flex-1 min-w-[140px] bg-slate-950/55 border border-white/15 rounded-lg px-2 py-1 flex items-center gap-1.5">
          <span className="text-[9px] font-bold text-sky-200 uppercase shrink-0">Áng</span>
          <button
            type="button"
            onClick={() => setAngle((a) => Math.max(10, a - 4))}
            className="w-5 h-5 rounded bg-white/15 hover:bg-white/25 text-[10px] font-black cursor-pointer shrink-0"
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
            className="flex-1 accent-[#ffd62e] cursor-pointer h-1.5"
          />
          <button
            type="button"
            onClick={() => setAngle((a) => Math.min(85, a + 4))}
            className="w-5 h-5 rounded bg-white/15 hover:bg-white/25 text-[10px] font-black cursor-pointer shrink-0"
          >
            +
          </button>
          <span className="text-[#ffd62e] font-mono text-[10px] font-black tabular-nums w-7 text-right">{angle}°</span>
        </div>

        {/* Compact Power Bar + Fire Button */}
        <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
          <div className="flex-1 h-2.5 rounded-full bg-slate-900 border border-white/20 overflow-hidden min-w-[60px]">
            <div
              className="h-full bg-gradient-to-r from-[#16b84e] via-[#ffd62e] to-amber-500 transition-all duration-75"
              style={{ width: `${chargePower}%` }}
            />
          </div>
          <span className="tabular-nums text-[10px] font-black text-[#ffd62e] w-8 text-right">{chargePower}%</span>
          <button
            type="button"
            disabled={turn !== 'green' || ammo[selectedBomb] <= 0}
            onPointerDown={beginCharge}
            onPointerUp={releaseChargeAndFire}
            onPointerLeave={() => {
              if (chargingRef.current) releaseChargeAndFire();
            }}
            className="min-h-[34px] px-3 py-1 rounded-lg bg-[#ffd62e] hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-black text-[11px] inline-flex items-center justify-center gap-1 select-none cursor-pointer disabled:opacity-45 whitespace-nowrap"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>
              {turn === 'red'
                ? 'Rival...'
                : turn === 'flying'
                  ? 'Vuelo...'
                  : turn === 'remote_wait'
                    ? 'FIRE ↑'
                    : isCharging
                      ? `${chargePower}%`
                      : `Disparar`}
            </span>
          </button>
        </div>
      </div>

      {/* Unified Retro Gamepad Controller — Up/Down directly control the pointed aiming bar! */}
      <RetroGamepad
        fullscreen={fullscreen}
        paused={isPaused}
        centerLabel={isPaused ? 'EN PAUSA' : `${angle}° · ${chargePower}%`}
        onStart={() => {
          if (turn === 'done') {
            resetGame();
          } else {
            setIsPaused(false);
          }
        }}
        onPause={() => {
          if (turn !== 'done') {
            setIsPaused((v) => !v);
          }
        }}
        dpadLabels={{ up: 'Subir mira', down: 'Bajar mira', left: 'Izq.', right: 'Der.' }}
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
            id: 'jump',
            label: 'Saltar',
            disabled: turn !== 'green',
            onPress: jumpActiveWorm,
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
