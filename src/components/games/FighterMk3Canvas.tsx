import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Map, RotateCcw, Shield, Sparkles, Swords, Trophy, Zap } from 'lucide-react';
import { DpadDirection, GamepadActionButton, RetroGamepad } from './RetroGamepad';
import { arcadeSfx } from '../../lib/arcadeAudio';
import { showAppPopup } from '../../lib/appNotice';

interface FighterMk3CanvasProps {
  onMatchFinish: (result: 'win' | 'loss' | 'draw', score: number) => void;
  fullscreen?: boolean;
  muted?: boolean;
}

type PoseAction =
  | 'idle'
  | 'walk'
  | 'punch'
  | 'kick'
  | 'powerkick'
  | 'block'
  | 'special'
  | 'hit'
  | 'strike'
  | 'jump'
  | 'crouch';

type FinisherId =
  | 'bota'
  | 'uppercut'
  | 'rayos'
  | 'tigre'
  | 'tornado'
  | 'sello'
  | 'sonica'
  | 'relampago';

const FINISHERS: Array<{ id: FinisherId; label: string; desc: string; color: string; emoji: string }> = [
  { id: 'bota', label: 'Bota gigante', desc: 'Aplastón cómico 16-bit', color: '#ffd62e', emoji: '👢' },
  { id: 'uppercut', label: 'Uppercut lunar', desc: '¡Al espacio con estrellas!', color: '#38bdf8', emoji: '🚀' },
  { id: 'rayos', label: 'Lluvia de rayos', desc: 'Estallido de energía neón', color: '#a855f7', emoji: '⚡' },
  { id: 'tigre', label: 'Tigre feroz', desc: 'Salto dorado de campeonato', color: '#f97316', emoji: '🐯' },
  { id: 'tornado', label: 'Tornado ninja', desc: 'Remolino supersónico KO', color: '#14b8a6', emoji: '🌪️' },
  { id: 'sello', label: 'Sello cósmico', desc: 'Destello estelar retro', color: '#ec4899', emoji: '✨' },
  { id: 'sonica', label: 'Onda sónica', desc: 'Empuje arcade de choque', color: '#22c55e', emoji: '💥' },
  { id: 'relampago', label: 'Relámpago KO', desc: 'Impacto eléctrico final', color: '#f59e0b', emoji: '🌟' },
];

interface ArenaStage {
  id: string;
  name: string;
  skyTop: string;
  skyMid: string;
  skyBot: string;
  floorTop: string;
  floorMid: string;
  floorBot: string;
  accent: string;
  torchColor: string;
  bgImage?: string;
  landmark: 'moon' | 'temple' | 'volcano' | 'city' | 'forest' | 'desert' | 'ice' | 'bridge' | 'dojo' | 'cosmos';
}

const ARENAS: ArenaStage[] = [
  { id: 'ciudad_cristal', name: 'Ciudad Cristal Apocalíptica', skyTop: '#160d2b', skyMid: '#2e1a4a', skyBot: '#12101f', floorTop: '#2f293c', floorMid: '#1d1926', floorBot: '#0a0812', accent: '#facc15', torchColor: '#4ade80', bgImage: '/assets/aistudio/images__9__ba8fe5b1.jpg', landmark: 'city' },
  { id: 'ruinas_ocaso', name: 'Ruinas del Ocaso', skyTop: '#2d1236', skyMid: '#7c2d4e', skyBot: '#241432', floorTop: '#3e2944', floorMid: '#241629', floorBot: '#0d0710', accent: '#fb923c', torchColor: '#fde047', bgImage: '/assets/aistudio/images__8__950f4e61.jpg', landmark: 'city' },
  { id: 'cielo_nuclear', name: 'Horizonte Nuclear', skyTop: '#3b0a22', skyMid: '#9a3412', skyBot: '#450a0a', floorTop: '#4c1d24', floorMid: '#2b1015', floorBot: '#120508', accent: '#fbbf24', torchColor: '#fb923c', bgImage: '/assets/aistudio/images__7__9d5f49b2.jpg', landmark: 'volcano' },
  { id: 'templo_luna', name: 'Templo Lunar', skyTop: '#0f102e', skyMid: '#2e164f', skyBot: '#18102c', floorTop: '#3e3358', floorMid: '#261d3a', floorBot: '#100b1d', accent: '#c084fc', torchColor: '#fbbf24', landmark: 'moon' },
  { id: 'pagoda_oro', name: 'Pagoda Dorada', skyTop: '#361304', skyMid: '#8a3209', skyBot: '#e37717', floorTop: '#5c3b21', floorMid: '#3d2514', floorBot: '#1d1007', accent: '#ffd62e', torchColor: '#fde047', landmark: 'temple' },
  { id: 'volcan_galeras', name: 'Volcán Galeras', skyTop: '#190606', skyMid: '#5f1912', skyBot: '#b45309', floorTop: '#3d2723', floorMid: '#241614', floorBot: '#100807', accent: '#fb923c', torchColor: '#fb923c', landmark: 'volcano' },
  { id: 'bosque_esmeralda', name: 'Bosque Nariño', skyTop: '#02221a', skyMid: '#064f3b', skyBot: '#10b981', floorTop: '#2a4d32', floorMid: '#1a3621', floorBot: '#0a1c0f', accent: '#4ade80', torchColor: '#fde047', landmark: 'forest' },
  { id: 'cumbre_hielo', name: 'Cumbre de Hielo', skyTop: '#062840', skyMid: '#0284c7', skyBot: '#bae6fd', floorTop: '#64748b', floorMid: '#334155', floorBot: '#0f172a', accent: '#67e8f9', torchColor: '#67e8f9', landmark: 'ice' },
  { id: 'dojo_carmesi', name: 'Dojo Carmesí', skyTop: '#3c0816', skyMid: '#70182f', skyBot: '#a3213e', floorTop: '#6b3f23', floorMid: '#472814', floorBot: '#211007', accent: '#ffd62e', torchColor: '#fef08a', landmark: 'dojo' },
  { id: 'arena_cosmica', name: 'Arena Cósmica', skyTop: '#040014', skyMid: '#261f68', skyBot: '#5b21b6', floorTop: '#312e81', floorMid: '#1e1b4b', floorBot: '#0a0724', accent: '#e879f9', torchColor: '#e879f9', landmark: 'cosmos' },
];

type VisualArchetype =
  | 'ninja'
  | 'animal'
  | 'hero'
  | 'werewolf'
  | 'frankenstein'
  | 'shadow_ninja'
  | 'alien'
  | 'skeleton'
  | 'muscular'
  | 'archer'
  | 'long_hair'
  | 'fangs_woman'
  | 'ghost_woman';

interface FighterProfile {
  id: string;
  name: string;
  tag: string;
  portrait: string;
  gi: string;
  giDark: string;
  giLight: string;
  accent: string;
  skin: string;
  skinDark: string;
  hair: string;
  archetype: VisualArchetype;
  gender: 'H' | 'M';
  ears?: 'cat' | 'wolf' | 'bear' | 'horn';
}

const ROSTER: FighterProfile[] = [
  { id: 'mario', name: 'Mario', tag: 'Clásico', portrait: '/assets/fighters/f_01.png', gi: '#dc2626', giDark: '#991b1b', giLight: '#fca5a5', accent: '#2563eb', skin: '#f5c69a', skinDark: '#c98e5b', hair: '#451a03', archetype: 'hero', gender: 'H' },
  { id: 'link', name: 'Link', tag: 'Espadachín', portrait: '/assets/fighters/f_02.png', gi: '#16a34a', giDark: '#166534', giLight: '#86efac', accent: '#facc15', skin: '#f5d0a9', skinDark: '#c69870', hair: '#eab308', archetype: 'archer', gender: 'H' },
  { id: 'samus', name: 'Samus Aran', tag: 'Armadura', portrait: '/assets/fighters/f_03.png', gi: '#ea580c', giDark: '#9a3412', giLight: '#fdba74', accent: '#facc15', skin: '#f3cfb3', skinDark: '#c59570', hair: '#eab308', archetype: 'hero', gender: 'M' },
  { id: 'sonic', name: 'Sonic', tag: 'Velocidad', portrait: '/assets/fighters/f_04.png', gi: '#2563eb', giDark: '#1e3a8a', giLight: '#93c5fd', accent: '#ef4444', skin: '#f5d0a9', skinDark: '#c69870', hair: '#1d4ed8', archetype: 'animal', gender: 'H', ears: 'cat' },
  { id: 'master_chief', name: 'Master Chief', tag: 'Spartan', portrait: '/assets/fighters/f_05.png', gi: '#4d7c0f', giDark: '#365314', giLight: '#a3e635', accent: '#f59e0b', skin: '#3f6212', skinDark: '#1a2e05', hair: '#1a2e05', archetype: 'muscular', gender: 'H' },
  { id: 'lara', name: 'Lara Croft', tag: 'Aventura', portrait: '/assets/fighters/f_06.png', gi: '#0d9488', giDark: '#115e59', giLight: '#5eead4', accent: '#78350f', skin: '#f1c27d', skinDark: '#c68642', hair: '#451a03', archetype: 'long_hair', gender: 'M' },
  { id: 'kratos', name: 'Kratos', tag: 'Titán', portrait: '/assets/fighters/f_07.png', gi: '#7f1d1d', giDark: '#450a0a', giLight: '#f87171', accent: '#fef08a', skin: '#e2e8f0', skinDark: '#94a3b8', hair: '#450a0a', archetype: 'muscular', gender: 'H' },
  { id: 'nathan', name: 'Nathan Drake', tag: 'Explorador', portrait: '/assets/fighters/f_08.png', gi: '#475569', giDark: '#1e293b', giLight: '#94a3b8', accent: '#b45309', skin: '#e0ac69', skinDark: '#a87439', hair: '#451a03', archetype: 'hero', gender: 'H' },
  { id: 'pikachu', name: 'Pikachu', tag: 'Eléctrico', portrait: '/assets/fighters/f_09.png', gi: '#facc15', giDark: '#a16207', giLight: '#fef08a', accent: '#ef4444', skin: '#fde047', skinDark: '#ca8a04', hair: '#ca8a04', archetype: 'animal', gender: 'H', ears: 'cat' },
  { id: 'cloud', name: 'Cloud Strife', tag: 'Espada', portrait: '/assets/fighters/f_10.png', gi: '#1e293b', giDark: '#0f172a', giLight: '#475569', accent: '#38bdf8', skin: '#f5d0a9', skinDark: '#c69870', hair: '#facc15', archetype: 'hero', gender: 'H' },
  { id: 'megaman', name: 'Mega Man', tag: 'Ciborg', portrait: '/assets/fighters/f_11.png', gi: '#0284c7', giDark: '#075985', giLight: '#7dd3fc', accent: '#bae6fd', skin: '#f5d0a9', skinDark: '#c69870', hair: '#0369a1', archetype: 'hero', gender: 'H' },
  { id: 'snake', name: 'Solid Snake', tag: 'Sigilo', portrait: '/assets/fighters/f_12.png', gi: '#334155', giDark: '#0f172a', giLight: '#64748b', accent: '#1e293b', skin: '#e0ac69', skinDark: '#a87439', hair: '#292524', archetype: 'shadow_ninja', gender: 'H' },
  { id: 'dk', name: 'Donkey Kong', tag: 'Fuerza', portrait: '/assets/fighters/f_13.png', gi: '#78350f', giDark: '#451a03', giLight: '#b45309', accent: '#dc2626', skin: '#d9934c', skinDark: '#92400e', hair: '#451a03', archetype: 'muscular', gender: 'H', ears: 'bear' },
  { id: 'pacman', name: 'Pac-Man', tag: 'Arcade', portrait: '/assets/fighters/f_14.png', gi: '#eab308', giDark: '#a16207', giLight: '#fef08a', accent: '#ef4444', skin: '#facc15', skinDark: '#ca8a04', hair: '#eab308', archetype: 'hero', gender: 'H' },
  { id: 'ryu', name: 'Ryu', tag: 'Karate', portrait: '/assets/fighters/f_15.png', gi: '#f1f5f9', giDark: '#94a3b8', giLight: '#ffffff', accent: '#dc2626', skin: '#f1c27d', skinDark: '#c68642', hair: '#1c1917', archetype: 'ninja', gender: 'H' },
  { id: 'scorpion', name: 'Scorpion', tag: 'Ninja', portrait: '/assets/fighters/f_16.png', gi: '#eab308', giDark: '#a16207', giLight: '#fef08a', accent: '#111827', skin: '#f1c27d', skinDark: '#c68642', hair: '#111827', archetype: 'ninja', gender: 'H' },
  { id: 'geralt', name: 'Geralt de Rivia', tag: 'Brujo', portrait: '/assets/fighters/f_17.png', gi: '#27272a', giDark: '#09090b', giLight: '#71717a', accent: '#cbd5e1', skin: '#e2e8f0', skinDark: '#94a3b8', hair: '#f8fafc', archetype: 'hero', gender: 'H' },
  { id: 'ellie', name: 'Ellie', tag: 'Superviv.', portrait: '/assets/fighters/f_18.png', gi: '#3f6212', giDark: '#1a2e05', giLight: '#84cc16', accent: '#b45309', skin: '#f3cfb3', skinDark: '#c59570', hair: '#57534e', archetype: 'archer', gender: 'M' },
  { id: 'doom', name: 'Doom Slayer', tag: 'Coloso', portrait: '/assets/fighters/f_19.png', gi: '#166534', giDark: '#052e16', giLight: '#4ade80', accent: '#f97316', skin: '#14532d', skinDark: '#052e16', hair: '#052e16', archetype: 'muscular', gender: 'H' },
  { id: 'crash', name: 'Crash Bandicoot', tag: 'Salvaje', portrait: '/assets/fighters/f_20.png', gi: '#ea580c', giDark: '#9a3412', giLight: '#fdba74', accent: '#2563eb', skin: '#f97316', skinDark: '#c2410c', hair: '#7c2d12', archetype: 'animal', gender: 'H', ears: 'wolf' },
  { id: 'spyro', name: 'Spyro', tag: 'Dragón', portrait: '/assets/fighters/f_21.png', gi: '#7e22ce', giDark: '#4c1d95', giLight: '#d8b4fe', accent: '#facc15', skin: '#a855f7', skinDark: '#6b21a8', hair: '#facc15', archetype: 'animal', gender: 'H', ears: 'horn' },
  { id: 'arthur', name: 'Arthur Morgan', tag: 'Vaquero', portrait: '/assets/fighters/f_22.png', gi: '#78350f', giDark: '#451a03', giLight: '#b45309', accent: '#fbbf24', skin: '#e0ac69', skinDark: '#a87439', hair: '#451a03', archetype: 'archer', gender: 'H' },
  { id: 'yoshi', name: 'Yoshi', tag: 'Dino', portrait: '/assets/fighters/f_23.png', gi: '#22c55e', giDark: '#15803d', giLight: '#86efac', accent: '#ef4444', skin: '#4ade80', skinDark: '#16a34a', hair: '#ef4444', archetype: 'animal', gender: 'H' },
  { id: 'kirby', name: 'Kirby', tag: 'Estrella', portrait: '/assets/fighters/f_24.png', gi: '#f472b6', giDark: '#be185d', giLight: '#fbcfe8', accent: '#fde047', skin: '#f9a8d4', skinDark: '#db2777', hair: '#f472b6', archetype: 'hero', gender: 'H' },
  { id: 'chunli', name: 'Chun-Li', tag: 'Kung Fu', portrait: '/assets/fighters/f_25.png', gi: '#0284c7', giDark: '#0369a1', giLight: '#7dd3fc', accent: '#fde047', skin: '#f5d0a9', skinDark: '#c69870', hair: '#292524', archetype: 'long_hair', gender: 'M' },
];

