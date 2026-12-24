import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Flame, Map, RotateCcw, Shield, Sparkles, Swords, Trophy, Zap } from 'lucide-react';

interface FighterMk3CanvasProps {
  onMatchFinish: (result: 'win' | 'loss' | 'draw', score: number) => void;
  fullscreen?: boolean;
  muted?: boolean;
}

type PoseAction =
  | 'idle'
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

// Stylized 16-bit retro comic/arcade KO finishers (no realistic gore/blood/dismemberment)
const FINISHERS: Array<{ id: FinisherId; label: string; desc: string; color: string; emoji: string }> = [
  { id: 'bota', label: 'Bota gigante', desc: 'Aplastón cómico 16-bit', color: '#ef3340', emoji: '👢' },
  { id: 'uppercut', label: 'Uppercut lunar', desc: '¡Al espacio con estrellas!', color: '#38bdf8', emoji: '🚀' },
  { id: 'rayos', label: 'Lluvia de rayos', desc: 'Estallido de energía neón', color: '#a855f7', emoji: '⚡' },
  { id: 'tigre', label: 'Tigre feroz', desc: 'Salto dorado de campeonato', color: '#f97316', emoji: '🐯' },
  { id: 'tornado', label: 'Tornado ninja', desc: 'Remolino supersónico KO', color: '#14b8a6', emoji: '🌪️' },
  { id: 'sello', label: 'Sello cósmico', desc: 'Destello estelar retro', color: '#ec4899', emoji: '✨' },
  { id: 'sonica', label: 'Onda sónica', desc: 'Empuje arcade de choque', color: '#22c55e', emoji: '💥' },
  { id: 'relampago', label: 'Relámpago KO', desc: 'Impacto eléctrico final', color: '#dc2626', emoji: '🌟' },
];

interface ArenaStage {
  id: string;
  name: string;
  skyTop: string;
  skyMid: string;
  skyBot: string;
  floorTop: string;
  floorBot: string;
  accent: string;
  landmark: 'moon' | 'temple' | 'volcano' | 'city' | 'forest' | 'desert' | 'ice' | 'bridge' | 'dojo' | 'cosmos';
}

const ARENAS: ArenaStage[] = [
  { id: 'templo_luna', name: 'Templo Lunar', skyTop: '#1e1b4b', skyMid: '#3b1249', skyBot: '#1c0f26', floorTop: '#2d2240', floorBot: '#0f0c18', accent: '#c084fc', landmark: 'moon' },
  { id: 'pagoda_oro', name: 'Pagoda Dorada', skyTop: '#451a03', skyMid: '#9a3412', skyBot: '#ea580c', floorTop: '#3b2416', floorBot: '#1c120c', accent: '#ef3340', landmark: 'temple' },
  { id: 'volcan_galeras', name: 'Volcán Galeras', skyTop: '#1f0808', skyMid: '#7f1d1d', skyBot: '#dc2626', floorTop: '#2b1a18', floorBot: '#0e0706', accent: '#fb923c', landmark: 'volcano' },
  { id: 'azotea_neon', name: 'Azotea Neón', skyTop: '#020617', skyMid: '#0f172a', skyBot: '#1e3a8a', floorTop: '#1e293b', floorBot: '#090d16', accent: '#38bdf8', landmark: 'city' },
  { id: 'bosque_esmeralda', name: 'Bosque Nariño', skyTop: '#022c22', skyMid: '#065f46', skyBot: '#10b981', floorTop: '#1f3b26', floorBot: '#0a1f10', accent: '#4ade80', landmark: 'forest' },
  { id: 'dunas_sol', name: 'Dunas del Sol', skyTop: '#78350f', skyMid: '#dc2626', skyBot: '#fecaca', floorTop: '#92400e', floorBot: '#451a03', accent: '#fef08a', landmark: 'desert' },
  { id: 'cumbre_hielo', name: 'Cumbre de Hielo', skyTop: '#082f49', skyMid: '#0284c7', skyBot: '#bae6fd', floorTop: '#334155', floorBot: '#0f172a', accent: '#67e8f9', landmark: 'ice' },
  { id: 'puente_noche', name: 'Puente Nocturno', skyTop: '#09090b', skyMid: '#27272a', skyBot: '#52525b', floorTop: '#27272a', floorBot: '#09090b', accent: '#f43f5e', landmark: 'bridge' },
  { id: 'dojo_carmesi', name: 'Dojo Carmesí', skyTop: '#4c0519', skyMid: '#881337', skyBot: '#be123c', floorTop: '#3f2214', floorBot: '#1a0d07', accent: '#fda4af', landmark: 'dojo' },
  { id: 'arena_cosmica', name: 'Arena Cósmica', skyTop: '#030014', skyMid: '#312e81', skyBot: '#6d28d9', floorTop: '#1e1b4b', floorBot: '#090521', accent: '#e879f9', landmark: 'cosmos' },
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
  gi: string;
  accent: string;
  skin: string;
  archetype: VisualArchetype;
  gender: 'H' | 'M';
  ears?: 'cat' | 'wolf' | 'bear' | 'horn';
}

