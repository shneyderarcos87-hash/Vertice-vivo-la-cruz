import React, { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Pause, Play } from 'lucide-react';

export type DpadDirection = 'up' | 'down' | 'left' | 'right';

export interface GamepadActionButton {
  id: string;
  label: string;
  sublabel?: string;
  keyBadge?: string;
  icon?: React.ReactNode;
  colorClass?: string;
  disabled?: boolean;
  active?: boolean;
  onPress?: () => void;
  onHoldStart?: () => void;
  onHoldEnd?: () => void;
}

interface RetroGamepadProps {
  fullscreen?: boolean;
  centerLabel?: string;
  paused?: boolean;
  onStart?: () => void;
  onPause?: () => void;
  dpadLabels?: Partial<Record<DpadDirection, string>>;
  onDirectionPress?: (dir: DpadDirection) => void;
  onDirectionHoldStart?: (dir: DpadDirection) => void;
  onDirectionHoldEnd?: (dir: DpadDirection) => void;
  actions: GamepadActionButton[];
  compact?: boolean;
}

const DEFAULT_KEY_BADGES = ['A', 'B', 'X', 'Y', 'C'];

const DEFAULT_BTN_COLORS = [
  'bg-gradient-to-b from-rose-400 via-rose-500 to-rose-700 hover:from-rose-300 border-rose-200/90 text-white',
  'bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 hover:from-amber-200 border-amber-100/90 text-slate-950',
  'bg-gradient-to-b from-sky-300 via-sky-500 to-sky-700 hover:from-sky-200 border-sky-100/90 text-white',
  'bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-700 hover:from-emerald-300 border-emerald-200/90 text-white',
  'bg-gradient-to-b from-violet-400 via-violet-500 to-purple-800 hover:from-violet-300 border-violet-200/90 text-white',
];

const DEFAULT_BTN_COLORS_FS = [
  'bg-gradient-to-b from-rose-500/80 to-rose-700/80 border-rose-200/80 text-white',
  'bg-gradient-to-b from-amber-400/80 to-amber-600/80 border-amber-100/85 text-slate-950',
  'bg-gradient-to-b from-sky-400/80 to-sky-700/80 border-sky-200/80 text-white',
  'bg-gradient-to-b from-emerald-400/80 to-emerald-700/80 border-emerald-200/80 text-white',
  'bg-gradient-to-b from-violet-400/80 to-purple-800/80 border-violet-200/80 text-white',
];