function playNinjaSfx(
  ctxRef: React.MutableRefObject<AudioContext | null>,
  type: 'punch' | 'kick' | 'powerkick' | 'block' | 'fire' | 'special' | 'jump' | 'finisher' | 'arrow' | 'step'
) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctxRef.current) ctxRef.current = new AudioCtx();
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') void ctx.resume();

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'step') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.05);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (type === 'punch') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.12);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.13);
      osc.start(now);
      osc.stop(now + 0.13);
    } else if (type === 'kick') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.16);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.17);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (type === 'powerkick') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.25);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.26);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (type === 'block') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.08);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (type === 'jump') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.16);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.17);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (type === 'fire' || type === 'arrow') {
      osc.type = type === 'arrow' ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(type === 'arrow' ? 780 : 420, now);
      osc.frequency.exponentialRampToValueAtTime(type === 'arrow' ? 190 : 95, now + 0.26);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (type === 'special') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.24);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.55);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.58);
      osc.start(now);
      osc.stop(now + 0.58);
    } else if (type === 'finisher') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.22);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.72);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.78);
      osc.start(now);
      osc.stop(now + 0.78);
    }
  } catch {
    // ignore audio block errors
  }
}

const MAX_HP = 200;

// Detailed 16-bit SNES shaded martial arts sprite (3-tone highlights/shadows, folds, wraps, dynamic stances)
const SnesFighterSprite: React.FC<{
  fighter: FighterProfile;
  action: PoseAction;
  facing: 'right' | 'left';
  frame: number;
  ko?: boolean;
  uid: string;
  punchHand?: 'L' | 'R';
  kickLeg?: 'L' | 'R';
  flyingKick?: boolean;
}> = ({ fighter, action, facing, frame, ko, uid, punchHand = 'R', kickLeg = 'R', flyingKick = false }) => {
  const isPunch = action === 'punch' || action === 'strike';
  const isKick = action === 'kick' || action === 'powerkick';
  const isPowerKick = action === 'powerkick' || flyingKick;
  const isBlock = action === 'block';
  const isSpecial = action === 'special';
  const isHit = action === 'hit';
  const isJump = action === 'jump' || flyingKick;
  const isCrouch = action === 'crouch';
  const isWalk = action === 'walk';
  const altLeftPunch = isPunch && punchHand === 'L';
  const altLeftKick = isKick && kickLeg === 'L';

  const isBulky = fighter.archetype === 'muscular' || fighter.archetype === 'frankenstein' || fighter.ears === 'bear';
  const isGhost = fighter.archetype === 'ghost_woman';
  const isSkeleton = fighter.archetype === 'skeleton';
  const isShadow = fighter.archetype === 'shadow_ninja';
  const isWerewolf = fighter.archetype === 'werewolf';
  const isAlien = fighter.archetype === 'alien';
  const isArcher = fighter.archetype === 'archer';
  const isLongHair = fighter.archetype === 'long_hair';
  const isFangs = fighter.archetype === 'fangs_woman';
  const isWoman = fighter.gender === 'M';
  const isNinja = fighter.archetype === 'ninja' || isShadow;

  const breath = action === 'idle' ? Math.sin(frame * 1.4) * 2.2 : 0;
  const walkSwing = isWalk ? (frame % 2 === 0 ? 18 : -18) : 0;
  const verticalShift = isJump ? -74 : isCrouch ? 22 : 0;

  const backLegDeg = altLeftKick ? -88 : isKick ? 14 : isPunch ? -16 : isCrouch ? -34 : isWalk ? -walkSwing : -11;
  const frontLegDeg = altLeftKick ? 16 : isKick ? (flyingKick ? -96 : -84) : isPunch ? 16 : isCrouch ? 38 : isWalk ? walkSwing : 12;
  const torsoTilt = isKick ? (flyingKick ? -26 : -14) : isPunch ? (altLeftPunch ? 12 : 18) : isHit ? -22 : isCrouch ? 24 : isWalk ? 6 : 3;
  const backArmDeg = isBlock ? -56 : altLeftPunch ? -94 : isPunch ? 32 : isSpecial ? -72 : isWalk ? walkSwing * 0.7 : 20;
  const frontArmDeg = altLeftPunch ? 30 : isPunch ? -92 : isSpecial ? -84 : isBlock ? -66 : isKick ? 26 : isWalk ? -walkSwing * 0.7 : -34;
  const frontForearmDeg = isPunch && !altLeftPunch ? -6 : isBlock ? -54 : isSpecial ? -4 : -38;

  const sashWave = (frame % 2 === 0 ? -1 : 1) * (isPunch || isKick || isSpecial || isWalk ? 9 : 4);
  const gradGi = `gi-${uid}`;
  const gradSkin = `skin-${uid}`;

  return (
    <svg
      viewBox="0 0 160 180"
      className={`w-24 h-28 sm:w-32 sm:h-36 overflow-visible select-none transition-transform duration-100 ${
        isGhost ? 'opacity-85' : ''
      } ${
        isHit
          ? 'brightness-125 drop-shadow-[0_0_24px_rgba(220,38,38,0.95)]'
          : isSpecial || isPowerKick
            ? 'drop-shadow-[0_0_26px_#ffd62e]'
            : 'drop-shadow-[0_10px_12px_rgba(0,0,0,0.75)]'
      } ${ko ? 'opacity-80 rotate-12 translate-y-6' : ''}`}
      style={{
        transform: `${facing === 'left' ? 'scaleX(-1) ' : ''}translateY(${verticalShift}px)`,
        shapeRendering: 'geometricPrecision',
      }}
    >
      <defs>
        <linearGradient id={gradGi} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={fighter.giLight} />
          <stop offset="48%" stopColor={fighter.gi} />
          <stop offset="100%" stopColor={fighter.giDark} />
        </linearGradient>
        <linearGradient id={gradSkin} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={fighter.skin} />
          <stop offset="100%" stopColor={fighter.skinDark} />
        </linearGradient>
        {/* Organic face-contour clipPath (no circular border!) */}
        <clipPath id={`face-clip-${uid}`}>
          <path d="M58 26 Q58 8 78 7 Q98 8 98 26 Q98 46 78 51 Q58 46 58 26 Z" />
        </clipPath>
      </defs>

      {/* Authentic signature back features (Pikachu lightning tail, Sonic quills, Spyro wings, Yoshi shell) */}
      {fighter.id === 'pikachu' && (
        <g>
          <path
            d="M54 98 L34 86 L46 74 L24 62 L40 44 L54 58 L42 68 L62 82 Z"
            fill="#facc15"
            stroke="#713f12"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M50 94 L42 89 L56 80 Z" fill="#713f12" />
        </g>
      )}
      {fighter.id === 'sonic' && (
        <g>
          <path d="M62 24 L26 20 L48 34 L24 44 L52 46 Z" fill="#1d4ed8" stroke="#09090b" strokeWidth="2.2" strokeLinejoin="round" />
        </g>
      )}
      {fighter.id === 'spyro' && (
        <g>
          <path d="M56 64 L20 40 L34 72 L18 82 L56 90 Z" fill="#7e22ce" stroke="#facc15" strokeWidth="2" strokeLinejoin="round" />
        </g>
      )}
      {fighter.id === 'yoshi' && (
        <ellipse cx="52" cy="84" rx="14" ry="18" fill="#dc2626" stroke="#ffffff" strokeWidth="3" />
      )}

      {/* Crisp oval contact shadow */}
      <ellipse
        cx="78"
        cy={168 - verticalShift * 0.85}
        rx={isBulky ? 46 : 36}
        ry={isJump ? 4.5 : 8}
        fill="#000000"
        opacity={isJump ? 0.25 : 0.56}
      />

      {/* Main articulated body */}
      <g
        transform={`translate(${isPunch ? 14 : isKick ? 12 : isHit ? -10 : 0}, ${breath}) rotate(${torsoTilt} 78 106)`}
        style={{ transition: 'transform 95ms ease-out' }}
      >
        {/* Dynamic headband tails / flowing hair / cape behind body */}
        {(isLongHair || isGhost || isFangs) && (
          <path
            d={
              isGhost
                ? `M60 28 Q26 ${72 + sashWave} 16 146 Q42 128 66 112 Z`
                : `M58 28 Q30 ${50 + sashWave} 20 108 Q44 88 64 56 Z`
            }
            fill={isGhost ? '#67e8f9' : fighter.hair}
            stroke="#09090b"
            strokeWidth="2.2"
            opacity={isGhost ? 0.72 : 1}
          />
        )}

        <path
          d={`M60 35 Q30 ${26 + sashWave} 12 ${40 + sashWave} Q28 ${38 + sashWave * 0.5} 62 43 Z`}
          fill={fighter.accent}
          stroke="#09090b"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* BACK LEG (shaded darker for 16-bit depth) */}
        {!isGhost && (
          <g transform={`rotate(${backLegDeg} 68 106)`} style={{ transition: 'transform 95ms ease-out' }}>
            {/* Thigh */}
            <path
              d={isBulky ? 'M54 102 L78 102 L75 134 L57 134 Z' : 'M58 102 L74 102 L72 132 L59 132 Z'}
              fill={isSkeleton ? '#a8a29e' : fighter.giDark}
              stroke="#09090b"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            {/* Knee crease highlight */}
            <path d="M60 120 Q67 124 72 119" stroke={fighter.gi} strokeWidth="2" fill="none" opacity="0.6" />
            {/* Shin / Calf */}
            <path
              d={isBulky ? 'M56 130 L74 130 L72 152 L57 152 Z' : 'M59 129 L72 129 L70 151 L60 151 Z'}
              fill={isSkeleton ? '#d6d3d1' : fighter.skinDark}
              stroke="#09090b"
              strokeWidth="2.2"
            />
            {/* Wrapped shin guard + ninja boot */}
            <path
              d="M55 138 L73 138 L72 152 L57 152 Z"
              fill="#18181b"
              stroke="#09090b"
              strokeWidth="2"
            />
            <line x1="56" y1="143" x2="72" y2="143" stroke={fighter.accent} strokeWidth="2.2" />
            <path
              d="M54 150 L73 150 L84 162 Q82 166 72 166 L54 166 Z"
              fill="#111827"
              stroke="#09090b"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path d="M58 162 L81 162" stroke={fighter.accent} strokeWidth="2" />
          </g>
        )}

        {/* BACK ARM */}
        <g transform={`rotate(${backArmDeg} 58 64)`} style={{ transition: 'transform 95ms ease-out' }}>
          <path
            d={isBulky ? 'M46 58 L64 58 L62 84 L48 84 Z' : 'M49 58 L63 58 L61 83 L50 83 Z'}
            fill={isSkeleton ? '#d6d3d1' : fighter.skinDark}
            stroke="#09090b"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect
            x={isBulky ? 46 : 49}
            y="80"
            width={isBulky ? 16 : 13}
            height="20"
            rx="4"
            fill={fighter.accent}
            stroke="#09090b"
            strokeWidth="2.1"
          />
          {/* Taped Fist */}
          <path
            d={isBulky ? 'M45 97 L64 97 L65 111 L46 111 Z' : 'M48 97 L63 97 L64 109 L49 109 Z'}
            fill={fighter.skinDark}
            stroke="#09090b"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <line x1="52" y1="99" x2="52" y2="108" stroke="#09090b" strokeWidth="1.2" opacity="0.5" />
          <line x1="57" y1="99" x2="57" y2="108" stroke="#09090b" strokeWidth="1.2" opacity="0.5" />
        </g>

        {/* FRONT LEG */}
        {!isGhost ? (
          <g transform={`rotate(${frontLegDeg} 86 104)`} style={{ transition: 'transform 95ms ease-out' }}>
            {/* Sculpted Thigh */}
            <path
              d={isBulky ? 'M73 101 L98 101 L94 135 L75 135 Z' : 'M75 101 L93 101 L90 133 L76 133 Z'}
              fill={isPowerKick ? '#ffd62e' : isSkeleton ? '#e7e5e4' : `url(#${gradGi})`}
              stroke="#09090b"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            {/* Highlight fold */}
            <path d="M80 107 L85 129" stroke={isPowerKick ? '#ffffff' : fighter.giLight} strokeWidth="2.4" opacity="0.55" strokeLinecap="round" />
            {/* Shin / Calf */}
            <path
              d={isBulky ? 'M74 131 L93 131 L91 153 L75 153 Z' : 'M76 130 L90 130 L88 152 L77 152 Z'}
              fill={isPowerKick ? '#f97316' : isSkeleton ? '#f5f5f4' : `url(#${gradSkin})`}
              stroke="#09090b"
              strokeWidth="2.3"
            />
            {/* Armored shin wrap */}
            <path
              d="M73 138 L92 138 L91 153 L75 153 Z"
              fill={isPowerKick ? '#fef08a' : '#18181b'}
              stroke="#09090b"
              strokeWidth="2.1"
            />
            <line x1="74" y1="143" x2="91" y2="143" stroke={fighter.accent} strokeWidth="2.4" />
            <line x1="75" y1="148" x2="90" y2="148" stroke={fighter.accent} strokeWidth="1.6" opacity="0.8" />
            {/* Combat Boot */}
            <path
              d="M73 151 L91 151 L104 163 Q102 167 90 167 L73 167 Z"
              fill={isPowerKick ? '#fde047' : '#0f172a'}
              stroke="#09090b"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <path d="M77 162 L99 162" stroke={fighter.accent} strokeWidth="2.2" />
            {/* Kick swoosh arc */}
            {isKick && (
              <path
                d="M98 118 Q128 134 110 166"
                fill="none"
                stroke={isPowerKick ? '#ffd62e' : '#ffffff'}
                strokeWidth={isPowerKick ? 6 : 3.5}
                strokeLinecap="round"
                opacity="0.85"
              />
            )}
          </g>
        ) : (
          <path
            d={`M54 104 Q76 ${160 + sashWave} 60 172 Q86 154 96 172 Q106 142 98 104 Z`}
            fill="#67e8f9"
            stroke="#0891b2"
            strokeWidth="2"
            opacity="0.62"
          />
        )}

        {/* SCULPTED TORSO / MARTIAL ARTS GI / ARMOR */}
        <path
          d={
            isBulky
              ? 'M42 54 Q78 44 114 54 L104 108 L52 108 Z'
              : isWoman
                ? 'M56 56 Q78 48 100 56 L91 82 L95 106 L61 106 L65 82 Z'
                : 'M48 55 Q78 46 108 55 L96 107 L60 107 Z'
          }
          fill={isSkeleton ? '#1c1917' : `url(#${gradGi})`}
          stroke="#09090b"
          strokeWidth="3"
          strokeLinejoin="round"
        />

        {/* 16-bit Gi shading lines, pectorals, or ribcage */}
        {isSkeleton ? (
          <g>
            <rect x="64" y="64" width="28" height="5" rx="2.5" fill="#f5f5f4" stroke="#09090b" strokeWidth="1.2" />
            <rect x="66" y="74" width="24" height="5" rx="2.5" fill="#e7e5e4" stroke="#09090b" strokeWidth="1.2" />
            <rect x="68" y="84" width="20" height="5" rx="2.5" fill="#d6d3d1" stroke="#09090b" strokeWidth="1.2" />
            <rect x="75" y="61" width="6" height="36" rx="2" fill="#f5f5f4" />
          </g>
        ) : (
          <g>
            {/* V-neck chest opening */}
            <path d="M66 54 L78 78 L90 54 Z" fill={`url(#${gradSkin})`} stroke="#09090b" strokeWidth="1.6" />
            {/* Chest muscle shading */}
            <path d="M72 62 Q78 65 84 62" stroke={fighter.skinDark} strokeWidth="1.6" fill="none" />
            {/* Embroidered lapel / MK-style vest trim */}
            <path d="M62 54 L78 83 L94 54" fill="none" stroke={fighter.accent} strokeWidth="4.5" strokeLinejoin="round" />
            <path d="M64 54 L78 79 L92 54" fill="none" stroke="#ffffff" strokeWidth="1" opacity="0.35" />
            {/* Fabric folds */}
            <path d="M64 88 L74 96" stroke={fighter.giDark} strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
            <path d="M92 88 L82 96" stroke={fighter.giDark} strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
            {/* Armored shoulder pauldrons */}
            <path
              d={isBulky ? 'M38 56 Q48 45 60 54 L56 68 Q44 69 38 56 Z' : 'M45 57 Q53 47 64 55 L60 66 Q50 67 45 57 Z'}
              fill={`url(#${gradGi})`}
              stroke="#09090b"
              strokeWidth="2.3"
            />
            <path
              d={isBulky ? 'M96 54 Q108 45 118 56 Q112 69 100 68 Z' : 'M92 55 Q103 47 111 57 Q106 67 96 66 Z'}
              fill={`url(#${gradGi})`}
              stroke="#09090b"
              strokeWidth="2.3"
            />
            <path d="M47 56 Q55 51 61 55" stroke={fighter.accent} strokeWidth="2" fill="none" />
            <path d="M95 55 Q101 51 109 56" stroke={fighter.accent} strokeWidth="2" fill="none" />
          </g>
        )}

        {/* Sash Belt + Loincloth Flap */}
        <rect
          x={isBulky ? 50 : 58}
          y="96"
          width={isBulky ? 56 : 40}
          height="11"
          rx="3"
          fill={fighter.accent}
          stroke="#09090b"
          strokeWidth="2.3"
        />
        <path
          d={`M70 106 L86 106 L${88 + sashWave * 0.4} 130 L78 124 L${68 + sashWave * 0.4} 132 Z`}
          fill={fighter.accent}
          stroke="#09090b"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* HEAD + NECK + ARCHETYPE FEATURES */}
        <g>
          {/* Neck */}
          <rect x="71" y="42" width="14" height="14" rx="3" fill={`url(#${gradSkin})`} stroke="#09090b" strokeWidth="2.2" />

          {/* Ears / Horns */}
          {fighter.ears === 'cat' && (
            <>
              <polygon points="60,25 55,6 70,20" fill={fighter.gi} stroke="#09090b" strokeWidth="2.2" />
              <polygon points="86,20 101,6 96,25" fill={fighter.gi} stroke="#09090b" strokeWidth="2.2" />
            </>
          )}
          {(fighter.ears === 'wolf' || isWerewolf) && (
            <>
              <polygon points="59,24 50,2 72,18" fill={isWerewolf ? '#57534e' : fighter.gi} stroke="#09090b" strokeWidth="2.2" />
              <polygon points="85,18 106,2 97,24" fill={isWerewolf ? '#57534e' : fighter.gi} stroke="#09090b" strokeWidth="2.2" />
            </>
          )}
          {fighter.ears === 'bear' && (
            <>
              <circle cx="62" cy="18" r="8" fill={fighter.gi} stroke="#09090b" strokeWidth="2.2" />
              <circle cx="94" cy="18" r="8" fill={fighter.gi} stroke="#09090b" strokeWidth="2.2" />
            </>
          )}
          {fighter.ears === 'horn' && (
            <>
              <polygon points="62,21 48,2 70,17" fill={fighter.accent} stroke="#09090b" strokeWidth="2" />
              <polygon points="88,17 108,2 96,21" fill={fighter.accent} stroke="#09090b" strokeWidth="2" />
            </>
          )}

          {/* Frankenstein neck bolts */}
          {fighter.archetype === 'frankenstein' && (
            <>
              <rect x="52" y="38" width="11" height="5.5" rx="1.5" fill="#cbd5e1" stroke="#09090b" strokeWidth="1.6" />
              <rect x="93" y="38" width="11" height="5.5" rx="1.5" fill="#cbd5e1" stroke="#09090b" strokeWidth="1.6" />
            </>
          )}

          {/* Sculpted Jaw & Head */}
          {isAlien ? (
            <path
              d="M62 28 Q62 8 78 8 Q94 8 94 28 Q94 46 78 51 Q62 46 62 28 Z"
              fill={`url(#${gradSkin})`}
              stroke="#09090b"
              strokeWidth="2.6"
            />
          ) : (
            <path
              d={
                isBulky
                  ? 'M58 24 Q58 10 78 10 Q98 10 98 24 L96 42 Q88 50 78 50 Q68 50 60 42 Z'
                  : 'M61 24 Q61 11 78 11 Q95 11 95 24 L93 40 Q86 49 78 49 Q70 49 63 40 Z'
              }
              fill={`url(#${gradSkin})`}
              stroke="#09090b"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
          )}

          {/* Hair / Hood */}
          {!isAlien && !isSkeleton && (
            <path
              d={
                isNinja
                  ? 'M60 22 Q78 7 96 22 L95 16 Q78 4 61 16 Z'
                  : 'M59 24 Q66 7 82 9 Q95 11 97 24 Q88 18 78 20 Q68 18 59 24 Z'
              }
              fill={isNinja ? fighter.gi : fighter.hair}
              stroke="#09090b"
              strokeWidth="2"
            />
          )}

          {/* Ninja Mask */}
          {isNinja && (
            <>
              <path
                d="M62 31 Q78 46 95 31 L93 44 Q78 52 64 44 Z"
                fill={`url(#${gradGi})`}
                stroke="#09090b"
                strokeWidth="2.2"
              />
              <path d="M68 38 L88 38" stroke={fighter.giDark} strokeWidth="1.6" />
              <path d="M71 43 L85 43" stroke={fighter.giDark} strokeWidth="1.6" />
            </>
          )}

          {/* Headband */}
          <rect
            x="59"
            y="19"
            width="38"
            height="7"
            rx="2"
            fill={fighter.archetype === 'frankenstein' ? '#18181b' : fighter.accent}
            stroke="#09090b"
            strokeWidth="1.8"
          />

          {/* Eyes & Brows */}
          {isAlien ? (
            <>
              <ellipse cx="72" cy="29" rx="5" ry="7" fill="#09090b" transform="rotate(-14 72 29)" />
              <ellipse cx="86" cy="29" rx="5" ry="7" fill="#09090b" transform="rotate(14 86 29)" />
              <circle cx="71" cy="26" r="1.4" fill="#bbf7d0" />
              <circle cx="85" cy="26" r="1.4" fill="#bbf7d0" />
            </>
          ) : isSkeleton ? (
            <>
              <circle cx="72" cy="30" r="4.5" fill="#09090b" />
              <circle cx="86" cy="30" r="4.5" fill="#09090b" />
              <circle cx="72" cy="30" r="1.7" fill="#ffd62e" />
              <circle cx="86" cy="30" r="1.7" fill="#ffd62e" />
              <rect x="71" y="39" width="14" height="6" rx="1" fill="#f5f5f4" stroke="#09090b" strokeWidth="1.2" />
              <line x1="75" y1="39" x2="75" y2="45" stroke="#09090b" strokeWidth="1" />
              <line x1="80" y1="39" x2="80" y2="45" stroke="#09090b" strokeWidth="1" />
            </>
          ) : (
            <>
              {/* Angry arcade brow */}
              <path d="M67 25 L76 28" stroke="#09090b" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M91 25 L82 28" stroke="#09090b" strokeWidth="2.4" strokeLinecap="round" />
              <rect
                x="69"
                y="28"
                width="6"
                height="3.2"
                rx="0.8"
                fill={isShadow || isWerewolf || isFangs ? '#ef4444' : isGhost ? '#67e8f9' : '#ffffff'}
              />
              <rect
                x="82"
                y="28"
                width="7.5"
                height="3.4"
                rx="0.8"
                fill={isShadow || isWerewolf || isFangs ? '#ef4444' : isGhost ? '#67e8f9' : '#fef08a'}
              />
              {!isNinja && (
                <path
                  d={isHit ? 'M74 41 Q80 37 86 41' : 'M74 40 L86 39'}
                  stroke="#09090b"
                  strokeWidth="2"
                  strokeLinecap="round"
                  fill="none"
                />
              )}
            </>
          )}

          {(isFangs || isWerewolf) && (
            <>
              <polygon points="73,40 76,47 78,40" fill="#ffffff" stroke="#09090b" strokeWidth="1" />
              <polygon points="82,40 84,47 87,40" fill="#ffffff" stroke="#09090b" strokeWidth="1" />
            </>
          )}
          {/* Authentic Pikachu pointed black-tipped ears */}
          {fighter.id === 'pikachu' && (
            <>
              <path d="M62 22 L42 -4 L70 15 Z" fill="#facc15" stroke="#09090b" strokeWidth="2.2" strokeLinejoin="round" />
              <path d="M48 4 L42 -4 L54 4 Z" fill="#09090b" />
              <path d="M88 15 L114 -4 L95 22 Z" fill="#facc15" stroke="#09090b" strokeWidth="2.2" strokeLinejoin="round" />
              <path d="M108 4 L114 -4 L102 4 Z" fill="#09090b" />
            </>
          )}
          {/* Restored contour-clipped character face (no circular border!) */}
          <image
            href={fighter.portrait}
            x={55}
            y={6}
            width={46}
            height={46}
            preserveAspectRatio="xMidYMin slice"
            clipPath={`url(#face-clip-${uid})`}
          />
          {fighter.id === 'pikachu' && (
            <>
              <circle cx="65" cy="36" r="4.2" fill="#ef4444" opacity="0.88" />
              <circle cx="91" cy="36" r="4.2" fill="#ef4444" opacity="0.88" />
            </>
          )}
          {fighter.id === 'mario' && (
            <path d="M56 17 Q78 2 100 17 L106 21 L56 21 Z" fill="#dc2626" stroke="#09090b" strokeWidth="2" />
          )}
          {fighter.id === 'kratos' && (
            <path d="M68 14 L74 14 L70 42 L64 40 Z" fill="#b91c1c" opacity="0.8" />
          )}
          {fighter.id === 'chunli' && (
            <>
              <circle cx="58" cy="18" r="7" fill={fighter.hair} stroke={fighter.accent} strokeWidth="2" />
              <circle cx="98" cy="18" r="7" fill={fighter.hair} stroke={fighter.accent} strokeWidth="2" />
            </>
          )}
        </g>

        {/* FRONT ARM (Bicep + Forearm + Gauntlet + Punch Trail / Archer Bow) */}
        <g transform={`rotate(${frontArmDeg} 96 63)`} style={{ transition: 'transform 95ms ease-out' }}>
          {/* Bicep */}
          <path
            d={isBulky ? 'M86 58 L108 58 L105 85 L88 85 Z' : 'M88 58 L104 58 L102 83 L89 83 Z'}
            fill={isSkeleton ? '#f5f5f4' : `url(#${gradSkin})`}
            stroke="#09090b"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <g transform={`rotate(${frontForearmDeg} 96 82)`}>
            {/* Forearm wrap / bracer */}
            <rect
              x={isBulky ? 88 : 90}
              y="79"
              width={isBulky ? 17 : 14}
              height={isPunch || isSpecial ? 28 : 22}
              rx="4.5"
              fill={isSpecial ? '#ffd62e' : fighter.accent}
              stroke="#09090b"
              strokeWidth="2.3"
            />
            <line
              x1={isBulky ? 89 : 91}
              y1="86"
              x2={isBulky ? 104 : 103}
              y2="86"
              stroke="#ffffff"
              strokeWidth="1.5"
              opacity="0.45"
            />
            {/* Fist */}
            <path
              d={
                isPunch
                  ? 'M86 105 L109 105 L110 123 L87 123 Z'
                  : isBulky
                    ? 'M87 99 L106 99 L107 114 L88 114 Z'
                    : 'M89 99 L105 99 L106 112 L90 112 Z'
              }
              fill={isSpecial ? '#fef08a' : fighter.skin}
              stroke="#09090b"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            {isPunch && (
              <path
                d="M112 104 L126 113 L112 122"
                fill="none"
                stroke="#ffd62e"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </g>
          {isArcher && (
            <g>
              <path d="M112 58 Q138 86 112 118" fill="none" stroke="#a16207" strokeWidth="5.5" strokeLinecap="round" />
              <path d="M112 58 Q138 86 112 118" fill="none" stroke="#ffd62e" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="112" y1="58" x2="112" y2="118" stroke="#f8fafc" strokeWidth="1.4" />
            </g>
          )}
        </g>

        {/* Energy Guard Shield */}
        {isBlock && (
          <path
            d="M112 22 Q138 78 112 138"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="8"
            strokeLinecap="round"
            opacity="0.9"
          />
        )}
      </g>
    </svg>
  );
};