const ROSTER: FighterProfile[] = [
  { id: 'escorpion', name: 'Escorpión Dorado', tag: 'Ninja', gi: '#dc2626', accent: '#111827', skin: '#f1c27d', archetype: 'ninja', gender: 'H' },
  { id: 'gelido', name: 'Gélido Azul', tag: 'Ninja', gi: '#0284c7', accent: '#e0f2fe', skin: '#f5d0a9', archetype: 'ninja', gender: 'H' },
  { id: 'halcon', name: 'Halcón Esmeralda', tag: 'Ninja', gi: '#16b84e', accent: '#ef3340', skin: '#d4a373', archetype: 'ninja', gender: 'H' },
  { id: 'tigre', name: 'Tigre Carmesí', tag: 'Animal', gi: '#dc2626', accent: '#f87171', skin: '#c68642', archetype: 'animal', gender: 'H', ears: 'cat' },
  { id: 'pantera', name: 'Pantera Violeta', tag: 'Guerrera', gi: '#7e22ce', accent: '#f472b6', skin: '#b57b52', archetype: 'animal', gender: 'M', ears: 'cat' },
  { id: 'valkiria', name: 'Valkiria Plata', tag: 'Guerrera', gi: '#64748b', accent: '#38bdf8', skin: '#f3cfb3', archetype: 'hero', gender: 'M' },
  { id: 'loba', name: 'Loba Ámbar', tag: 'Animal', gi: '#ea580c', accent: '#fef08a', skin: '#e8beac', archetype: 'animal', gender: 'M', ears: 'wolf' },
  { id: 'dragon', name: 'Dragón Obsidiana', tag: 'Bestia', gi: '#18181b', accent: '#06b6d4', skin: '#64748b', archetype: 'animal', gender: 'H', ears: 'horn' },
  { id: 'zorro', name: 'Zorro Neón', tag: 'Ágil', gi: '#db2777', accent: '#fef08a', skin: '#f1c27d', archetype: 'ninja', gender: 'M', ears: 'wolf' },
  { id: 'oso', name: 'Oso Titán', tag: 'Coloso', gi: '#78350f', accent: '#ef3340', skin: '#92400e', archetype: 'animal', gender: 'H', ears: 'bear' },
  { id: 'hombre_lobo', name: 'Hombre Lobo', tag: 'Licántropo', gi: '#475569', accent: '#ef4444', skin: '#78716c', archetype: 'werewolf', gender: 'H', ears: 'wolf' },
  { id: 'frankenstein', name: 'Frankenstein', tag: 'Monstruo', gi: '#1f2937', accent: '#94a3b8', skin: '#65a30d', archetype: 'frankenstein', gender: 'H' },
  { id: 'ninja_negro', name: 'Ninja Negro', tag: 'Sombra', gi: '#09090b', accent: '#dc2626', skin: '#18181b', archetype: 'shadow_ninja', gender: 'H' },
  { id: 'alienigena', name: 'Alienígena', tag: 'Cosmos', gi: '#0f172a', accent: '#22c55e', skin: '#86efac', archetype: 'alien', gender: 'H' },
  { id: 'esqueleto', name: 'Esqueleto Guerrero', tag: 'Hueso', gi: '#1c1917', accent: '#ef3340', skin: '#e7e5e4', archetype: 'skeleton', gender: 'H' },
  { id: 'acuerpado', name: 'Acuerpado', tag: 'Titán', gi: '#7c2d12', accent: '#f87171', skin: '#c68642', archetype: 'muscular', gender: 'H' },
  { id: 'arquero', name: 'Arquero Vértice', tag: 'Flechas', gi: '#14532d', accent: '#fca5a5', skin: '#e0ac69', archetype: 'archer', gender: 'H' },
  { id: 'pelo_largo', name: 'Mujer Pelo Largo', tag: 'Mística', gi: '#4c1d95', accent: '#c084fc', skin: '#f1c27d', archetype: 'long_hair', gender: 'M' },
  { id: 'dientes_largos', name: 'Mujer Colmillos', tag: 'Vampiresa', gi: '#881337', accent: '#fb7185', skin: '#fce7f3', archetype: 'fangs_woman', gender: 'M' },
  { id: 'fantasma', name: 'Mujer Fantasma', tag: 'Espectro', gi: '#334155', accent: '#67e8f9', skin: '#e2e8f0', archetype: 'ghost_woman', gender: 'M' },
];

function playNinjaSfx(
  ctxRef: React.MutableRefObject<AudioContext | null>,
  type: 'punch' | 'kick' | 'powerkick' | 'block' | 'fire' | 'special' | 'jump' | 'finisher' | 'arrow'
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

    if (type === 'punch') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.11);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'kick') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.14);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === 'powerkick') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.25);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.26);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (type === 'block') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(620, now);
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