export const RetroGamepad: React.FC<RetroGamepadProps> = ({
  fullscreen = false,
  centerLabel,
  paused = false,
  onStart,
  onPause,
  dpadLabels,
  onDirectionPress,
  onDirectionHoldStart,
  onDirectionHoldEnd,
  actions,
  compact = false,
}) => {
  const [activeDir, setActiveDir] = useState<DpadDirection | null>(null);
  const [activeBtn, setActiveBtn] = useState<string | null>(null);
  const [controlsVisible, setControlsVisible] = useState(true);

  const handleDirDown = (dir: DpadDirection) => (e: React.PointerEvent) => {
    e.preventDefault();
    setActiveDir(dir);
    onDirectionHoldStart?.(dir);
    onDirectionPress?.(dir);
  };

  const handleDirUp = (dir: DpadDirection) => () => {
    if (activeDir === dir) setActiveDir(null);
    onDirectionHoldEnd?.(dir);
  };

  const handleBtnDown = (btn: GamepadActionButton) => (e: React.PointerEvent) => {
    if (btn.disabled) return;
    e.preventDefault();
    setActiveBtn(btn.id);
    if (btn.onHoldStart) {
      btn.onHoldStart();
    } else {
      btn.onPress?.();
    }
  };

  const handleBtnUp = (btn: GamepadActionButton) => () => {
    if (activeBtn === btn.id) setActiveBtn(null);
    btn.onHoldEnd?.();
  };

  const dpadSize =
    fullscreen || compact
      ? 'w-[70px] h-[70px] sm:w-[82px] sm:h-[82px]'
      : 'w-[76px] h-[76px] sm:w-[88px] sm:h-[88px]';
  const armBase = fullscreen
    ? 'bg-gradient-to-b from-slate-700/90 to-slate-950/95 border border-white/40 text-white shadow-[0_3px_0_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.28)]'
    : 'bg-gradient-to-b from-slate-600 via-slate-700 to-slate-900 hover:from-slate-500 hover:to-slate-800 border border-slate-400/70 text-white shadow-[0_3px_0_#0f172a,inset_0_1px_0_rgba(255,255,255,0.25)]';

  const armActive = 'translate-y-0.5 scale-95 brightness-125 ring-2 ring-[#ffd62e] shadow-[0_1px_0_#0f172a]';

  const renderDpad = () => (
    <div
      className={`relative ${dpadSize} shrink-0 select-none touch-none`}
      role="group"
      aria-label="Cruceta direccional"
    >
      <div
        aria-hidden="true"
        className={`absolute inset-1 rounded-full ${
          fullscreen
            ? 'bg-black/40 border border-white/20'
            : 'bg-gradient-to-b from-slate-950 to-slate-800 border border-slate-700 shadow-[inset_0_3px_6px_rgba(0,0,0,0.7)]'
        }`}
      />
      <div
        aria-hidden="true"
        className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[34%] h-[34%] rounded-md ${
          fullscreen ? 'bg-slate-950/75 border border-white/20' : 'bg-gradient-to-b from-slate-700 to-slate-900 border border-slate-600'
        } flex items-center justify-center`}
      >
        <span className="w-2 h-2 rounded-full bg-black/55 border border-white/20" />
      </div>

      <button
        type="button"
        aria-label={dpadLabels?.up || 'Arriba'}
        title={dpadLabels?.up || 'Arriba'}
        onPointerDown={handleDirDown('up')}
        onPointerUp={handleDirUp('up')}
        onPointerLeave={handleDirUp('up')}
        onPointerCancel={handleDirUp('up')}
        className={`absolute top-0 left-1/2 -translate-x-1/2 w-[36%] h-[38%] rounded-t-lg flex items-center justify-center cursor-pointer transition-all ${armBase} ${
          activeDir === 'up' ? armActive : ''
        }`}
      >
        <ChevronUp className="w-4 h-4 drop-shadow" />
      </button>

      <button
        type="button"
        aria-label={dpadLabels?.down || 'Abajo'}
        title={dpadLabels?.down || 'Abajo'}
        onPointerDown={handleDirDown('down')}
        onPointerUp={handleDirUp('down')}
        onPointerLeave={handleDirUp('down')}
        onPointerCancel={handleDirUp('down')}
        className={`absolute bottom-0 left-1/2 -translate-x-1/2 w-[36%] h-[38%] rounded-b-lg flex items-center justify-center cursor-pointer transition-all ${armBase} ${
          activeDir === 'down' ? armActive : ''
        }`}
      >
        <ChevronDown className="w-4 h-4 drop-shadow" />
      </button>

      <button
        type="button"
        aria-label={dpadLabels?.left || 'Izquierda'}
        title={dpadLabels?.left || 'Izquierda'}
        onPointerDown={handleDirDown('left')}
        onPointerUp={handleDirUp('left')}
        onPointerLeave={handleDirUp('left')}
        onPointerCancel={handleDirUp('left')}
        className={`absolute left-0 top-1/2 -translate-y-1/2 w-[38%] h-[36%] rounded-l-lg flex items-center justify-center cursor-pointer transition-all ${armBase} ${
          activeDir === 'left' ? armActive : ''
        }`}
      >
        <ChevronLeft className="w-4 h-4 drop-shadow" />
      </button>

      <button
        type="button"
        aria-label={dpadLabels?.right || 'Derecha'}
        title={dpadLabels?.right || 'Derecha'}
        onPointerDown={handleDirDown('right')}
        onPointerUp={handleDirUp('right')}
        onPointerLeave={handleDirUp('right')}
        onPointerCancel={handleDirUp('right')}
        className={`absolute right-0 top-1/2 -translate-y-1/2 w-[38%] h-[36%] rounded-r-lg flex items-center justify-center cursor-pointer transition-all ${armBase} ${
          activeDir === 'right' ? armActive : ''
        }`}
      >
        <ChevronRight className="w-4 h-4 drop-shadow" />
      </button>
    </div>
  );

  // Render up to 5 compact round 3D arcade buttons with BIG centered A, B, X, Y, C letters
  const visibleActions = actions.slice(0, 5);
  const topRow = visibleActions.slice(0, 2);
  const bottomRow = visibleActions.slice(2, 5);

  const renderActionBtn = (btn: GamepadActionButton, idx: number) => {
    const palette = fullscreen ? DEFAULT_BTN_COLORS_FS : DEFAULT_BTN_COLORS;
    const colorCls = palette[idx % palette.length];
    const badge = btn.keyBadge || DEFAULT_KEY_BADGES[idx] || String(idx + 1);
    const isPressed = activeBtn === btn.id || btn.active;
    const shortDesc = btn.sublabel ? `${btn.label} ${btn.sublabel}` : btn.label;

    return (
      <div key={btn.id} className="flex flex-col items-center gap-[1px] shrink-0">
        <button
          type="button"
          disabled={btn.disabled}
          aria-label={`${badge} - ${shortDesc}`}
          title={`${badge}: ${shortDesc}`}
          onPointerDown={handleBtnDown(btn)}
          onPointerUp={handleBtnUp(btn)}
          onPointerLeave={handleBtnUp(btn)}
          onPointerCancel={handleBtnUp(btn)}
          className={`relative select-none touch-none overflow-hidden ${
            fullscreen || compact
              ? 'w-[34px] h-[34px] sm:w-[42px] sm:h-[42px]'
              : 'w-[36px] h-[36px] sm:w-[44px] sm:h-[44px]'
          } rounded-full border-2 font-display font-black uppercase leading-none flex items-center justify-center shadow-[0_3px_0_rgba(0,0,0,0.6),0_4px_8px_rgba(0,0,0,0.35),inset_0_2px_3px_rgba(255,255,255,0.45),inset_0_-3px_5px_rgba(0,0,0,0.3)] transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${colorCls} ${
            isPressed
              ? 'translate-y-0.5 scale-95 ring-2 ring-white brightness-115 shadow-[0_1px_0_rgba(0,0,0,0.55),inset_0_2px_5px_rgba(0,0,0,0.35)]'
              : ''
          }`}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-1.5 top-0.5 h-1.5 rounded-full bg-white/35 blur-[0.8px]"
          />
          <span className="relative text-[16px] sm:text-[19px] font-black leading-none tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
            {badge}
          </span>
        </button>
        <span className="text-[6.5px] sm:text-[7.5px] font-bold leading-none text-slate-200/85 max-w-[38px] sm:max-w-[46px] truncate text-center">
          {btn.label}
        </span>
      </div>
    );
  };

  const renderStartPause = () => (
    <div className="flex flex-col items-center justify-center gap-1 select-none min-w-0 shrink">
      {centerLabel && (
        <span className="inline-flex px-1.5 py-0.5 rounded-full bg-black/55 border border-white/15 text-[7.5px] sm:text-[8.5px] font-extrabold text-emerald-300 tabular-nums whitespace-nowrap max-w-[92px] sm:max-w-none truncate">
          {centerLabel}
        </span>
      )}
      <div className="flex items-center justify-center gap-1 flex-wrap">
        <button
          type="button"
          onClick={onStart}
          disabled={!onStart}
          className="px-1.5 sm:px-2 py-1 rounded-full bg-gradient-to-b from-emerald-500 to-emerald-700 hover:from-emerald-400 border border-emerald-200/80 text-white text-[7.5px] sm:text-[8px] font-black uppercase tracking-wide shadow-[0_2px_0_#064e3b] active:translate-y-0.5 flex items-center gap-0.5 cursor-pointer disabled:opacity-45 disabled:cursor-default transition-all"
          title="Start / Play"
        >
          <Play className="w-2.5 h-2.5 fill-current" />
          <span>{paused ? 'Play' : 'Start'}</span>
        </button>
        <button
          type="button"
          onClick={onPause}
          disabled={!onPause}
          className={`px-1.5 sm:px-2 py-1 rounded-full border text-[7.5px] sm:text-[8px] font-black uppercase tracking-wide shadow-[0_2px_0_#1e293b] active:translate-y-0.5 flex items-center gap-0.5 cursor-pointer disabled:opacity-45 disabled:cursor-default transition-all ${
            paused
              ? 'bg-gradient-to-b from-amber-300 to-amber-500 border-white text-slate-950 animate-pulse'
              : 'bg-gradient-to-b from-slate-500 to-slate-700 hover:from-slate-400 border-slate-300/80 text-white'
          }`}
          title={paused ? 'Reanudar juego' : 'Pausar juego'}
        >
          {paused ? (
            <Play className="w-2.5 h-2.5 fill-current" />
          ) : (
            <Pause className="w-2.5 h-2.5 fill-current" />
          )}
          <span>{paused ? 'Seguir' : 'Pause'}</span>
        </button>
      </div>
      <button
        type="button"
        onClick={() => setControlsVisible((v) => !v)}
        className="text-[7px] font-bold text-slate-300/85 hover:text-white underline cursor-pointer leading-none"
      >
        {controlsVisible ? 'Ocultar' : 'Controles'}
      </button>
    </div>
  );

  const renderButtonsCluster = () => (
    <div
      className="flex flex-col items-end justify-center gap-0.5 shrink-0 select-none touch-none max-w-full"
      role="group"
      aria-label="Botones de acción A B X Y C"
    >
      {topRow.length > 0 && (
        <div className="flex items-center justify-end gap-1 sm:gap-1.5 pr-2 sm:pr-3">
          {topRow.map((btn, i) => renderActionBtn(btn, i))}
        </div>
      )}
      {bottomRow.length > 0 && (
        <div className="flex items-center justify-end gap-1 sm:gap-1.5">
          {bottomRow.map((btn, i) => renderActionBtn(btn, i + 2))}
        </div>
      )}
    </div>
  );

  if (!controlsVisible) {
    return (
      <div className="shrink-0 w-full flex items-center justify-center gap-2 px-2 py-1 bg-slate-950/90 border-t border-white/15">
        {onStart && (
          <button
            type="button"
            onClick={onStart}
            className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[9px] font-black uppercase inline-flex items-center gap-1 cursor-pointer"
          >
            <Play className="w-2.5 h-2.5 fill-current" /> Start
          </button>
        )}
        {onPause && (
          <button
            type="button"
            onClick={onPause}
            className="px-2.5 py-1 rounded-full bg-slate-700 text-white text-[9px] font-black uppercase inline-flex items-center gap-1 cursor-pointer"
          >
            <Pause className="w-2.5 h-2.5 fill-current" /> {paused ? 'Seguir' : 'Pause'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setControlsVisible(true)}
          className="px-3 py-1 rounded-full bg-[#ffd62e] text-slate-950 text-[9px] font-black uppercase cursor-pointer"
        >
          Mostrar controles
        </button>
      </div>
    );
  }

  if (fullscreen) {
    return (
      <div
        className="shrink-0 w-full max-w-full overflow-hidden rounded-t-2xl bg-gradient-to-b from-[#1e2636]/95 to-[#0b0f18]/98 border-t border-white/20 px-1.5 py-1.5 sm:px-4 sm:py-2 flex items-center justify-between gap-1 sm:gap-2 shadow-[0_-6px_18px_rgba(0,0,0,0.45)]"
        aria-label="Control retro 3D"
      >
        {renderDpad()}
        {renderStartPause()}
        {renderButtonsCluster()}
      </div>
    );
  }

  return (
    <div
      className="shrink-0 w-full max-w-full overflow-hidden rounded-2xl bg-gradient-to-b from-[#343c4a] via-[#1f2632] to-[#11161f] border border-slate-500/80 shadow-[0_8px_20px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] px-1.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-1 sm:gap-2"
      aria-label="Control retro 3D"
    >
      {renderDpad()}
      {renderStartPause()}
      {renderButtonsCluster()}
    </div>
  );
};