// Rich 16-bit Parallax Arena Scenery with animated torches/clouds/lanterns
const ArenaLandmark: React.FC<{ arena: ArenaStage; frame: number }> = ({ arena, frame }) => {
  const drift = (frame * 1.8) % 100;
  return (
    <>
      {/* Drifting pixel-feel clouds */}
      <div
        className="absolute top-6 h-5 w-28 rounded-full bg-white/10 blur-[2px] pointer-events-none"
        style={{ left: `${drift}%` }}
      />
      <div
        className="absolute top-12 h-4 w-20 rounded-full bg-white/10 blur-[2px] pointer-events-none"
        style={{ left: `${(drift + 52) % 100}%` }}
      />

      {/* Side Brazier Torches */}
      <div className="absolute left-4 sm:left-8 bottom-14 flex flex-col items-center pointer-events-none">
        <div
          className="w-5 h-7 rounded-full blur-[2px] animate-pulse"
          style={{ background: `radial-gradient(circle, #ffffff 0%, ${arena.torchColor} 55%, transparent 100%)` }}
        />
        <div className="w-6 h-2.5 bg-stone-800 border border-stone-500 rounded-t-sm" />
        <div className="w-3.5 h-10 bg-stone-900 border-x border-stone-700" />
      </div>
      <div className="absolute right-4 sm:right-8 bottom-14 flex flex-col items-center pointer-events-none">
        <div
          className="w-5 h-7 rounded-full blur-[2px] animate-pulse"
          style={{ background: `radial-gradient(circle, #ffffff 0%, ${arena.torchColor} 55%, transparent 100%)` }}
        />
        <div className="w-6 h-2.5 bg-stone-800 border border-stone-500 rounded-t-sm" />
        <div className="w-3.5 h-10 bg-stone-900 border-x border-stone-700" />
      </div>

      {/* Stage-specific centerpiece */}
      {arena.landmark === 'moon' && (
        <>
          <div className="absolute top-6 left-1/2 -translate-x-1/2 w-24 h-24 rounded-full bg-purple-100/90 shadow-[0_0_55px_#c084fc] border-2 border-purple-200/70" />
          <div className="absolute bottom-14 inset-x-14 flex justify-around opacity-60">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex flex-col items-center">
                <div className="w-12 h-3 bg-slate-800 border-t border-purple-300/40" />
                <div className="w-8 h-24 sm:h-28 bg-slate-950 border-x border-purple-500/20" />
              </div>
            ))}
          </div>
        </>
      )}
      {arena.landmark === 'temple' && (
        <div className="absolute bottom-14 left-1/2 -translate-x-1/2 flex flex-col items-center opacity-70">
          <div className="w-20 h-4 bg-amber-950 rounded-t-full border-t-2 border-[#ffd62e]" />
          <div className="w-16 h-9 bg-stone-900 border-x-2 border-[#ffd62e]/70" />
          <div className="w-36 h-4 bg-amber-950 border-t-2 border-[#ffd62e]" />
          <div className="w-28 h-11 bg-stone-900 border-x-2 border-amber-700/60 flex justify-around pt-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ffd62e] animate-pulse" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#ffd62e] animate-pulse" />
          </div>
          <div className="w-48 h-4 bg-amber-950 border-t-2 border-[#ffd62e]" />
          <div className="w-40 h-14 bg-stone-950" />
        </div>
      )}
      {arena.landmark === 'volcano' && (
        <>
          <div className="absolute bottom-14 left-1/2 -translate-x-1/2 w-0 h-0 border-x-[150px] border-x-transparent border-b-[130px] border-b-stone-950/95" />
          <div className="absolute bottom-[132px] left-1/2 -translate-x-1/2 w-16 h-7 rounded-full bg-orange-400 blur-sm animate-pulse" />
          <div className="absolute bottom-[135px] left-1/2 -translate-x-1/2 w-8 h-3 rounded-full bg-[#fef08a]" />
        </>
      )}
      {arena.landmark === 'city' && (
        <div className="absolute bottom-14 inset-x-6 flex items-end justify-between gap-2 opacity-75">
          {[42, 74, 56, 98, 64, 92, 48, 82].map((h, i) => (
            <div key={i} className="flex-1 bg-slate-950 border-t-2 border-sky-400/80 relative overflow-hidden" style={{ height: `${h}px` }}>
              <div className="grid grid-cols-2 gap-1 p-1 opacity-55">
                {Array.from({ length: 6 }).map((_, w) => (
                  <span key={w} className={`h-1.5 rounded-[1px] ${w % 2 === i % 2 ? 'bg-[#ffd62e]' : 'bg-sky-300/40'}`} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {arena.landmark === 'forest' && (
        <div className="absolute bottom-14 inset-x-4 flex items-end justify-around opacity-70">
          {[1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="flex flex-col items-center">
              <div className="w-0 h-0 border-x-[20px] border-x-transparent border-b-[52px] border-b-emerald-950" />
              <div className="w-0 h-0 border-x-[26px] border-x-transparent border-b-[38px] border-b-emerald-900 -mt-6" />
              <div className="w-3.5 h-10 bg-stone-900" />
            </div>
          ))}
        </div>
      )}
      {arena.landmark === 'desert' && (
        <>
          <div className="absolute top-6 right-16 w-20 h-20 rounded-full bg-amber-100 shadow-[0_0_50px_#fef08a]" />
          <div className="absolute bottom-14 left-12 w-0 h-0 border-x-[62px] border-x-transparent border-b-[82px] border-b-amber-900/85" />
          <div className="absolute bottom-14 right-14 w-0 h-0 border-x-[48px] border-x-transparent border-b-[64px] border-b-amber-950/90" />
        </>
      )}
      {arena.landmark === 'ice' && (
        <div className="absolute bottom-14 inset-x-0 flex items-end justify-around opacity-75">
          {[54, 92, 68, 114, 78].map((h, i) => (
            <div
              key={i}
              className="w-0 h-0 border-x-[42px] border-x-transparent border-b-sky-100/85"
              style={{ borderBottomWidth: `${h}px` }}
            />
          ))}
        </div>
      )}
      {arena.landmark === 'bridge' && (
        <div className="absolute inset-x-0 bottom-14 h-28 border-t-4 border-[#ffd62e]/45 flex justify-around opacity-65">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="w-3 h-full bg-slate-900 border-x border-slate-700" />
          ))}
        </div>
      )}
      {arena.landmark === 'dojo' && (
        <div className="absolute inset-x-10 top-6 bottom-14 border-x-4 border-amber-900/80 flex items-center justify-center opacity-50">
          <div className="w-28 h-28 rounded-full border-4 border-[#ffd62e] flex items-center justify-center">
            <span className="font-display font-black text-3xl text-[#ffd62e]">武</span>
          </div>
        </div>
      )}
      {arena.landmark === 'cosmos' && (
        <>
          <div className="absolute top-6 left-12 w-12 h-12 rounded-full bg-fuchsia-400/65 shadow-[0_0_24px_#e879f9]" />
          <div className="absolute top-12 right-14 w-16 h-16 rounded-full bg-indigo-400/55 border-2 border-purple-200/50" />
        </>
      )}
    </>
  );
};

export const FighterMk3Canvas: React.FC<FighterMk3CanvasProps> = ({
  onMatchFinish,
  fullscreen = false,
  muted = false,
}) => {
  const [p1Id, setP1Id] = useState<string>(ROSTER[15].id); // Scorpion
  const [cpuId, setCpuId] = useState<string>(ROSTER[14].id); // Ryu
  const [arenaId, setArenaId] = useState<string>(ARENAS[0].id); // Apocalyptic Crystal City
  const [pHp, setPHp] = useState(MAX_HP);
  const [cHp, setCHp] = useState(MAX_HP);
  const [pPos, setPPos] = useState(26);
  const [cPos, setCPos] = useState(74);
  const [pAction, setPAction] = useState<PoseAction>('idle');
  const [cAction, setCAction] = useState<PoseAction>('idle');
  const [pPunchHand, setPPunchHand] = useState<'L' | 'R'>('R');
  const [pKickLeg, setPKickLeg] = useState<'L' | 'R'>('R');
  const [pFlyingKick, setPFlyingKick] = useState(false);
  const [frame, setFrame] = useState(0);
  const [impactSpark, setImpactSpark] = useState<{ x: number; text: string; color: string } | null>(null);
  const [bloodBurst, setBloodBurst] = useState<{ id: number; x: number; intensity: 'normal' | 'heavy' | 'special' } | null>(null);
  const [dustPuff, setDustPuff] = useState<number | null>(null);
  const [arenaShake, setArenaShake] = useState(false);
  const [specialBeam, setSpecialBeam] = useState(false);
  const [timer, setTimer] = useState(90);
  const [specialCharge, setSpecialCharge] = useState(50);
  const [projectile, setProjectile] = useState<{ x: number; kind: 'fire' | 'arrow' } | null>(null);
  const [round, setRound] = useState<1 | 2>(1);
  const [pRoundsWon, setPRoundsWon] = useState(0);
  const [cRoundsWon, setCRoundsWon] = useState(0);
  const [status, setStatus] = useState<'ready' | 'playing' | 'round_break' | 'finish_ko' | 'finisher' | 'done'>('ready');
  const [isPaused, setIsPaused] = useState(false);
  const isPausedRef = useRef(false);
  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);
  const [banner, setBanner] = useState('ELIGE TU LUCHADOR Y ESCENARIO');
  const [isBlocking, setIsBlocking] = useState(false);
  const [isDodging, setIsDodging] = useState(false);
  const [activeFinisher, setActiveFinisher] = useState<FinisherId | null>(null);

  const audioRef = useRef<AudioContext | null>(null);
  const moveHoldRef = useRef<'left' | 'right' | null>(null);
  const lastPunchHandRef = useRef<'L' | 'R'>('L');
  const lastKickLegRef = useRef<'L' | 'R'>('L');
  const isAirborneRef = useRef(false);
  const isCrouchingRef = useRef(false);
  const pPosRef = useRef(26);
  const cPosRef = useRef(74);
  const pHpRef = useRef(MAX_HP);
  const cHpRef = useRef(MAX_HP);
  const roundRef = useRef<1 | 2>(1);
  const pRoundsWonRef = useRef(0);
  const cRoundsWonRef = useRef(0);
  const roundEndingRef = useRef(false);
  const bloodSeqRef = useRef(1);
  const sparkTimerRef = useRef<number | null>(null);
  const bloodTimerRef = useRef<number | null>(null);

  pPosRef.current = pPos;
  cPosRef.current = cPos;
  pHpRef.current = pHp;
  cHpRef.current = cHp;
  roundRef.current = round;
  pRoundsWonRef.current = pRoundsWon;
  cRoundsWonRef.current = cRoundsWon;

  const p1 = ROSTER.find((f) => f.id === p1Id) || ROSTER[0];
  const cpu = ROSTER.find((f) => f.id === cpuId) || ROSTER[1];
  const arena = ARENAS.find((a) => a.id === arenaId) || ARENAS[0];

  const playSfx = useCallback(
    (type: Parameters<typeof playNinjaSfx>[1]) => {
      if (muted) return;
      playNinjaSfx(audioRef, type);
    },
    [muted]
  );

  const triggerShake = useCallback((ms = 190) => {
    setArenaShake(true);
    window.setTimeout(() => setArenaShake(false), ms);
  }, []);

  const showDust = useCallback((x: number) => {
    setDustPuff(x);
    window.setTimeout(() => setDustPuff((cur) => (cur === x ? null : cur)), 240);
  }, []);

  const showImpactEffect = useCallback(
    (x: number, text: string, color: string, bloodIntensity: 'normal' | 'heavy' | 'special' | null = 'normal', durationMs = 680) => {
      setImpactSpark({ x, text, color });
      if (sparkTimerRef.current) window.clearTimeout(sparkTimerRef.current);
      sparkTimerRef.current = window.setTimeout(() => {
        setImpactSpark(null);
      }, durationMs);

      if (bloodIntensity) {
        const id = bloodSeqRef.current++;
        setBloodBurst({ id, x, intensity: bloodIntensity });
        if (bloodTimerRef.current) window.clearTimeout(bloodTimerRef.current);
        const bloodDur = bloodIntensity === 'special' ? 980 : bloodIntensity === 'heavy' ? 820 : 680;
        bloodTimerRef.current = window.setTimeout(() => {
          setBloodBurst((cur) => (cur && cur.id === id ? null : cur));
        }, bloodDur);
      }
    },
    []
  );

  // Silky 60fps animation & smooth delta-time movement loop
  useEffect(() => {
    let rafId = 0;
    let last = performance.now();
    let frameAcc = 0;
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (isPausedRef.current) {
        rafId = requestAnimationFrame(step);
        return;
      }
      frameAcc += dt;
      if (frameAcc >= 0.085) {
        frameAcc = 0;
        setFrame((f) => f + 1);
      }
      if (status === 'playing' && moveHoldRef.current) {
        const dir = moveHoldRef.current;
        const speed = 34 * dt;
        setPPos((cur) => {
          const maxRight = Math.max(16, cPosRef.current - 11);
          return dir === 'left' ? Math.max(8, cur - speed) : Math.min(maxRight, cur + speed);
        });
        setPAction((cur) => (cur === 'idle' || cur === 'walk' ? 'walk' : cur));
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [status]);

  const resolveRoundEnd = useCallback(
    (roundWinner: 'p1' | 'cpu' | 'draw', nextPHp: number, nextCHp: number) => {
      if (roundEndingRef.current) return true;
      roundEndingRef.current = true;
      setProjectile(null);
      setSpecialBeam(false);
      moveHoldRef.current = null;

      const nextPRounds = pRoundsWonRef.current + (roundWinner === 'p1' ? 1 : 0);
      const nextCRounds = cRoundsWonRef.current + (roundWinner === 'cpu' ? 1 : 0);
      setPRoundsWon(nextPRounds);
      setCRoundsWon(nextCRounds);
      pRoundsWonRef.current = nextPRounds;
      cRoundsWonRef.current = nextCRounds;

      if (roundRef.current === 1) {
        setStatus('round_break');
        setBanner(
          roundWinner === 'p1'
            ? `¡RONDA 1 PARA ${p1.name.toUpperCase()}!`
            : roundWinner === 'cpu'
              ? `RONDA 1 PARA ${cpu.name.toUpperCase()}`
              : 'RONDA 1 EMPATADA'
        );
        triggerShake(260);
        window.setTimeout(() => {
          setRound(2);
          roundRef.current = 2;
          setPHp(MAX_HP);
          setCHp(MAX_HP);
          setPPos(18);
          setCPos(82);
          setPAction('idle');
          setCAction('idle');
          setPFlyingKick(false);
          isAirborneRef.current = false;
          isCrouchingRef.current = false;
          setIsBlocking(false);
          setIsDodging(false);
          setTimer(90);
          setBanner('RONDA 2 · ¡FIGHT!');
          roundEndingRef.current = false;
          setStatus('playing');
        }, 1550);
        return true;
      }

      // End of Round 2: Fatality ONLY unlocks if player won BOTH rounds (2-0)!
      if (nextPRounds === 2 && nextCRounds === 0) {
        setStatus('finish_ko');
        setBanner('¡GANASTE 2-0! · ¡FATALITY DISPONIBLE!');
        playSfx('finisher');
        triggerShake(420);
        showAppPopup({
          tone: 'victory',
          badge: 'Arena Mortal · 2-0',
          title: '¡FATALITY DISPONIBLE!',
          body: 'Ganaste las dos rondas seguidas. Pulsa el botón rojo FATALITY para rematar.',
        });
        return true;
      }

      setStatus('done');
      if (nextCRounds === 2 && nextPRounds === 0) {
        setBanner(`K.O. · GANÓ ${cpu.name.toUpperCase()} (0-2)`);
        showAppPopup({
          tone: 'defeat',
          badge: 'Arena Mortal · K.O.',
          title: '¡PERDISTE 0-2!',
          body: `Ganó ${cpu.name}. ¡Pulsa Revancha e inténtalo de nuevo!`,
        });
        onMatchFinish('loss', Math.max(40, Math.round(((MAX_HP - nextCHp) / MAX_HP) * 200)));
      } else {
        setBanner(`EMPATE ${nextPRounds}-${nextCRounds} · SIN FATALITY`);
        showAppPopup({
          tone: 'info',
          badge: 'Arena Mortal · 1-1',
          title: '¡EMPATE 1-1!',
          body: 'Cada luchador ganó una ronda. Sin Fatality en este combate.',
        });
        onMatchFinish('draw', Math.max(150, Math.round((nextPHp / MAX_HP) * 400)));
      }
      return true;
    },
    [cpu.name, p1.name, onMatchFinish, playSfx, triggerShake]
  );

  const checkHpEnd = useCallback(
    (nextPHp: number, nextCHp: number) => {
      if (nextCHp <= 0) {
        return resolveRoundEnd('p1', nextPHp, 0);
      }
      if (nextPHp <= 0) {
        return resolveRoundEnd('cpu', 0, nextCHp);
      }
      return false;
    },
    [resolveRoundEnd]
  );

  // Arcade round timer
  useEffect(() => {
    if (status !== 'playing') return;
    const t = window.setInterval(() => {
      if (isPausedRef.current) return;
      setTimer((prev) => {
        if (prev <= 1) {
          const res: 'p1' | 'cpu' | 'draw' =
            pHpRef.current > cHpRef.current ? 'p1' : pHpRef.current < cHpRef.current ? 'cpu' : 'draw';
          resolveRoundEnd(res, pHpRef.current, cHpRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1250);
    return () => window.clearInterval(t);
  }, [status, resolveRoundEnd]);

  // CPU AI loop
  useEffect(() => {
    if (status !== 'playing') return;
    const aiInterval = window.setInterval(() => {
      if (roundEndingRef.current || isPausedRef.current) return;
      const targetLunge = Math.max(pPosRef.current + 14, 42);
      setCAction('strike');
      setCPos(Math.min(88, targetLunge));
      setPHp((curP) => {
        const cpuDmgRaw = 4 + Math.floor(Math.random() * 3);
        const evaded = isDodging || isCrouchingRef.current || isAirborneRef.current;
        const cpuDmg = evaded ? 0 : isBlocking ? Math.max(1, Math.floor(cpuDmgRaw * 0.25)) : cpuDmgRaw;
        const nextP = Math.max(0, curP - cpuDmg);
        showImpactEffect(
          Math.max(16, pPosRef.current + 4),
          evaded ? '¡ESQUIVA!' : isBlocking ? 'DEFENSA' : `-${cpuDmg}`,
          evaded ? '#38bdf8' : isBlocking ? '#60a5fa' : '#fb923c',
          evaded || isBlocking ? null : 'normal',
          620
        );
        if (!isBlocking && !evaded) {
          setPAction('hit');
          setSpecialCharge((ch) => Math.min(100, ch + 6));
          playSfx('punch');
          triggerShake(150);
        } else {
          playSfx('block');
        }
        if (nextP <= 0) {
          checkHpEnd(0, cHpRef.current);
        }
        return nextP;
      });
      window.setTimeout(() => {
        setCPos(82);
        setCAction('idle');
        setPAction((cur) => (cur === 'hit' ? 'idle' : cur));
      }, 360);
    }, 1850);
    return () => window.clearInterval(aiInterval);
  }, [status, isBlocking, isDodging, playSfx, triggerShake, checkHpEnd, showImpactEffect]);

  const startFight = () => {
    roundEndingRef.current = false;
    setIsPaused(false);
    setRound(1);
    roundRef.current = 1;
    setPRoundsWon(0);
    setCRoundsWon(0);
    pRoundsWonRef.current = 0;
    cRoundsWonRef.current = 0;
    setPHp(MAX_HP);
    setCHp(MAX_HP);
    setPPos(18);
    setCPos(82);
    setPAction('idle');
    setCAction('idle');
    setPFlyingKick(false);
    isAirborneRef.current = false;
    isCrouchingRef.current = false;
    setImpactSpark(null);
    setBloodBurst(null);
    setSpecialBeam(false);
    setProjectile(null);
    setIsBlocking(false);
    setIsDodging(false);
    setActiveFinisher(null);
    setTimer(90);
    setSpecialCharge(50);
    setBanner('RONDA 1 · ¡FIGHT!');
    setStatus('playing');
  };

  const triggerFinisher = (id: FinisherId) => {
    setActiveFinisher(id);
    setStatus('finisher');
    const info = FINISHERS.find((f) => f.id === id);
    setBanner(`¡${info?.label.toUpperCase() || 'K.O.'}!`);
    arcadeSfx.fatalitySting(muted);
    playSfx('finisher');
    triggerShake(650);
    window.setTimeout(() => {
      setStatus('done');
      setBanner(`¡K.O.! GANÓ ${p1.name.toUpperCase()}`);
      onMatchFinish('win', Math.max(250, pHpRef.current * 7));
    }, 2600);
  };

  const doAction = useCallback(
    (action: 'punch' | 'kick' | 'fire' | 'special' | 'block' | 'jump' | 'crouch') => {
      if (status !== 'playing') return;

      if (action === 'block') {
        setIsBlocking(true);
        setPAction('block');
        playSfx('block');
        setBanner('¡Defensa activa!');
        window.setTimeout(() => {
          setIsBlocking(false);
          setPAction((cur) => (cur === 'block' ? 'idle' : cur));
        }, 620);
        return;
      }

      if (action === 'jump' || action === 'crouch') {
        setIsDodging(true);
        if (action === 'jump') {
          isAirborneRef.current = true;
          isCrouchingRef.current = false;
          showDust(pPosRef.current);
        } else {
          isCrouchingRef.current = true;
          isAirborneRef.current = false;
        }
        setPAction(action);
        playSfx('jump');
        setBanner(action === 'jump' ? '¡Salto!' : '¡Agachado (Esquiva)!');
        window.setTimeout(() => {
          setIsDodging(false);
          if (action === 'jump') isAirborneRef.current = false;
          if (action === 'crouch') isCrouchingRef.current = false;
          setPAction((cur) => (cur === action ? 'idle' : cur));
        }, 580);
        return;
      }

      setIsBlocking(false);
      setIsDodging(false);
      isCrouchingRef.current = false;
      const returnPos = pPosRef.current;

      if (action === 'punch') {
        const nextHand = lastPunchHandRef.current === 'R' ? 'L' : 'R';
        lastPunchHandRef.current = nextHand;
        setPPunchHand(nextHand);
        const dmg = 5 + Math.floor(Math.random() * 3);
        setPAction('punch');
        playSfx('punch');
        triggerShake(145);
        setPPos(Math.min(cPosRef.current - 11, Math.max(returnPos + 14, 52)));
        setCAction('hit');
        showImpactEffect(Math.min(82, cPosRef.current - 6), `${nextHand === 'L' ? 'IZQ' : 'DER'}! -${dmg}`, '#ffd62e', 'normal', 680);
        setBanner(`¡Puño ${nextHand === 'L' ? 'izquierdo' : 'derecho'}! -${dmg} HP`);
        setSpecialCharge((ch) => Math.min(100, ch + 10));
        setCHp((cur) => {
          const nextC = Math.max(0, cur - dmg);
          checkHpEnd(pHpRef.current, nextC);
          return nextC;
        });
        window.setTimeout(() => {
          setPPos(returnPos);
          setPAction((cur) => (cur === 'punch' ? 'idle' : cur));
          setCAction((cur) => (cur === 'hit' ? 'idle' : cur));
        }, 310);
      } else if (action === 'kick') {
        const isAerial = isAirborneRef.current;
        const nextLeg = lastKickLegRef.current === 'R' ? 'L' : 'R';
        lastKickLegRef.current = nextLeg;
        setPKickLeg(nextLeg);
        setPFlyingKick(isAerial);
        const dmg = isAerial ? 11 + Math.floor(Math.random() * 4) : 6 + Math.floor(Math.random() * 3);
        setPAction(isAerial ? 'powerkick' : 'kick');
        playSfx(isAerial ? 'powerkick' : 'kick');
        triggerShake(isAerial ? 260 : 175);
        setPPos(Math.min(cPosRef.current - 10, Math.max(returnPos + (isAerial ? 22 : 16), 56)));
        setCAction('hit');
        showImpactEffect(
          Math.min(82, cPosRef.current - 5),
          isAerial ? `¡VOLADORA! -${dmg}` : `${nextLeg === 'L' ? 'IZQ' : 'DER'}! -${dmg}`,
          isAerial ? '#fef08a' : '#fb923c',
          isAerial ? 'heavy' : 'normal',
          isAerial ? 820 : 680
        );
        setBanner(isAerial ? `¡Patada voladora aérea! -${dmg} HP` : `¡Patada ${nextLeg === 'L' ? 'izquierda' : 'derecha'}! -${dmg} HP`);
        setSpecialCharge((ch) => Math.min(100, ch + (isAerial ? 16 : 12)));
        setCHp((cur) => {
          const nextC = Math.max(0, cur - dmg);
          checkHpEnd(pHpRef.current, nextC);
          return nextC;
        });
        window.setTimeout(() => {
          setPPos(returnPos);
          setPFlyingKick(false);
          setPAction((cur) => (cur === 'kick' || cur === 'powerkick' ? 'idle' : cur));
          setCAction((cur) => (cur === 'hit' ? 'idle' : cur));
        }, isAerial ? 420 : 330);
      } else if (action === 'fire') {
        if (specialCharge < 25) {
          setBanner('Necesitas 25% de poder');
          return;
        }
        const isArrow = p1.archetype === 'archer';
        const dmg = 8 + Math.floor(Math.random() * 3);
        setPAction('special');
        playSfx(isArrow ? 'arrow' : 'fire');
        setSpecialCharge((ch) => Math.max(0, ch - 25));
        setBanner(isArrow ? `¡FLECHA! -${dmg} HP` : `¡FUEGO! -${dmg} HP`);
        setProjectile({ x: returnPos + 8, kind: isArrow ? 'arrow' : 'fire' });
        window.setTimeout(() => setProjectile({ x: (returnPos + cPosRef.current) / 2, kind: isArrow ? 'arrow' : 'fire' }), 90);
        window.setTimeout(() => {
          setProjectile({ x: cPosRef.current - 4, kind: isArrow ? 'arrow' : 'fire' });
          setCAction('hit');
          triggerShake(220);
          showImpactEffect(cPosRef.current - 4, isArrow ? `🏹 -${dmg}` : `🔥 -${dmg}`, '#f97316', 'heavy', 760);
          setCHp((cur) => {
            const nextC = Math.max(0, cur - dmg);
            checkHpEnd(pHpRef.current, nextC);
            return nextC;
          });
        }, 190);
        window.setTimeout(() => {
          setProjectile(null);
          setPAction((cur) => (cur === 'special' ? 'idle' : cur));
          setCAction((cur) => (cur === 'hit' ? 'idle' : cur));
        }, 540);
      } else if (action === 'special') {
        if (specialCharge < 50) {
          setBanner('Necesitas 50% de poder');
          return;
        }
        const dmg = 14 + Math.floor(Math.random() * 4);
        setPAction('special');
        playSfx('special');
        triggerShake(440);
        setSpecialCharge((ch) => Math.max(0, ch - 50));
        setBanner(`¡ESPECIAL ${p1.name.toUpperCase()}! -${dmg} HP`);
        setSpecialBeam(true);
        setCAction('hit');
        showImpactEffect(cPosRef.current - 3, `⚡ CRÍTICO -${dmg}`, '#ffd62e', 'special', 980);
        setCHp((cur) => {
          const nextC = Math.max(0, cur - dmg);
          checkHpEnd(pHpRef.current, nextC);
          return nextC;
        });
        window.setTimeout(() => {
          setSpecialBeam(false);
          setPAction((cur) => (cur === 'special' ? 'idle' : cur));
          setCAction((cur) => (cur === 'hit' ? 'idle' : cur));
        }, 880);
      }
    },
    [status, specialCharge, p1, playSfx, triggerShake, checkHpEnd, showDust, showImpactEffect]
  );

  // Keyboard support for desktop players
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (status !== 'playing') return;
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') {
        moveHoldRef.current = 'left';
      } else if (k === 'arrowright' || k === 'd') {
        moveHoldRef.current = 'right';
      } else if (k === 'arrowup' || k === 'w') {
        e.preventDefault();
        doAction('jump');
      } else if (k === 'arrowdown' || k === 's') {
        e.preventDefault();
        doAction('crouch');
      } else if (k === 'z') {
        doAction('block');
      } else if (k === 'x' || k === 'j') {
        doAction('punch');
      } else if (k === 'c' || k === 'k') {
        doAction('kick');
      } else if (k === 'f' || k === 'l') {
        doAction('fire');
      } else if (k === ' ') {
        e.preventDefault();
        doAction('special');
      } else if (k === 'p') {
        setIsPaused((v) => !v);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((k === 'arrowleft' || k === 'a') && moveHoldRef.current === 'left') {
        moveHoldRef.current = null;
        setPAction((cur) => (cur === 'walk' ? 'idle' : cur));
      } else if ((k === 'arrowright' || k === 'd') && moveHoldRef.current === 'right') {
        moveHoldRef.current = null;
        setPAction((cur) => (cur === 'walk' ? 'idle' : cur));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [status, doAction]);

  const handleDpadStart = (dir: DpadDirection) => {
    if (status !== 'playing') return;
    if (dir === 'left' || dir === 'right') {
      moveHoldRef.current = dir;
      playSfx('step');
      showDust(pPosRef.current);
      setPAction('walk');
    } else if (dir === 'up') {
      doAction('jump');
    } else if (dir === 'down') {
      doAction('crouch');
    }
  };

  const handleDpadEnd = (dir: DpadDirection) => {
    if (dir === 'left' || dir === 'right') {
      if (moveHoldRef.current === dir) moveHoldRef.current = null;
      setPAction((cur) => (cur === 'walk' ? 'idle' : cur));
    }
  };

  const gamepadActions: GamepadActionButton[] = useMemo(
    () => [
      {
        id: 'block',
        label: 'Defensa',
        icon: <Shield className="w-4 h-4" />,
        colorClass: fullscreen
          ? 'bg-sky-600/50 hover:bg-sky-500/80 border-sky-200/80 text-white'
          : 'bg-sky-700 hover:bg-sky-600 border-sky-300 text-white',
        disabled: status !== 'playing',
        active: isBlocking,
        onPress: () => doAction('block'),
      },
      {
        id: 'fire',
        label: p1.archetype === 'archer' ? 'Flecha' : 'Fuego',
        sublabel: '25%',
        icon: <Flame className="w-4 h-4" />,
        colorClass: fullscreen
          ? 'bg-orange-600/55 hover:bg-orange-500/85 border-orange-200/80 text-white'
          : 'bg-gradient-to-b from-orange-500 to-amber-700 hover:from-orange-400 border-orange-200 text-white',
        disabled: status !== 'playing' || specialCharge < 25,
        onPress: () => doAction('fire'),
      },
      {
        id: 'punch',
        label: 'Puño',
        icon: <Swords className="w-4 h-4" />,
        colorClass: fullscreen
          ? 'bg-[#16b84e]/55 hover:bg-[#16b84e]/85 border-emerald-200/80 text-white'
          : 'bg-[#16b84e] hover:bg-[#1ed45b] border-emerald-200 text-white',
        disabled: status !== 'playing',
        onPress: () => doAction('punch'),
      },
      {
        id: 'kick',
        label: 'Patada',
        icon: <Zap className="w-4 h-4" />,
        colorClass: fullscreen
          ? 'bg-amber-500/55 hover:bg-amber-400/85 border-amber-100/85 text-slate-950'
          : 'bg-amber-500 hover:bg-amber-400 border-amber-100 text-slate-950',
        disabled: status !== 'playing',
        onPress: () => doAction('kick'),
      },
      {
        id: 'special',
        label: 'Especial',
        sublabel: '50%',
        icon: <Sparkles className="w-4 h-4" />,
        colorClass: fullscreen
          ? 'bg-[#ffd62e]/60 hover:bg-[#ffd62e]/90 border-white text-slate-950'
          : 'bg-gradient-to-b from-[#ffd62e] to-amber-400 hover:brightness-110 border-white text-slate-950',
        disabled: status !== 'playing' || specialCharge < 50,
        onPress: () => doAction('special'),
      },
    ],
    [fullscreen, status, isBlocking, p1.archetype, specialCharge, doAction]
  );

  const activeFinisherInfo = FINISHERS.find((f) => f.id === activeFinisher);

  return (
    <div
      className={
        fullscreen
          ? 'w-full h-full flex flex-col bg-gradient-to-b from-[#170c24] via-[#0e0916] to-[#06040a] px-1 pt-1 pb-0 text-white gap-1 overflow-hidden'
          : 'rounded-2xl bg-gradient-to-b from-[#170c24] via-[#0e0916] to-[#06040a] border border-[#ffd62e]/30 p-2 sm:p-3 text-white space-y-1.5 shadow-xl'
      }
    >
      {/* Fighter & Stage Selector */}
      {(status === 'ready' || status === 'done') && (
        <div className={fullscreen ? 'shrink-0 space-y-1 max-h-24 sm:max-h-28 overflow-y-auto pr-1' : 'space-y-1.5'}>
          <div className="space-y-1">
            <p className="text-[10px] font-black uppercase tracking-wider text-[#ffd62e]">
              Elige tu luchador ({ROSTER.length} personajes · Estilo 16-Bit SNES)
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1 max-h-24 sm:max-h-28 overflow-y-auto pr-1">
              {ROSTER.map((f) => {
                const selected = f.id === p1Id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setP1Id(f.id);
                      if (f.id === cpuId) {
                        setCpuId(ROSTER.find((o) => o.id !== f.id)?.id || ROSTER[0].id);
                      }
                    }}
                    className={`p-1.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                      selected
                        ? 'bg-white/20 border-[#ffd62e] ring-2 ring-[#ffd62e]/60 scale-[1.02]'
                        : 'bg-black/45 border-white/15 hover:border-white/45'
                    }`}
                  >
                    <img
                      src={f.portrait}
                      alt={f.name}
                      className="w-8 h-8 rounded-lg object-cover object-top border border-white/70 shrink-0 bg-slate-900"
                    />
                    <div className="min-w-0">
                      <p className="text-[10px] font-black truncate">{f.name}</p>
                      <p className="text-[9px] text-slate-300">{f.tag}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
              <Map className="w-3.5 h-3.5" />
              <span>Escenario ({ARENAS.length} arenas 16-bit)</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ARENAS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setArenaId(a.id)}
                  className={`min-h-[28px] px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer flex items-center gap-1.5 ${
                    a.id === arenaId
                      ? 'bg-white/20 border-[#ffd62e] text-white'
                      : 'bg-black/35 border-white/15 text-slate-300 hover:border-white/40'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: a.accent }} />
                  <span>{a.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Classic Arcade Health Bars HUD with Portraits */}
      <div className="shrink-0 grid grid-cols-[auto_1fr_auto_1fr_auto] items-center gap-1.5 sm:gap-2.5 px-0.5">
        <img src={p1.portrait} alt={p1.name} className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg object-cover object-top border-2 border-[#ffd62e] shadow-md shrink-0 bg-slate-900" />
        <div className="space-y-0.5 min-w-0">
          <div className="flex justify-between text-[10px] font-black uppercase text-[#ffd62e] leading-none">
            <span className="truncate">{p1.name}</span>
            <span className="tabular-nums">{Math.round((pHp / MAX_HP) * 100)}%</span>
          </div>
          <div className="h-3 rounded-sm bg-slate-950 border border-[#ffd62e]/80 overflow-hidden shadow-inner">
            <div
              className="h-full bg-gradient-to-b from-[#4ade80] via-[#16b84e] to-[#0f6b2f] transition-all duration-150"
              style={{ width: `${Math.max(0, Math.min(100, (pHp / MAX_HP) * 100))}%` }}
            />
          </div>
        </div>

        <div className="w-14 h-10 sm:w-16 sm:h-11 rounded-lg bg-slate-950 border-2 border-[#ffd62e] flex flex-col items-center justify-center font-display font-black leading-none text-[#ffd62e] tabular-nums shadow-md">
          <span className="text-[7px] text-amber-200 tracking-wider">R{round}/2</span>
          <span className="text-sm sm:text-base">{timer}</span>
          <span className="text-[8px] font-black text-emerald-300">
            {pRoundsWon} - {cRoundsWon}
          </span>
        </div>

        <div className="space-y-0.5 min-w-0">
          <div className="flex justify-between text-[10px] font-black uppercase text-amber-300 leading-none">
            <span className="tabular-nums">{Math.round((cHp / MAX_HP) * 100)}%</span>
            <span className="truncate">{cpu.name}</span>
          </div>
          <div className="h-3 rounded-sm bg-slate-950 border border-amber-400/80 overflow-hidden flex justify-end shadow-inner">
            <div
              className="h-full bg-gradient-to-b from-[#fef08a] via-[#f59e0b] to-[#b45309] transition-all duration-150"
              style={{ width: `${Math.max(0, Math.min(100, (cHp / MAX_HP) * 100))}%` }}
            />
          </div>
        </div>
        <img src={cpu.portrait} alt={cpu.name} className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg object-cover object-top border-2 border-amber-400 shadow-md shrink-0 bg-slate-900" />
      </div>

      {/* 16-Bit SNES Fighting Arena */}
      <div
        className={`relative rounded-xl overflow-hidden border-2 transition-transform duration-75 ${
          fullscreen ? 'flex-1 w-full min-h-0' : 'h-[46vh] min-h-[260px] max-h-[360px]'
        } ${arenaShake ? 'translate-x-1 -translate-y-0.5 scale-[1.01]' : ''} ${
          status === 'finisher' ? 'ring-4 ring-[#ffd62e]' : ''
        }`}
        style={{
          borderColor: `${arena.accent}aa`,
          background: `linear-gradient(180deg, ${arena.skyTop} 0%, ${arena.skyMid} 54%, ${arena.skyBot} 100%)`,
        }}
      >
        {arena.bgImage ? (
          <>
            <img
              src={arena.bgImage}
              alt={arena.name}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-black/35 pointer-events-none" />
          </>
        ) : (
          <ArenaLandmark arena={arena} frame={frame} />
        )}

        {/* Subtle CRT scanline sheen for authentic SNES vibe */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none opacity-[0.07] z-20"
          style={{
            backgroundImage: 'repeating-linear-gradient(0deg, #000 0px, #000 1px, transparent 1px, transparent 3px)',
          }}
        />

        {/* Grand Full-Width Combat Ring (Cuadrilátero) */}
        <div
          aria-hidden="true"
          className="absolute inset-x-[1.5%] bottom-0 h-[138px] sm:h-[168px] pointer-events-none z-[5]"
        >
          {/* Left & Right steel corner posts with golden finials */}
          <div className="absolute left-0 top-0 bottom-5 w-3 sm:w-3.5 rounded-t-sm bg-gradient-to-r from-slate-700 via-slate-100 to-slate-700 border border-slate-900 shadow-lg">
            <span className="absolute -top-1.5 -left-0.5 right-0 mx-auto w-4 h-2.5 rounded-t-md bg-gradient-to-b from-amber-200 to-amber-500 border border-slate-900" />
          </div>
          <div className="absolute right-0 top-0 bottom-5 w-3 sm:w-3.5 rounded-t-sm bg-gradient-to-r from-slate-700 via-slate-100 to-slate-700 border border-slate-900 shadow-lg">
            <span className="absolute -top-1.5 -left-0.5 right-0 mx-auto w-4 h-2.5 rounded-t-md bg-gradient-to-b from-amber-200 to-amber-500 border border-slate-900" />
          </div>

          {/* Corner turnbuckle pads (red left, blue right) — anchored above mat */}
          {['bottom-[76px] sm:bottom-[90px]', 'bottom-[100px] sm:bottom-[120px]', 'bottom-[124px] sm:bottom-[150px]'].map((posCls) => (
            <React.Fragment key={posCls}>
              <span
                className={`absolute left-2.5 sm:left-3 ${posCls} w-4 h-3 rounded-sm bg-gradient-to-b from-rose-400 to-red-700 border border-white/70 shadow`}
              />
              <span
                className={`absolute right-2.5 sm:right-3 ${posCls} w-4 h-3 rounded-sm bg-gradient-to-b from-sky-300 to-blue-700 border border-white/70 shadow`}
              />
            </React.Fragment>
          ))}

          {/* Three taut horizontal ring ropes spanning cleanly ABOVE the canvas mat */}
          <div
            className="absolute inset-x-3 sm:inset-x-3.5 bottom-[128px] sm:bottom-[154px] h-[4.5px] rounded-full shadow-[0_3px_5px_rgba(0,0,0,0.65)]"
            style={{ background: 'linear-gradient(180deg, #fecaca 0%, #dc2626 55%, #7f1d1d 100%)' }}
          />
          <div
            className="absolute inset-x-3 sm:inset-x-3.5 bottom-[104px] sm:bottom-[124px] h-[4.5px] rounded-full shadow-[0_3px_5px_rgba(0,0,0,0.65)]"
            style={{ background: 'linear-gradient(180deg, #ffffff 0%, #cbd5e1 55%, #475569 100%)' }}
          />
          <div
            className="absolute inset-x-3 sm:inset-x-3.5 bottom-[80px] sm:bottom-[94px] h-[4.5px] rounded-full shadow-[0_3px_5px_rgba(0,0,0,0.65)]"
            style={{ background: 'linear-gradient(180deg, #bae6fd 0%, #2563eb 55%, #1e3a8a 100%)' }}
          />

          {/* Wide Canvas Mat Surface */}
          <div
            className="absolute inset-x-0 bottom-5 h-11 sm:h-14 border-t-2 border-x-2"
            style={{
              borderColor: `${arena.accent}ee`,
              background:
                'linear-gradient(180deg, #f1f5f9 0%, #cbd5e1 54%, #94a3b8 100%)',
              boxShadow: 'inset 0 4px 14px rgba(15,23,42,0.38)',
            }}
          >
            {/* Outer mat perimeter accent line */}
            <div
              className="absolute inset-x-[4%] top-1.5 bottom-1.5 border rounded-sm opacity-35"
              style={{ borderColor: arena.accent }}
            />
            {/* Center ring emblem */}
            <div
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-6 rounded-full border-2 opacity-30"
              style={{ borderColor: '#0f172a', backgroundColor: `${arena.accent}55` }}
            />
          </div>

          {/* Ring Apron Skirt */}
          <div
            className="absolute inset-x-0 bottom-0 h-5 border-t border-white/25 flex items-center justify-center overflow-hidden"
            style={{
              backgroundImage: `linear-gradient(180deg, ${arena.floorTop} 0%, ${arena.floorBot} 100%)`,
            }}
          >
            <span className="text-[8px] font-black uppercase tracking-[0.28em] text-[#ffd62e]/85">
              VÉRTICE VIVO · ARENA MORTAL
            </span>
          </div>
        </div>

        {/* Outer floor foundation */}
        <div
          className="absolute inset-x-0 bottom-0 h-5"
          style={{
            background: arena.floorBot,
          }}
        />

        {/* HUD Pills */}
        <div className="absolute top-2.5 inset-x-2 flex items-center justify-between gap-2 z-30 pointer-events-none">
          <span className="px-2 py-0.5 rounded-full bg-black/65 text-[10px] font-bold text-slate-100 border border-white/20">
            {arena.name}
          </span>
          <span className="inline-block px-3 py-1 rounded-full bg-black/75 border border-[#ffd62e]/70 text-[#ffd62e] font-display font-black text-xs uppercase">
            {banner}
          </span>
          <button
            type="button"
            onClick={() => {
              const curIdx = ARENAS.findIndex((a) => a.id === arenaId);
              setArenaId(ARENAS[(curIdx + 1) % ARENAS.length].id);
            }}
            className="pointer-events-auto px-2 py-0.5 rounded-full bg-black/70 hover:bg-black/90 text-[10px] font-bold text-sky-300 border border-sky-400/50 cursor-pointer"
          >
            Cambiar
          </button>
        </div>

        {/* Ground Dust Puff */}
        {dustPuff !== null && (
          <div
            className="absolute bottom-7 -translate-x-1/2 z-10 pointer-events-none flex gap-1"
            style={{ left: `${dustPuff}%` }}
          >
            <span className="w-5 h-3 rounded-full bg-amber-100/60 blur-[1px] animate-ping" />
            <span className="w-4 h-2.5 rounded-full bg-white/45 blur-[1px] animate-pulse" />
          </div>
        )}

        {/* Original Procedural 2D Fatality Sequence (crimson bursts, skull/bone flash, beast morph) */}
        {status === 'finisher' && activeFinisherInfo && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center pointer-events-none overflow-hidden bg-gradient-to-b from-red-950/85 via-black/80 to-red-950/90">
            {/* Radial crimson & fighter-color shockwave rings */}
            <div
              aria-hidden="true"
              className="absolute w-72 h-72 rounded-full border-4 animate-ping opacity-60"
              style={{ borderColor: p1.accent }}
            />
            {Array.from({ length: 28 }).map((_, idx) => (
              <span
                key={idx}
                className="absolute rounded-full animate-ping"
                style={{
                  width: `${6 + (idx % 5) * 6}px`,
                  height: `${6 + (idx % 5) * 6}px`,
                  left: `${4 + ((idx * 13) % 92)}%`,
                  top: `${8 + ((idx * 19) % 82)}%`,
                  backgroundColor: idx % 3 === 0 ? '#dc2626' : idx % 3 === 1 ? '#f97316' : '#fef08a',
                  animationDuration: `${0.38 + (idx % 4) * 0.16}s`,
                }}
              />
            ))}
            <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-orange-600/85 via-red-600/45 to-transparent animate-pulse pointer-events-none" />

            {/* Procedural SVG skull/bones or beast silhouette morph */}
            {activeFinisher === 'tigre' || activeFinisher === 'tornado' ? (
              <svg viewBox="0 0 120 90" className="w-28 h-20 drop-shadow-[0_0_28px_rgba(249,115,22,0.95)] animate-bounce">
                <path
                  d="M15 65 Q30 22 60 22 Q90 22 105 65 L92 58 L84 74 L60 62 L36 74 L28 58 Z"
                  fill={p1.gi}
                  stroke="#fef08a"
                  strokeWidth="3"
                />
                <polygon points="34,26 42,8 52,22" fill={p1.giLight} stroke="#09090b" strokeWidth="2" />
                <polygon points="68,22 78,8 86,26" fill={p1.giLight} stroke="#09090b" strokeWidth="2" />
                <polygon points="44,44 54,48 44,52" fill="#fef08a" />
                <polygon points="76,44 66,48 76,52" fill="#fef08a" />
                <path d="M46 62 L52 70 L60 62 L68 70 L74 62" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 100 100" className="w-24 h-24 drop-shadow-[0_0_30px_rgba(220,38,38,0.95)] animate-pulse">
                <path
                  d="M24 44 C24 22 76 22 76 44 C76 58 68 64 66 76 L34 76 C32 64 24 58 24 44 Z"
                  fill="#f8fafc"
                  stroke="#dc2626"
                  strokeWidth="3.5"
                />
                <ellipse cx="38" cy="46" rx="8" ry="10" fill="#0f172a" />
                <ellipse cx="62" cy="46" rx="8" ry="10" fill="#0f172a" />
                <circle cx="38" cy="46" r="3" fill={activeFinisherInfo.color} />
                <circle cx="62" cy="46" r="3" fill={activeFinisherInfo.color} />
                <polygon points="50,56 45,65 55,65" fill="#0f172a" />
                <line x1="40" y1="68" x2="40" y2="76" stroke="#0f172a" strokeWidth="2.5" />
                <line x1="50" y1="68" x2="50" y2="76" stroke="#0f172a" strokeWidth="2.5" />
                <line x1="60" y1="68" x2="60" y2="76" stroke="#0f172a" strokeWidth="2.5" />
              </svg>
            )}

            <p
              className="font-display font-black text-3xl sm:text-5xl tracking-widest uppercase drop-shadow-[0_4px_18px_#000000]"
              style={{ color: activeFinisherInfo.color }}
            >
              FATALITY · K.O.!
            </p>
            <p className="text-sm font-black text-white uppercase tracking-wider mt-1 px-3 py-1 rounded-full bg-black/75 border border-red-400/70">
              {activeFinisherInfo.label} · {activeFinisherInfo.desc}
            </p>
          </div>
        )}

        {/* Fighter Color-Matched Special Energy Beam VFX */}
        {specialBeam && (
          <>
            <div
              className="absolute inset-0 z-20 pointer-events-none animate-pulse opacity-35"
              style={{
                background: `linear-gradient(90deg, ${p1.gi}88 0%, ${p1.accent}aa 50%, #ffffffcc 100%)`,
              }}
            />
            <div
              className="absolute bottom-[40%] h-14 rounded-full z-20 animate-pulse"
              style={{
                left: `${pPos + 6}%`,
                right: `${100 - cPos + 4}%`,
                background: `linear-gradient(90deg, ${p1.gi} 0%, ${p1.accent} 55%, #ffffff 100%)`,
                boxShadow: `0 0 42px ${p1.accent}, 0 0 80px ${p1.giLight}`,
              }}
            />
            <div
              className="absolute bottom-[44%] h-4 rounded-full bg-white z-30"
              style={{
                left: `${pPos + 6}%`,
                right: `${100 - cPos + 4}%`,
                boxShadow: `0 0 26px #ffffff, 0 0 40px ${p1.accent}`,
              }}
            />
          </>
        )}

        {/* Fighter Color-Matched Energy Projectile / Arrow */}
        {projectile && (
          <div
            className="absolute bottom-[42%] -translate-x-1/2 z-30 transition-all duration-100 pointer-events-none"
            style={{ left: `${projectile.x}%` }}
          >
            {projectile.kind === 'arrow' ? (
              <div className="flex items-center">
                <span
                  className="w-16 h-2.5 rounded-full"
                  style={{
                    background: `linear-gradient(90deg, ${p1.gi}, ${p1.accent})`,
                    boxShadow: `0 0 18px ${p1.accent}`,
                  }}
                />
                <span
                  className="w-0 h-0 border-y-[9px] border-y-transparent border-l-[16px]"
                  style={{ borderLeftColor: '#ffffff' }}
                />
              </div>
            ) : (
              <div
                className="w-16 h-11 rounded-full flex items-center justify-end pr-1.5 border border-white/80"
                style={{
                  background: `linear-gradient(90deg, ${p1.gi} 0%, ${p1.accent} 65%, #ffffff 100%)`,
                  boxShadow: `0 0 32px ${p1.accent}, 0 0 48px ${p1.giLight}`,
                }}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-[0_0_12px_#fff]" />
              </div>
            )}
          </div>
        )}

        {/* Lingering Blood / Crimson Impact Splatter VFX (absorbs slightly slower on normal hits & special beam) */}
        {bloodBurst && (
          <div
            key={bloodBurst.id}
            className="absolute bottom-[18%] -translate-x-1/2 z-25 pointer-events-none"
            style={{ left: `${bloodBurst.x}%` }}
          >
            <div
              className="rounded-full blur-md animate-pulse"
              style={{
                width: bloodBurst.intensity === 'special' ? '130px' : bloodBurst.intensity === 'heavy' ? '92px' : '64px',
                height: bloodBurst.intensity === 'special' ? '130px' : bloodBurst.intensity === 'heavy' ? '92px' : '64px',
                background:
                  bloodBurst.intensity === 'special'
                    ? 'radial-gradient(circle, rgba(254,202,202,0.85) 0%, rgba(220,38,38,0.82) 38%, rgba(127,29,29,0.0) 76%)'
                    : 'radial-gradient(circle, rgba(239,68,68,0.82) 0%, rgba(185,28,28,0.68) 46%, rgba(127,29,29,0.0) 78%)',
              }}
            />
            {Array.from({ length: bloodBurst.intensity === 'special' ? 14 : bloodBurst.intensity === 'heavy' ? 9 : 6 }).map((_, i) => {
              const angle = (i / (bloodBurst.intensity === 'special' ? 14 : bloodBurst.intensity === 'heavy' ? 9 : 6)) * Math.PI * 2;
              const dist = bloodBurst.intensity === 'special' ? 46 + (i % 3) * 14 : bloodBurst.intensity === 'heavy' ? 32 + (i % 2) * 12 : 22 + (i % 2) * 10;
              return (
                <span
                  key={i}
                  className="absolute rounded-full bg-red-600 shadow-[0_0_8px_rgba(220,38,38,0.9)] animate-ping"
                  style={{
                    width: `${bloodBurst.intensity === 'special' ? 9 : 6}px`,
                    height: `${bloodBurst.intensity === 'special' ? 9 : 6}px`,
                    left: `calc(50% + ${Math.round(Math.cos(angle) * dist)}px)`,
                    top: `calc(50% + ${Math.round(Math.sin(angle) * dist)}px)`,
                    animationDuration: bloodBurst.intensity === 'special' ? '0.95s' : '0.68s',
                  }}
                />
              );
            })}
          </div>
        )}

        {/* Hit Spark Callout */}
        {impactSpark && (
          <div
            className="absolute bottom-[50%] -translate-x-1/2 z-30 pointer-events-none"
            style={{ left: `${impactSpark.x}%` }}
          >
            <div
              className="px-2.5 py-1 rounded-xl text-slate-950 font-black text-xs sm:text-sm -rotate-6 border-2 border-white shadow-[0_0_22px_#ffd62e] animate-bounce"
              style={{ backgroundColor: impactSpark.color }}
            >
              ★ {impactSpark.text}
            </div>
          </div>
        )}

        {/* Player Fighter */}
        <div
          className="absolute bottom-7 sm:bottom-8 -translate-x-1/2 z-10 will-change-transform"
          style={{ left: `${pPos}%`, transition: 'left 40ms linear' }}
        >
          <SnesFighterSprite
            fighter={p1}
            action={pAction}
            facing="right"
            frame={frame}
            uid={`p1-${p1.id}`}
            punchHand={pPunchHand}
            kickLeg={pKickLeg}
            flyingKick={pFlyingKick}
          />
        </div>

        {/* CPU Fighter */}
        <div
          className="absolute bottom-7 sm:bottom-8 -translate-x-1/2 z-10 will-change-transform"
          style={{ left: `${cPos}%`, transition: 'left 90ms ease-out' }}
        >
          <SnesFighterSprite
            fighter={cpu}
            action={cAction}
            facing="left"
            frame={frame + 1}
            ko={status === 'finish_ko' || status === 'finisher'}
            uid={`cpu-${cpu.id}`}
          />
        </div>

        {/* KO Finisher Selector */}
        {status === 'finish_ko' && (
          <div className="absolute inset-0 bg-black/78 backdrop-blur-xs flex flex-col items-center justify-center gap-2.5 p-3 text-center z-40">
            <h3 className="font-display text-2xl font-black text-[#ffd62e] animate-pulse tracking-wider">
              ¡FINISH! ELIGE TU K.O.
            </h3>
            <p className="text-[11px] text-slate-200 font-bold">Efecto final estilo arcade 16-bit:</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-w-lg w-full">
              {FINISHERS.map((fin) => (
                <button
                  key={fin.id}
                  type="button"
                  onClick={() => triggerFinisher(fin.id)}
                  className="min-h-[40px] px-2 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-[#ffd62e]/70 text-white text-[10px] font-black cursor-pointer flex items-center justify-center gap-1"
                >
                  <span>{fin.emoji}</span>
                  <span className="truncate">{fin.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Round Transition Banner */}
        {status === 'round_break' && (
          <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 p-4 text-center z-40 pointer-events-none">
            <p className="font-display text-2xl sm:text-4xl font-black text-[#ffd62e] drop-shadow animate-pulse">
              {banner}
            </p>
            <p className="text-sm font-black text-white tracking-widest">
              MARCADOR: {pRoundsWon} - {cRoundsWon} · PREPARANDO RONDA 2
            </p>
          </div>
        )}

        {/* Start / End Overlay */}
        {(status === 'ready' || status === 'done') && (
          <div className="absolute inset-0 bg-black/62 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-4 text-center z-40">
            {status === 'done' && <Trophy className="w-10 h-10 text-[#ffd62e]" />}
            <h3 className="font-display text-xl sm:text-2xl font-extrabold">{banner}</h3>
            <p className="text-xs text-slate-200">
              {p1.name} vs {cpu.name} · 2 rondas (Fatality solo ganando 2-0) · Arena: {arena.name}
            </p>
            <button
              type="button"
              onClick={startFight}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#ffd62e] hover:bg-amber-400 text-slate-950 font-black text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{status === 'done' ? 'Revancha' : '¡Comenzar pelea!'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Power Gauge */}
      <div className={`shrink-0 flex items-center gap-2 px-1 ${fullscreen ? 'mb-24 sm:mb-28' : ''}`}>
        <span className="text-[9px] font-black text-[#ffd62e] whitespace-nowrap">
          PODER
        </span>
        <div className="relative flex-1 h-2 rounded-full bg-slate-800 overflow-hidden border border-white/10">
          <div
            className="h-full bg-gradient-to-r from-orange-500 via-[#ffd62e] to-white transition-all duration-150"
            style={{ width: `${specialCharge}%` }}
          />
          <span aria-hidden="true" className="absolute top-0 bottom-0 left-1/4 w-px bg-white/60" />
          <span aria-hidden="true" className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-white/90" />
        </div>
        <span className="text-[9px] font-black text-[#ffd62e] tabular-nums w-8 text-right">{specialCharge}%</span>
      </div>

      {/* Unified SNES Gamepad Controller */}
      <RetroGamepad
        fullscreen={fullscreen}
        compact
        paused={isPaused}
        centerLabel={isPaused ? 'EN PAUSA' : `PODER ${specialCharge}%`}
        onStart={() => {
          if (status === 'playing' && isPaused) {
            setIsPaused(false);
          } else if (status === 'ready' || status === 'done') {
            startFight();
          } else {
            setIsPaused(false);
          }
        }}
        onPause={() => {
          if (status === 'playing') {
            setIsPaused((v) => !v);
          }
        }}
        dpadLabels={{
          up: 'Saltar',
          down: 'Agachar',
          left: 'Retroceder',
          right: 'Avanzar',
        }}
        onDirectionHoldStart={handleDpadStart}
        onDirectionHoldEnd={handleDpadEnd}
        actions={gamepadActions}
      />
    </div>
  );
};