// Sculpted humanoid 2D SNES silhouette (shoulders, biceps, forearms, fists, thighs, calves, boots)
const ArticulatedFighter: React.FC<{
  fighter: FighterProfile;
  action: PoseAction;
  facing: 'right' | 'left';
  walkTick: number;
  ko?: boolean;
}> = ({ fighter, action, facing, walkTick, ko }) => {
  const isPunch = action === 'punch' || action === 'strike';
  const isKick = action === 'kick' || action === 'powerkick';
  const isPowerKick = action === 'powerkick';
  const isBlock = action === 'block';
  const isSpecial = action === 'special';
  const isHit = action === 'hit';
  const isJump = action === 'jump';
  const isCrouch = action === 'crouch';

  const isBulky = fighter.archetype === 'muscular' || fighter.archetype === 'frankenstein';
  const isGhost = fighter.archetype === 'ghost_woman';
  const isSkeleton = fighter.archetype === 'skeleton';
  const isShadow = fighter.archetype === 'shadow_ninja';
  const isWerewolf = fighter.archetype === 'werewolf';
  const isAlien = fighter.archetype === 'alien';
  const isArcher = fighter.archetype === 'archer';
  const isLongHair = fighter.archetype === 'long_hair';
  const isFangs = fighter.archetype === 'fangs_woman';
  const isWoman = fighter.gender === 'M';

  const bob = action === 'idle' ? (walkTick % 2 === 0 ? 0 : -3.5) : 0;
  const verticalShift = isJump ? -42 : isCrouch ? 24 : 0;

  const frontLegDeg = isKick ? -90 : isPunch ? 24 : isCrouch ? 38 : walkTick % 2 === 0 ? 15 : -9;
  const backLegDeg = isKick ? 18 : isPunch ? -24 : isCrouch ? -35 : walkTick % 2 === 0 ? -15 : 10;
  const frontArmDeg = isPunch ? -95 : isSpecial ? -84 : isBlock ? -66 : walkTick % 2 === 0 ? -36 : -14;
  const frontForearmDeg = isPunch ? -10 : isBlock ? -60 : -24;
  const backArmDeg = isBlock ? -58 : isPunch ? 38 : walkTick % 2 === 0 ? 22 : -8;
  const torsoTilt = isKick ? -18 : isPunch ? 16 : isHit ? -18 : isCrouch ? 22 : 0;

  return (
    <svg
      viewBox="0 0 130 150"
      className={`w-24 h-28 sm:w-32 sm:h-36 overflow-visible select-none transition-transform duration-150 ${
        facing === 'left' ? '-scale-x-100' : ''
      } ${isGhost ? 'opacity-82' : ''} ${
        isHit
          ? 'brightness-150 drop-shadow-[0_0_16px_#ffffff]'
          : isSpecial || isPowerKick
            ? 'drop-shadow-[0_0_22px_#ef3340]'
            : 'drop-shadow-[0_8px_10px_rgba(0,0,0,0.75)]'
      } ${ko ? 'opacity-70 rotate-6 translate-y-4' : ''}`}
      style={{ transform: `${facing === 'left' ? 'scaleX(-1) ' : ''}translateY(${verticalShift}px)` }}
    >
      {/* Ground Contact Shadow */}
      <ellipse
        cx="60"
        cy={140 - verticalShift * 0.85}
        rx={isBulky ? 38 : 30}
        ry={isJump ? 4 : 7}
        fill="#000000"
        opacity={isJump ? 0.25 : 0.52}
      />

      <g transform={`translate(${isPunch ? 11 : isKick ? 12 : isHit ? -9 : 0}, ${bob}) rotate(${torsoTilt} 60 88)`}>
        {/* Flowing hair / ghost shroud / headband tail */}
        {(isLongHair || isGhost || isFangs) && (
          <path
            d={isGhost ? 'M45 18 Q18 60 12 118 Q32 104 50 92 Z' : 'M45 20 Q20 38 14 84 Q30 68 48 48 Z'}
            fill={isGhost ? '#67e8f9' : isFangs ? '#1e1b4b' : '#0f172a'}
            opacity={isGhost ? 0.68 : 1}
          />
        )}
        <path
          d={isPunch || isKick || isSpecial ? 'M44 26 Q18 16 4 28 Q20 26 44 33 Z' : 'M44 29 Q24 38 12 52 Q26 42 44 35 Z'}
          fill={fighter.accent}
        />

        {/* Back Leg: Sculpted Thigh + Calf + Boot */}
        {!isGhost && (
          <g transform={`rotate(${backLegDeg} 53 90)`} style={{ transition: 'transform 120ms ease-out' }}>
            <path
              d={isBulky ? 'M45 86 L62 86 L59 112 L47 112 Z' : 'M47 86 L60 86 L58 111 L49 111 Z'}
              fill={isSkeleton ? '#d6d3d1' : fighter.gi}
              stroke="#0f172a"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d={isBulky ? 'M46 110 L59 110 L57 128 L48 128 Z' : 'M48 109 L58 109 L56 127 L49 127 Z'}
              fill={isSkeleton ? '#f5f5f4' : fighter.skin}
              stroke="#0f172a"
              strokeWidth="1.6"
            />
            {/* Shin guard & Boot */}
            <path
              d="M46 122 L59 122 L66 135 L46 135 Z"
              fill="#111827"
              stroke={fighter.accent}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Front Leg: Sculpted Thigh + Calf + Combat Boot */}
        {!isGhost ? (
          <g transform={`rotate(${frontLegDeg} 66 88)`} style={{ transition: 'transform 120ms ease-out' }}>
            <path
              d={isBulky ? 'M57 86 L76 86 L73 114 L60 114 Z' : 'M59 86 L73 86 L70 113 L61 113 Z'}
              fill={isPowerKick ? '#ef3340' : isSkeleton ? '#d6d3d1' : fighter.gi}
              stroke="#0f172a"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d={isBulky ? 'M59 112 L73 112 L70 130 L60 130 Z' : 'M60 111 L70 111 L68 129 L61 129 Z'}
              fill={isPowerKick ? '#f97316' : isSkeleton ? '#f5f5f4' : fighter.skin}
              stroke="#0f172a"
              strokeWidth="1.6"
            />
            <path
              d="M58 123 L71 123 L79 136 L58 136 Z"
              fill={isPowerKick ? '#fef08a' : '#111827'}
              stroke={fighter.accent}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </g>
        ) : (
          <path d="M43 88 Q60 132 48 140 Q66 126 76 140 Q80 116 76 88 Z" fill="#67e8f9" opacity="0.52" />
        )}

        {/* Sculpted Humanoid Shoulders & Tapered Torso */}
        <path
          d={
            isBulky
              ? 'M30 44 Q60 36 90 44 L80 90 L40 90 Z'
              : isWoman
                ? 'M42 46 Q60 40 78 46 L70 68 L74 90 L46 90 L50 68 Z'
                : 'M36 45 Q60 38 84 45 L73 90 L47 90 Z'
          }
          fill={isSkeleton ? '#1c1917' : fighter.gi}
          stroke="#0f172a"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Pectoral / Vest / Ribcage detail */}
        {isSkeleton ? (
          <>
            <rect x="49" y="52" width="22" height="4" rx="2" fill="#e7e5e4" />
            <rect x="51" y="60" width="18" height="4" rx="2" fill="#e7e5e4" />
            <rect x="53" y="68" width="14" height="4" rx="2" fill="#e7e5e4" />
            <rect x="57" y="50" width="6" height="32" rx="2" fill="#f5f5f4" />
          </>
        ) : (
          <>
            <path d="M51 45 L60 64 L69 45 Z" fill={fighter.skin} />
            <path d="M47 45 L60 68 L73 45" fill="none" stroke={fighter.accent} strokeWidth="3.5" strokeLinejoin="round" />
            {/* Shoulder pauldrons */}
            <ellipse cx={isBulky ? 34 : 41} cy="48" rx={isBulky ? 10 : 7.5} ry={6.5} fill={fighter.gi} stroke={fighter.accent} strokeWidth="1.6" />
            <ellipse cx={isBulky ? 86 : 79} cy="48" rx={isBulky ? 10 : 7.5} ry={6.5} fill={fighter.gi} stroke={fighter.accent} strokeWidth="1.6" />
          </>
        )}

        {/* Sash Belt with knot */}
        <rect x={isBulky ? 39 : 46} y="82" width={isBulky ? 42 : 28} height="9" rx="2.5" fill={fighter.accent} stroke="#0f172a" strokeWidth="1.8" />
        <polygon points="62,90 70,104 61,102" fill={fighter.accent} stroke="#0f172a" strokeWidth="1.2" />

        {/* Back Arm: Bicep + Forearm + Gauntlet Fist */}
        <g transform={`rotate(${backArmDeg} 42 50)`} style={{ transition: 'transform 120ms ease-out' }}>
          <rect x="35" y="48" width={isBulky ? 15 : 11.5} height="18" rx="5.5" fill={fighter.skin} stroke="#0f172a" strokeWidth="1.6" />
          <rect x="36" y="62" width={isBulky ? 14 : 10.5} height="18" rx="4.5" fill={fighter.accent} stroke="#0f172a" strokeWidth="1.4" />
          <circle cx="42" cy="82" r={isBulky ? 8.5 : 7} fill={fighter.skin} stroke="#0f172a" strokeWidth="1.8" />
        </g>

        {/* Expressive Head & Archetype Traits */}
        <g>
          {fighter.ears === 'cat' && (
            <>
              <polygon points="46,20 42,5 54,15" fill={fighter.gi} stroke="#0f172a" strokeWidth="1.6" />
              <polygon points="66,15 78,5 73,20" fill={fighter.gi} stroke="#0f172a" strokeWidth="1.6" />
            </>
          )}
          {(fighter.ears === 'wolf' || isWerewolf) && (
            <>
              <polygon points="45,20 38,2 56,16" fill={isWerewolf ? '#57534e' : fighter.gi} stroke="#0f172a" strokeWidth="1.6" />
              <polygon points="65,16 82,2 75,20" fill={isWerewolf ? '#57534e' : fighter.gi} stroke="#0f172a" strokeWidth="1.6" />
            </>
          )}
          {fighter.ears === 'bear' && (
            <>
              <circle cx="47" cy="14" r="6" fill={fighter.gi} stroke="#0f172a" strokeWidth="1.8" />
              <circle cx="72" cy="14" r="6" fill={fighter.gi} stroke="#0f172a" strokeWidth="1.8" />
            </>
          )}
          {fighter.ears === 'horn' && (
            <>
              <polygon points="47,18 38,4 54,15" fill={fighter.accent} stroke="#0f172a" strokeWidth="1.4" />
              <polygon points="68,15 82,4 73,18" fill={fighter.accent} stroke="#0f172a" strokeWidth="1.4" />
            </>
          )}

          {fighter.archetype === 'frankenstein' && (
            <>
              <rect x="37" y="30" width="9" height="4.5" fill="#cbd5e1" stroke="#0f172a" />
              <rect x="74" y="30" width="9" height="4.5" fill="#cbd5e1" stroke="#0f172a" />
            </>
          )}

          {/* Neck */}
          <rect x="54" y="36" width="12" height="10" rx="3" fill={fighter.skin} stroke="#0f172a" strokeWidth="1.4" />

          {/* Head */}
          {isAlien ? (
            <ellipse cx="60" cy="26" rx="14.5" ry="17.5" fill={fighter.skin} stroke="#0f172a" strokeWidth="2.2" />
          ) : (
            <circle cx="60" cy="27" r={isBulky ? 15.5 : 14.5} fill={fighter.skin} stroke="#0f172a" strokeWidth="2.2" />
          )}

          {/* Ninja mask / shadow hood */}
          {(fighter.archetype === 'ninja' || isShadow) && (
            <path d="M47 28 Q60 42 73 28 L71 39 Q60 46 49 39 Z" fill={fighter.gi} stroke="#0f172a" strokeWidth="1.6" />
          )}
          {isShadow && <circle cx="60" cy="27" r="15" fill="#09090b" opacity="0.52" />}

          {/* Headband / hair */}
          <rect x="45" y="17" width="30" height="6.5" rx="2" fill={fighter.archetype === 'frankenstein' ? '#0f172a' : fighter.accent} stroke="#0f172a" strokeWidth="1.4" />

          {/* Eyes */}
          {isAlien ? (
            <>
              <ellipse cx="56" cy="25" rx="4" ry="6" fill="#0f172a" transform="rotate(-15 56 25)" />
              <ellipse cx="67" cy="25" rx="4" ry="6" fill="#0f172a" transform="rotate(15 67 25)" />
            </>
          ) : isShadow ? (
            <>
              <rect x="62" y="24" width="6.5" height="2.8" rx="1" fill="#ef4444" />
              <rect x="53" y="24" width="4.8" height="2.8" rx="1" fill="#ef4444" />
            </>
          ) : isSkeleton ? (
            <>
              <circle cx="55" cy="26" r="3.6" fill="#0f172a" />
              <circle cx="66" cy="26" r="3.6" fill="#0f172a" />
              <rect x="56" y="34" width="10" height="5" fill="#f5f5f4" stroke="#0f172a" strokeWidth="1" />
            </>
          ) : (
            <>
              <rect x="61" y="24" width="6.8" height="3.2" rx="1" fill={isWerewolf || isFangs ? '#ef4444' : isGhost ? '#67e8f9' : '#fef08a'} />
              <rect x="53" y="24" width="4.8" height="2.8" rx="1" fill="#ffffff" />
            </>
          )}

          {(isFangs || isWerewolf) && (
            <>
              <polygon points="57,33 59,40 61,33" fill="#ffffff" stroke="#0f172a" strokeWidth="0.8" />
              <polygon points="64,33 66,40 68,33" fill="#ffffff" stroke="#0f172a" strokeWidth="0.8" />
            </>
          )}
        </g>

        {/* Front Arm: Articulated Bicep + Forearm + Gauntlet Fist (+ Archer Bow!) */}
        <g transform={`rotate(${frontArmDeg} 74 50)`} style={{ transition: 'transform 120ms ease-out' }}>
          <rect x="68" y="48" width={isBulky ? 16 : 12.5} height="19" rx="5.5" fill={fighter.skin} stroke="#0f172a" strokeWidth="1.6" />
          <g transform={`rotate(${frontForearmDeg} 74 66)`}>
            <rect
              x="69"
              y="62"
              width={isBulky ? 15 : 11.5}
              height={isPunch || isSpecial ? 25 : 19}
              rx="4.5"
              fill={isSpecial ? '#ef3340' : fighter.accent}
              stroke="#0f172a"
              strokeWidth="1.6"
            />
            <circle
              cx="75"
              cy={isPunch || isSpecial ? 90 : 83}
              r={isPunch ? 9.5 : 7.5}
              fill={isSpecial ? '#fef08a' : fighter.skin}
              stroke="#0f172a"
              strokeWidth="1.9"
            />
          </g>
          {isArcher && (
            <path d="M84 52 Q102 74 84 98" fill="none" stroke="#fca5a5" strokeWidth="3.8" strokeLinecap="round" />
          )}
        </g>

        {isBlock && (
          <path d="M88 22 Q106 60 88 108" fill="none" stroke="#38bdf8" strokeWidth="6.5" strokeLinecap="round" opacity="0.92" />
        )}
      </g>
    </svg>
  );
};

// Stage background landmark silhouettes
const ArenaLandmark: React.FC<{ arena: ArenaStage }> = ({ arena }) => {
  switch (arena.landmark) {
    case 'moon':
      return (
        <>
          <div className="absolute top-6 left-1/2 -translate-x-1/2 w-20 h-20 rounded-full bg-purple-200/80 shadow-[0_0_45px_#c084fc]" />
          <div className="absolute bottom-14 inset-x-0 flex justify-around opacity-40">
            <div className="w-8 h-28 bg-slate-950 rounded-t-sm" />
            <div className="w-10 h-32 bg-slate-950 rounded-t-sm" />
            <div className="w-8 h-28 bg-slate-950 rounded-t-sm" />
          </div>
        </>
      );
    case 'temple':
      return (
        <div className="absolute bottom-14 left-1/2 -translate-x-1/2 flex flex-col items-center opacity-50">
          <div className="w-24 h-4 bg-red-950 rounded-t-full border-t-2 border-[#ef3340]" />
          <div className="w-16 h-10 bg-stone-900 border-x-2 border-[#ef3340]/60" />
          <div className="w-36 h-4 bg-red-950 border-t-2 border-[#ef3340]" />
          <div className="w-28 h-12 bg-stone-950" />
        </div>
      );
    case 'volcano':
      return (
        <>
          <div className="absolute bottom-14 left-1/2 -translate-x-1/2 w-0 h-0 border-x-[120px] border-x-transparent border-b-[110px] border-b-stone-950/90" />
          <div className="absolute top-12 left-1/2 -translate-x-1/2 w-12 h-6 rounded-full bg-orange-400 blur-sm animate-pulse" />
        </>
      );
    case 'city':
      return (
        <div className="absolute bottom-14 inset-x-4 flex items-end justify-between gap-2 opacity-55">
          {[36, 64, 48, 86, 54, 78, 42, 68].map((h, i) => (
            <div key={i} className="flex-1 bg-slate-950 border-t-2 border-sky-400/70" style={{ height: `${h}px` }} />
          ))}
        </div>
      );
    case 'forest':
      return (
        <div className="absolute bottom-14 inset-x-2 flex items-end justify-around opacity-55">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="flex flex-col items-center">
              <div className="w-0 h-0 border-x-[18px] border-x-transparent border-b-[52px] border-b-emerald-950" />
              <div className="w-3 h-8 bg-stone-900" />
            </div>
          ))}
        </div>
      );
    case 'desert':
      return (
        <>
          <div className="absolute top-5 right-14 w-16 h-16 rounded-full bg-red-200 shadow-[0_0_40px_#fef08a]" />
          <div className="absolute bottom-14 left-12 w-0 h-0 border-x-[48px] border-x-transparent border-b-[64px] border-b-amber-900/70" />
          <div className="absolute bottom-14 right-16 w-0 h-0 border-x-[36px] border-x-transparent border-b-[48px] border-b-amber-950/75" />
        </>
      );
    case 'ice':
      return (
        <div className="absolute bottom-14 inset-x-0 flex items-end justify-around opacity-60">
          {[42, 72, 54, 90, 62].map((h, i) => (
            <div
              key={i}
              className="w-0 h-0 border-x-[34px] border-x-transparent border-b-sky-100/70"
              style={{ borderBottomWidth: `${h}px` }}
            />
          ))}
        </div>
      );
    case 'bridge':
      return (
        <div className="absolute inset-x-0 bottom-14 h-24 border-t-4 border-rose-500/40 flex justify-around opacity-45">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="w-2.5 h-full bg-slate-900" />
          ))}
        </div>
      );
    case 'dojo':
      return (
        <div className="absolute inset-x-6 top-8 bottom-14 border-x-4 border-red-900/70 flex items-center justify-center opacity-35">
          <div className="w-24 h-24 rounded-full border-4 border-rose-200" />
        </div>
      );
    case 'cosmos':
    default:
      return (
        <>
          <div className="absolute top-6 left-10 w-10 h-10 rounded-full bg-fuchsia-400/50 blur-[1px]" />
          <div className="absolute top-12 right-12 w-14 h-14 rounded-full bg-indigo-400/45 border-2 border-purple-200/40" />
        </>
      );
  }
};

export const FighterMk3Canvas: React.FC<FighterMk3CanvasProps> = ({
  onMatchFinish,
  fullscreen = false,
  muted = false,
}) => {
  const [p1Id, setP1Id] = useState<string>(ROSTER[2].id);
  const [cpuId, setCpuId] = useState<string>(ROSTER[10].id);
  const [arenaId, setArenaId] = useState<string>(ARENAS[0].id);
  const [pHp, setPHp] = useState(100);
  const [cHp, setCHp] = useState(100);
  const [pPos, setPPos] = useState(25);
  const [cPos, setCPos] = useState(74);
  const [pAction, setPAction] = useState<PoseAction>('idle');
  const [cAction, setCAction] = useState<PoseAction>('idle');
  const [walkTick, setWalkTick] = useState(0);
  const [impactSpark, setImpactSpark] = useState<{ x: number; text: string; color: string } | null>(null);
  const [arenaShake, setArenaShake] = useState(false);
  const [specialBeam, setSpecialBeam] = useState(false);
  const [timer, setTimer] = useState(45);
  const [specialCharge, setSpecialCharge] = useState(50);
  const [projectile, setProjectile] = useState<{ x: number; kind: 'fire' | 'arrow' } | null>(null);
  const [status, setStatus] = useState<'ready' | 'playing' | 'finish_ko' | 'finisher' | 'done'>('ready');
  const [banner, setBanner] = useState('ELIGE TU LUCHADOR Y ESCENARIO');
  const [isBlocking, setIsBlocking] = useState(false);
  const [isDodging, setIsDodging] = useState(false);
  const [activeFinisher, setActiveFinisher] = useState<FinisherId | null>(null);

  const audioRef = useRef<AudioContext | null>(null);
  const p1 = ROSTER.find((f) => f.id === p1Id) || ROSTER[0];
  const cpu = ROSTER.find((f) => f.id === cpuId) || ROSTER[1];
  const arena = ARENAS.find((a) => a.id === arenaId) || ARENAS[0];
  const playSfx = (type: Parameters<typeof playNinjaSfx>[1]) => {
    if (muted) return;
    playNinjaSfx(audioRef, type);
  };

  const triggerShake = (ms = 210) => {
    setArenaShake(true);
    window.setTimeout(() => setArenaShake(false), ms);
  };

  useEffect(() => {
    const idleLoop = window.setInterval(() => setWalkTick((t) => t + 1), 280);
    return () => window.clearInterval(idleLoop);
  }, []);

  // Slow arcade countdown
  useEffect(() => {
    if (status !== 'playing') return;
    const t = window.setInterval(() => {
      setTimer((prev) => {
        if (prev <= 1) {
          setStatus('done');
          const res = pHp > cHp ? 'win' : pHp < cHp ? 'loss' : 'draw';
          setBanner(res === 'win' ? '¡VICTORIA!' : res === 'loss' ? 'K.O. DEL RIVAL' : 'EMPATE');
          onMatchFinish(res, Math.max(80, pHp * 5));
          return 0;
        }
        return prev - 1;
      });
    }, 1500);
    return () => window.clearInterval(t);
  }, [status, pHp, cHp, onMatchFinish]);

  const checkHpEnd = (nextPHp: number, nextCHp: number) => {
    if (nextCHp <= 0) {
      setProjectile(null);
      setSpecialBeam(false);
      setStatus('finish_ko');
      setBanner('¡REMATE FINAL! · ELIGE TU K.O. ARCADE');
      playSfx('finisher');
      triggerShake(320);
      return true;
    }
    if (nextPHp <= 0) {
      setStatus('done');
      setProjectile(null);
      setSpecialBeam(false);
      setBanner(`K.O. · GANÓ ${cpu.name.toUpperCase()}`);
      onMatchFinish('loss', Math.max(40, (100 - nextCHp) * 2));
      return true;
    }
    return false;
  };

  // Independent simultaneous CPU arcade AI (slower health drain!)
  useEffect(() => {
    if (status !== 'playing') return;
    const aiInterval = window.setInterval(() => {
      setCAction('strike');
      setCPos(55);
      setPHp((curP) => {
        const cpuDmgRaw = 2 + Math.floor(Math.random() * 2);
        const cpuDmg = isDodging ? 0 : isBlocking ? Math.max(1, Math.floor(cpuDmgRaw * 0.25)) : cpuDmgRaw;
        const nextP = Math.max(0, curP - cpuDmg);
        setImpactSpark({
          x: 34,
          text: isDodging ? '¡ESQUIVA!' : isBlocking ? 'DEFENSA' : `-${cpuDmg}`,
          color: isDodging ? '#38bdf8' : isBlocking ? '#60a5fa' : '#fb923c',
        });
        if (!isBlocking && !isDodging) {
          setPAction('hit');
          setSpecialCharge((ch) => Math.min(100, ch + 5));
          playSfx('punch');
          triggerShake(130);
        } else {
          playSfx('block');
        }
        if (nextP <= 0) {
          checkHpEnd(0, cHp);
        }
        return nextP;
      });
      window.setTimeout(() => {
        setCPos(74);
        setCAction('idle');
        setPAction((cur) => (cur === 'hit' ? 'idle' : cur));
      }, 240);
    }, 1850);
    return () => window.clearInterval(aiInterval);
  }, [status, isBlocking, isDodging, cpu.name, cHp]);

  const startFight = () => {
    setPHp(100);
    setCHp(100);
    setPPos(25);
    setCPos(74);
    setPAction('idle');
    setCAction('idle');
    setImpactSpark(null);
    setSpecialBeam(false);
    setProjectile(null);
    setIsBlocking(false);
    setIsDodging(false);
    setActiveFinisher(null);
    setTimer(45);
    setSpecialCharge(50);
    setBanner('¡FIGHT!');
    setStatus('playing');
  };

  const triggerFinisher = (id: FinisherId) => {
    setActiveFinisher(id);
    setStatus('finisher');
    const info = FINISHERS.find((f) => f.id === id);
    setBanner(`¡${info?.label.toUpperCase() || 'K.O.'}!`);
    playSfx('finisher');
    triggerShake(600);
    window.setTimeout(() => {
      setStatus('done');
      setBanner(`¡K.O.! GANÓ ${p1.name.toUpperCase()}`);
      onMatchFinish('win', Math.max(250, pHp * 7));
    }, 2600);
  };

  const doAction = (action: 'punch' | 'kick' | 'powerkick' | 'fire' | 'special' | 'block' | 'jump' | 'crouch') => {
    if (status !== 'playing') return;

    if (action === 'block') {
      setIsBlocking(true);
      setPAction('block');
      playSfx('block');
      setBanner('¡Defensa activa!');
      window.setTimeout(() => {
        setIsBlocking(false);
        setPAction((cur) => (cur === 'block' ? 'idle' : cur));
      }, 650);
      return;
    }

    if (action === 'jump' || action === 'crouch') {
      setIsDodging(true);
      setPAction(action);
      playSfx('jump');
      setBanner(action === 'jump' ? '¡Salto ágil!' : '¡Agachado!');
      window.setTimeout(() => {
        setIsDodging(false);
        setPAction((cur) => (cur === action ? 'idle' : cur));
      }, 520);
      return;
    }

    setIsBlocking(false);
    setIsDodging(false);
    setPAction(action === 'fire' ? 'special' : action);

    if (action === 'punch') {
      const dmg = 3 + Math.floor(Math.random() * 2);
      playSfx('punch');
      triggerShake(110);
      setPPos(50);
      setCAction('hit');
      setImpactSpark({ x: 66, text: `POW! -${dmg}`, color: '#ef3340' });
      setBanner(`¡Puño! -${dmg} HP`);
      setSpecialCharge((ch) => Math.min(100, ch + 10));
      setCHp((cur) => {
        const nextC = Math.max(0, cur - dmg);
        checkHpEnd(pHp, nextC);
        return nextC;
      });
      window.setTimeout(() => {
        setPPos(25);
        setPAction((cur) => (cur === 'punch' ? 'idle' : cur));
        setCAction((cur) => (cur === 'hit' ? 'idle' : cur));
      }, 190);
    } else if (action === 'kick') {
      const dmg = 4 + Math.floor(Math.random() * 2);
      playSfx('kick');
      triggerShake(140);
      setPPos(53);
      setCAction('hit');
      setImpactSpark({ x: 67, text: `BAM! -${dmg}`, color: '#fb923c' });
      setBanner(`¡Patada! -${dmg} HP`);
      setSpecialCharge((ch) => Math.min(100, ch + 12));
      setCHp((cur) => {
        const nextC = Math.max(0, cur - dmg);
        checkHpEnd(pHp, nextC);
        return nextC;
      });
      window.setTimeout(() => {
        setPPos(25);
        setPAction((cur) => (cur === 'kick' ? 'idle' : cur));
        setCAction((cur) => (cur === 'hit' ? 'idle' : cur));
      }, 210);
    } else if (action === 'powerkick') {
      if (specialCharge < 20) return;
      const dmg = 6 + Math.floor(Math.random() * 2);
      playSfx('powerkick');
      triggerShake(200);
      setSpecialCharge((ch) => Math.max(0, ch - 20));
      setPPos(56);
      setCAction('hit');
      setImpactSpark({ x: 69, text: `⚡ -${dmg}`, color: '#38bdf8' });
      setBanner(`¡Patada Poder! -${dmg} HP`);
      setCHp((cur) => {
        const nextC = Math.max(0, cur - dmg);
        checkHpEnd(pHp, nextC);
        return nextC;
      });
      window.setTimeout(() => {
        setPPos(25);
        setPAction((cur) => (cur === 'powerkick' ? 'idle' : cur));
        setCAction((cur) => (cur === 'hit' ? 'idle' : cur));
      }, 280);
    } else if (action === 'fire') {
      if (specialCharge < 25) return;
      const isArrow = p1.archetype === 'archer';
      const dmg = 6 + Math.floor(Math.random() * 2);
      playSfx(isArrow ? 'arrow' : 'fire');
      setSpecialCharge((ch) => Math.max(0, ch - 25));
      setBanner(isArrow ? `🏹 ¡FLECHA! -${dmg} HP` : `🔥 ¡FIRE! -${dmg} HP`);
      setProjectile({ x: 32, kind: isArrow ? 'arrow' : 'fire' });
      window.setTimeout(() => setProjectile({ x: 54, kind: isArrow ? 'arrow' : 'fire' }), 95);
      window.setTimeout(() => {
        setProjectile({ x: 70, kind: isArrow ? 'arrow' : 'fire' });
        setCAction('hit');
        triggerShake(180);
        setImpactSpark({ x: 70, text: isArrow ? `🏹 -${dmg}` : `🔥 -${dmg}`, color: '#f97316' });
        setCHp((cur) => {
          const nextC = Math.max(0, cur - dmg);
          checkHpEnd(pHp, nextC);
          return nextC;
        });
      }, 195);
      window.setTimeout(() => {
        setProjectile(null);
        setPAction((cur) => (cur === 'special' ? 'idle' : cur));
        setCAction((cur) => (cur === 'hit' ? 'idle' : cur));
      }, 410);
    } else if (action === 'special') {
      if (specialCharge < 50) return;
      const dmg = 10 + Math.floor(Math.random() * 4);
      playSfx('special');
      triggerShake(320);
      setSpecialCharge((ch) => Math.max(0, ch - 50));
      setBanner(`⚡ ¡ESPECIAL ${p1.name.toUpperCase()}! -${dmg} HP`);
      setPPos(35);
      setSpecialBeam(true);
      setCAction('hit');
      setImpactSpark({ x: 71, text: `⚡ CRÍTICO -${dmg}`, color: '#fca5a5' });
      setCHp((cur) => {
        const nextC = Math.max(0, cur - dmg);
        checkHpEnd(pHp, nextC);
        return nextC;
      });
      window.setTimeout(() => {
        setSpecialBeam(false);
        setPPos(25);
        setPAction((cur) => (cur === 'special' ? 'idle' : cur));
        setCAction((cur) => (cur === 'hit' ? 'idle' : cur));
      }, 520);
    }
  };

  const activeFinisherInfo = FINISHERS.find((f) => f.id === activeFinisher);

  return (
    <div
      className={
        fullscreen
          ? 'w-full h-full flex flex-col justify-between bg-gradient-to-b from-[#1f0c2e] via-[#120b1f] to-[#08060d] p-2 pb-16 text-white gap-2 overflow-hidden'
          : 'rounded-3xl bg-gradient-to-b from-[#1f0c2e] via-[#120b1f] to-[#08060d] border border-purple-700/50 p-4 sm:p-5 text-white space-y-3.5 shadow-xl'
      }
    >
      {/* 20-Character Roster + 10 Selectable Arenas */}
      {(status === 'ready' || status === 'done') && (
        <div className={fullscreen ? 'space-y-2 max-h-40 overflow-y-auto pr-1' : 'space-y-3'}>
          <div className="space-y-1.5">
            <p className="text-[11px] font-black uppercase tracking-wider text-[#ff5a66]">
              Elige tu luchador ({ROSTER.length} personajes)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 max-h-40 overflow-y-auto pr-1">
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
                    className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                      selected
                        ? 'bg-white/15 border-[#ef3340] ring-2 ring-[#ef3340]/40'
                        : 'bg-black/35 border-white/15 hover:border-white/40'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-white shrink-0"
                      style={{ backgroundColor: f.gi }}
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

          <div className="space-y-1.5">
            <p className="text-[11px] font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
              <Map className="w-3.5 h-3.5" />
              <span>Escenario ({ARENAS.length} arenas retro)</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ARENAS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setArenaId(a.id)}
                  className={`min-h-[30px] px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer flex items-center gap-1.5 ${
                    a.id === arenaId
                      ? 'bg-white/20 border-[#ef3340] text-white'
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

      {/* Arcade HP HUD */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-black uppercase text-[#ff5a66]">
            <span className="truncate">{p1.name}</span>
            <span className="tabular-nums">{pHp}%</span>
          </div>
          <div className="h-4 rounded-md bg-slate-900 border border-white/25 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-[#16b84e] to-[#ef3340] transition-all duration-150" style={{ width: `${pHp}%` }} />
          </div>
        </div>

        <div className="w-14 h-12 rounded-xl bg-slate-950 border-2 border-[#ef3340] flex flex-col items-center justify-center font-display font-black leading-none text-[#ff5a66] tabular-nums">
          <span className="text-lg">{timer}</span>
          <span className="text-[8px] text-slate-400">SEG</span>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-black uppercase text-red-400">
            <span className="tabular-nums">{cHp}%</span>
            <span className="truncate">{cpu.name}</span>
          </div>
          <div className="h-4 rounded-md bg-slate-900 border border-white/25 overflow-hidden flex justify-end">
            <div className="h-full bg-gradient-to-l from-[#ef3340] to-orange-400 transition-all duration-150" style={{ width: `${cHp}%` }} />
          </div>
        </div>
      </div>

      {/* Arena with selected background + hit shake */}
      <div
        className={`relative rounded-2xl overflow-hidden border-2 transition-transform duration-75 ${
          fullscreen ? 'flex-1 w-full min-h-[260px]' : 'h-64 sm:h-72'
        } ${
          arenaShake ? 'translate-x-1 -translate-y-0.5 scale-[1.01]' : ''
        } ${status === 'finisher' ? 'ring-4 ring-[#ef3340]' : ''}`}
        style={{
          borderColor: `${arena.accent}88`,
          background: `linear-gradient(180deg, ${arena.skyTop} 0%, ${arena.skyMid} 55%, ${arena.skyBot} 100%)`,
        }}
      >
        <ArenaLandmark arena={arena} />

        {/* Arena floor */}
        <div
          className="absolute inset-x-0 bottom-0 h-14 border-t-2"
          style={{
            borderColor: `${arena.accent}99`,
            backgroundImage: `linear-gradient(180deg, ${arena.floorTop} 0%, ${arena.floorBot} 100%), repeating-linear-gradient(90deg,transparent 0px,transparent 46px,rgba(255,255,255,0.09) 46px,rgba(255,255,255,0.09) 48px)`,
          }}
        />

        <div className="absolute top-2.5 inset-x-2 flex items-center justify-between gap-2 z-10 pointer-events-none">
          <span className="px-2 py-0.5 rounded-full bg-black/60 text-[10px] font-bold text-slate-200 border border-white/15">
            {arena.name}
          </span>
          <span className="inline-block px-3 py-1 rounded-full bg-black/75 border border-[#ef3340]/60 text-[#ff5a66] font-display font-black text-xs uppercase">
            {banner}
          </span>
          <button
            type="button"
            onClick={() => {
              const curIdx = ARENAS.findIndex((a) => a.id === arenaId);
              setArenaId(ARENAS[(curIdx + 1) % ARENAS.length].id);
            }}
            className="pointer-events-auto px-2 py-0.5 rounded-full bg-black/65 hover:bg-black/85 text-[10px] font-bold text-sky-300 border border-sky-400/40 cursor-pointer"
          >
            Cambiar
          </button>
        </div>

        {/* Stylized Retro 16-bit Comic/Arcade KO Finisher Flash (NO gore/blood/dismemberment) */}
        {status === 'finisher' && activeFinisherInfo && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center pointer-events-none overflow-hidden bg-slate-950/60">
            {/* Comic burst star rays */}
            {Array.from({ length: 14 }).map((_, idx) => (
              <span
                key={idx}
                className="absolute text-lg sm:text-2xl animate-ping"
                style={{
                  left: `${10 + ((idx * 19) % 80)}%`,
                  top: `${12 + ((idx * 23) % 72)}%`,
                  color: idx % 2 === 0 ? '#ef3340' : activeFinisherInfo.color,
                  animationDuration: `${0.6 + (idx % 3) * 0.25}s`,
                }}
              >
                {idx % 3 === 0 ? '★' : idx % 3 === 1 ? '✦' : '⚡'}
              </span>
            ))}
            <div className="text-6xl sm:text-7xl drop-shadow-[0_0_30px_#ef3340] animate-bounce">
              {activeFinisherInfo.emoji}
            </div>
            <p
              className="font-display font-black text-3xl sm:text-5xl tracking-widest uppercase drop-shadow-[0_4px_18px_#000000]"
              style={{ color: activeFinisherInfo.color }}
            >
              FINISH · K.O.!
            </p>
            <p className="text-sm font-black text-white uppercase tracking-wider mt-1 px-3 py-1 rounded-full bg-black/65 border border-[#ef3340]/60">
              {activeFinisherInfo.label} · {activeFinisherInfo.desc}
            </p>
          </div>
        )}

        {/* Special Beam VFX */}
        {specialBeam && (
          <>
            <div className="absolute inset-0 bg-gradient-to-r from-red-500/25 via-red-200/30 to-white/35 z-20 pointer-events-none animate-pulse" />
            <div className="absolute left-[32%] right-[20%] bottom-[38%] h-12 rounded-full bg-gradient-to-r from-[#f97316] via-[#ef3340] to-white shadow-[0_0_45px_#ef3340,0_0_75px_#f97316] z-20 animate-pulse" />
            <div className="absolute left-[32%] right-[20%] bottom-[42%] h-4 rounded-full bg-white shadow-[0_0_24px_#ffffff] z-30" />
          </>
        )}

        {/* Visible FIRE / ARROW Projectile */}
        {projectile && (
          <div
            className="absolute bottom-[40%] -translate-x-1/2 z-30 transition-all duration-100 pointer-events-none"
            style={{ left: `${projectile.x}%` }}
          >
            {projectile.kind === 'arrow' ? (
              <div className="flex items-center">
                <span className="w-14 h-1.5 bg-[#fca5a5] shadow-[0_0_10px_#fca5a5]" />
                <span className="w-0 h-0 border-y-[7px] border-y-transparent border-l-[14px] border-l-white" />
              </div>
            ) : (
              <div className="w-14 h-9 rounded-full bg-gradient-to-r from-red-600 via-orange-500 to-red-200 shadow-[0_0_28px_#f97316] flex items-center justify-end pr-1.5">
                <span className="w-5 h-5 rounded-full bg-white/95" />
              </div>
            )}
          </div>
        )}

        {/* Strong Comic Hit Sparks */}
        {impactSpark && (
          <div className="absolute bottom-[48%] -translate-x-1/2 z-30 pointer-events-none" style={{ left: `${impactSpark.x}%` }}>
            <div
              className="px-2.5 py-1 rounded-xl text-slate-950 font-black text-xs sm:text-sm -rotate-6 border-2 border-white shadow-[0_0_22px_#ef3340] animate-bounce"
              style={{ backgroundColor: impactSpark.color }}
            >
              ★ {impactSpark.text}
            </div>
          </div>
        )}

        <div className="absolute bottom-5 -translate-x-1/2 transition-all duration-150 z-10" style={{ left: `${pPos}%` }}>
          <ArticulatedFighter fighter={p1} action={pAction} facing="right" walkTick={walkTick} />
        </div>

        <div className="absolute bottom-5 -translate-x-1/2 transition-all duration-150 z-10" style={{ left: `${cPos}%` }}>
          <ArticulatedFighter
            fighter={cpu}
            action={cAction}
            facing="left"
            walkTick={walkTick + 1}
            ko={status === 'finish_ko' || status === 'finisher'}
          />
        </div>

        {/* Arcade KO Finisher Selector Overlay */}
        {status === 'finish_ko' && (
          <div className="absolute inset-0 bg-black/78 backdrop-blur-xs flex flex-col items-center justify-center gap-2.5 p-3 text-center z-40">
            <h3 className="font-display text-2xl font-black text-[#ff5a66] animate-pulse tracking-wider">
              ¡FINISH! ELIGE TU K.O.
            </h3>
            <p className="text-[11px] text-slate-200 font-bold">Efecto final estilo arcade 16-bit:</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-w-lg w-full">
              {FINISHERS.map((fin) => (
                <button
                  key={fin.id}
                  type="button"
                  onClick={() => triggerFinisher(fin.id)}
                  className="min-h-[40px] px-2 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-[#ef3340]/70 text-white text-[10px] font-black cursor-pointer flex items-center justify-center gap-1"
                >
                  <span>{fin.emoji}</span>
                  <span className="truncate">{fin.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {(status === 'ready' || status === 'done') && (
          <div className="absolute inset-0 bg-black/62 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-4 text-center z-40">
            {status === 'done' && <Trophy className="w-10 h-10 text-[#ff5a66]" />}
            <h3 className="font-display text-xl sm:text-2xl font-extrabold">{banner}</h3>
            <p className="text-xs text-slate-200">
              {p1.name} vs {cpu.name} · Arena: {arena.name}
            </p>
            <button
              type="button"
              onClick={startFight}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#ef3340] hover:bg-red-600 font-black text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{status === 'done' ? 'Revancha' : '¡Comenzar pelea!'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Special Power Bar */}
      <div className="space-y-1">
        <div className="flex justify-between text-[11px] font-bold">
          <span className="text-[#ff5a66]">
            Poder (Patada Poder: 20% · FIRE/Flecha: 25% · ESPECIAL: 50% · x{Math.floor(specialCharge / 50)})
          </span>
          <span className="tabular-nums">{specialCharge}%</span>
        </div>
        <div className="relative h-2.5 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-orange-500 via-[#ef3340] to-white transition-all duration-150"
            style={{ width: `${specialCharge}%` }}
          />
          <span aria-hidden="true" className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-white/80" />
        </div>
      </div>

      {/* Full Move Set Buttons (transparent overlay when fullscreen) */}
      <div className={fullscreen ? 'fixed inset-x-2 bottom-2 z-50 grid grid-cols-4 sm:grid-cols-7 gap-1.5 pointer-events-auto' : 'grid grid-cols-4 sm:grid-cols-7 gap-1.5'}>
        <button
          type="button"
          disabled={status !== 'playing'}
          onClick={() => doAction('jump')}
          className={`min-h-[44px] rounded-xl font-black text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 ${
            fullscreen ? 'bg-indigo-600/35 hover:bg-indigo-500/60 backdrop-blur-xs border border-white/35 text-white' : 'bg-indigo-600 hover:bg-indigo-500'
          }`}
        >
          <ArrowUp className="w-3.5 h-3.5" /> <span>Saltar</span>
        </button>
        <button
          type="button"
          disabled={status !== 'playing'}
          onClick={() => doAction('crouch')}
          className={`min-h-[44px] rounded-xl font-black text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 ${
            fullscreen ? 'bg-black/35 hover:bg-black/55 backdrop-blur-xs border border-white/35 text-white' : 'bg-slate-600 hover:bg-slate-500'
          }`}
        >
          <ArrowDown className="w-3.5 h-3.5" /> <span>Agachar</span>
        </button>
        <button
          type="button"
          disabled={status !== 'playing'}
          onClick={() => doAction('block')}
          className={`min-h-[44px] rounded-xl font-black text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 ${
            fullscreen ? 'bg-sky-950/40 hover:bg-sky-900/60 backdrop-blur-xs border border-sky-300/45 text-white' : 'bg-slate-800 hover:bg-slate-700 border border-sky-400/50'
          }`}
        >
          <Shield className="w-3.5 h-3.5 text-sky-300" /> <span>Defensa</span>
        </button>
        <button
          type="button"
          disabled={status !== 'playing'}
          onClick={() => doAction('punch')}
          className={`min-h-[44px] rounded-xl font-black text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 ${
            fullscreen ? 'bg-[#16b84e]/40 hover:bg-[#16b84e]/70 backdrop-blur-xs border border-white/40 text-white' : 'bg-[#16b84e] hover:bg-[#13a043]'
          }`}
        >
          <Swords className="w-3.5 h-3.5" /> <span>Puño</span>
        </button>
        <button
          type="button"
          disabled={status !== 'playing' || specialCharge < 20}
          onClick={() => doAction('powerkick')}
          className={`min-h-[44px] rounded-xl font-black text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 ${
            fullscreen ? 'bg-sky-600/40 hover:bg-sky-500/70 backdrop-blur-xs border border-white/40 text-white' : 'bg-sky-600 hover:bg-sky-500'
          }`}
        >
          <Zap className="w-3.5 h-3.5" /> <span>Pat.Poder</span>
        </button>
        <button
          type="button"
          disabled={status !== 'playing' || specialCharge < 25}
          onClick={() => doAction('fire')}
          className={`min-h-[44px] rounded-xl font-black text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 ${
            fullscreen ? 'bg-orange-600/45 hover:bg-orange-500/75 backdrop-blur-xs border border-white/40 text-white' : 'bg-gradient-to-r from-red-600 to-orange-500 text-white'
          }`}
        >
          <Flame className="w-3.5 h-3.5" /> <span>{p1.archetype === 'archer' ? 'Flecha' : 'FIRE'}</span>
        </button>
        <button
          type="button"
          disabled={status !== 'playing' || specialCharge < 50}
          onClick={() => doAction('special')}
          className={`col-span-2 sm:col-span-1 min-h-[44px] rounded-xl font-black text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 ${
            fullscreen
              ? 'bg-[#ef3340]/45 hover:bg-[#ef3340]/75 backdrop-blur-xs border border-white/50 text-white'
              : 'bg-gradient-to-r from-[#ef3340] to-red-300 text-slate-950 shadow-[0_0_12px_rgba(239, 51, 64,0.35)]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" /> <span>Especial</span>
        </button>
      </div>
    </div>
  );
};
