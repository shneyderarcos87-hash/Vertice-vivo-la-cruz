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

  const dpadSize = compact ? 'w-[100px] h-[100px]' : 'w-[112px] h-[112px] sm:w-[128px] sm:h-[128px]';
  const armBase = fullscreen
    ? 'bg-gradient-to-b from-slate-800/80 to-slate-950/90 backdrop-blur-xs border border-white/45 text-white shadow-[0_4px_0_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.28)]'
    : 'bg-gradient-to-b from-slate-600 via-slate-700 to-slate-900 hover:from-slate-500 hover:to-slate-800 border border-slate-400/70 text-white shadow-[0_4px_0_#0f172a,inset_0_2px_0_rgba(255,255,255,0.25)]';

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
            ? 'bg-black/30 border border-white/25'
            : 'bg-gradient-to-b from-slate-950 to-slate-800 border border-slate-700 shadow-[inset_0_4px_8px_rgba(0,0,0,0.7)]'
        }`}
      />
      <div
        aria-hidden="true"
        className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[34%] h-[34%] rounded-md ${
          fullscreen ? 'bg-slate-950/60 border border-white/25' : 'bg-gradient-to-b from-slate-700 to-slate-900 border border-slate-600'
        } flex items-center justify-center`}
      >
        <span className="w-3 h-3 rounded-full bg-black/50 border border-white/20 shadow-inner" />
      </div>

      <button
        type="button"
        aria-label={dpadLabels?.up || 'Arriba'}
        title={dpadLabels?.up || 'Arriba'}
        onPointerDown={handleDirDown('up')}
        onPointerUp={handleDirUp('up')}
        onPointerLeave={handleDirUp('up')}
        onPointerCancel={handleDirUp('up')}
        className={`absolute top-0 left-1/2 -translate-x-1/2 w-[36%] h-[38%] rounded-t-xl flex items-center justify-center cursor-pointer transition-all ${armBase} ${
          activeDir === 'up' ? armActive : ''
        }`}
      >
        <ChevronUp className="w-5 h-5 drop-shadow" />
      </button>

      <button
        type="button"
        aria-label={dpadLabels?.down || 'Abajo'}
        title={dpadLabels?.down || 'Abajo'}
        onPointerDown={handleDirDown('down')}
        onPointerUp={handleDirUp('down')}
        onPointerLeave={handleDirUp('down')}
        onPointerCancel={handleDirUp('down')}
        className={`absolute bottom-0 left-1/2 -translate-x-1/2 w-[36%] h-[38%] rounded-b-xl flex items-center justify-center cursor-pointer transition-all ${armBase} ${
          activeDir === 'down' ? armActive : ''
        }`}
      >
        <ChevronDown className="w-5 h-5 drop-shadow" />
      </button>

      <button
        type="button"
        aria-label={dpadLabels?.left || 'Izquierda'}
        title={dpadLabels?.left || 'Izquierda'}
        onPointerDown={handleDirDown('left')}
        onPointerUp={handleDirUp('left')}
        onPointerLeave={handleDirUp('left')}
        onPointerCancel={handleDirUp('left')}
        className={`absolute left-0 top-1/2 -translate-y-1/2 w-[38%] h-[36%] rounded-l-xl flex items-center justify-center cursor-pointer transition-all ${armBase} ${
          activeDir === 'left' ? armActive : ''
        }`}
      >
        <ChevronLeft className="w-5 h-5 drop-shadow" />
      </button>

      <button
        type="button"
        aria-label={dpadLabels?.right || 'Derecha'}
        title={dpadLabels?.right || 'Derecha'}
        onPointerDown={handleDirDown('right')}
        onPointerUp={handleDirUp('right')}
        onPointerLeave={handleDirUp('right')}
        onPointerCancel={handleDirUp('right')}
        className={`absolute right-0 top-1/2 -translate-y-1/2 w-[38%] h-[36%] rounded-r-xl flex items-center justify-center cursor-pointer transition-all ${armBase} ${
          activeDir === 'right' ? armActive : ''
        }`}
      >
        <ChevronRight className="w-5 h-5 drop-shadow" />
      </button>
    </div>
  );

  // Render up to 5 round 3D arcade buttons with A, B, X, Y, C badges
  const visibleActions = actions.slice(0, 5);
  const topRow = visibleActions.slice(0, 2);
  const bottomRow = visibleActions.slice(2, 5);

  const renderActionBtn = (btn: GamepadActionButton, idx: number) => {
    const palette = fullscreen ? DEFAULT_BTN_COLORS_FS : DEFAULT_BTN_COLORS;
    const colorCls = palette[idx % palette.length];
    const badge = btn.keyBadge || DEFAULT_KEY_BADGES[idx] || String(idx + 1);
    const isPressed = activeBtn === btn.id || btn.active;

    return (
      <div key={btn.id} className="relative flex flex-col items-center pt-2.5">
        {/* Elevated 3D key letter badge above button */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 z-10 px-1.5 min-w-[18px] h-[16px] rounded-full bg-slate-950/90 border border-white/50 text-[9px] font-black text-[#ffd62e] flex items-center justify-center shadow-[0_2px_4px_rgba(0,0,0,0.5)] leading-none"
        >
          {badge}
        </span>
        <button
          type="button"
          disabled={btn.disabled}
          aria-label={`${badge} - ${btn.label}`}
          title={`${badge}: ${btn.label}`}
          onPointerDown={handleBtnDown(btn)}
          onPointerUp={handleBtnUp(btn)}
          onPointerLeave={handleBtnUp(btn)}
          onPointerCancel={handleBtnUp(btn)}
          className={`relative select-none touch-none overflow-hidden ${
            compact
              ? 'w-[50px] h-[50px] text-[8.5px]'
              : 'w-[52px] h-[52px] sm:w-[62px] sm:h-[62px] text-[9px] sm:text-[10px]'
          } rounded-full border-2 font-display font-black uppercase leading-tight flex flex-col items-center justify-center gap-0.5 shadow-[0_5px_0_rgba(0,0,0,0.55),0_8px_16px_rgba(0,0,0,0.35),inset_0_3px_4px_rgba(255,255,255,0.45),inset_0_-4px_6px_rgba(0,0,0,0.3)] transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
            fullscreen ? 'backdrop-blur-xs' : ''
          } ${colorCls} ${
            isPressed
              ? 'translate-y-1 scale-95 ring-2 ring-white brightness-110 shadow-[0_1px_0_rgba(0,0,0,0.55),inset_0_2px_6px_rgba(0,0,0,0.35)]'
              : ''
          }`}
        >
          {/* Specular 3D dome highlight */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-2 top-1 h-2.5 rounded-full bg-white/35 blur-[1px]"
          />
          {btn.icon && <span className="relative shrink-0 leading-none drop-shadow">{btn.icon}</span>}
          <span className="relative truncate max-w-[92%] tracking-tight drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]">
            {btn.label}
          </span>
          {btn.sublabel && (
            <span className="relative text-[7.5px] font-bold opacity-90 leading-none">{btn.sublabel}</span>
          )}
        </button>
      </div>
    );
  };

  const renderStartPause = () => (
    <div className="flex flex-col items-center justify-center gap-1.5 select-none">
      {centerLabel && (
        <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full bg-black/50 border border-white/15 text-[9px] font-bold text-emerald-300 tabular-nums">
          {centerLabel}
        </span>
      )}
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={onStart}
          disabled={!onStart}
          className="px-2.5 py-1.5 rounded-full bg-gradient-to-b from-emerald-500 to-emerald-700 hover:from-emerald-400 border border-emerald-200/80 text-white text-[9px] font-black uppercase tracking-wider shadow-[0_3px_0_#064e3b,inset_0_1px_0_rgba(255,255,255,0.45)] active:translate-y-0.5 active:shadow-[0_1px_0_#064e3b] flex items-center gap-1 cursor-pointer disabled:opacity-60 disabled:cursor-default transition-all"
          title="Start"
        >
          <Play className="w-2.5 h-2.5 fill-current" />
          Start
        </button>
        <button
          type="button"
          onClick={onPause}
          disabled={!onPause}
          className={`px-2.5 py-1.5 rounded-full border text-[9px] font-black uppercase tracking-wider shadow-[0_3px_0_#1e293b,inset_0_1px_0_rgba(255,255,255,0.4)] active:translate-y-0.5 active:shadow-[0_1px_0_#1e293b] flex items-center gap-1 cursor-pointer disabled:opacity-60 disabled:cursor-default transition-all ${
            paused
              ? 'bg-gradient-to-b from-amber-300 to-amber-500 border-white text-slate-950 animate-pulse'
              : 'bg-gradient-to-b from-slate-500 to-slate-700 hover:from-slate-400 border-slate-300/80 text-white'
          }`}
          title="Pause"
        >
          <Pause className="w-2.5 h-2.5 fill-current" />
          Pause
        </button>
      </div>
    </div>
  );

  const renderButtonsCluster = () => (
    <div
      className="flex flex-col items-end justify-center gap-1 shrink-0 select-none touch-none"
      role="group"
      aria-label="Botones de acción A B X Y C"
    >
      {topRow.length > 0 && (
        <div className="flex items-center justify-end gap-1.5 sm:gap-2 pr-2 sm:pr-4">
          {topRow.map((btn, i) => renderActionBtn(btn, i))}
        </div>
      )}
      {bottomRow.length > 0 && (
        <div className="flex items-center justify-end gap-1.5 sm:gap-2">
          {bottomRow.map((btn, i) => renderActionBtn(btn, i + 2))}
        </div>
      )}
    </div>
  );

  if (fullscreen) {
    return (
      <div className="fixed inset-x-2 sm:inset-x-5 bottom-2 sm:bottom-3 z-[85] flex items-end justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto">{renderDpad()}</div>
        {(onStart || onPause) && (
          <div className="pointer-events-auto mb-2">{renderStartPause()}</div>
        )}
        <div className="pointer-events-auto">{renderButtonsCluster()}</div>
      </div>
    );
  }

  return (
    <div
      className="w-full rounded-[2rem] bg-gradient-to-b from-[#343c4a] via-[#1f2632] to-[#11161f] border-2 border-slate-500/80 shadow-[0_12px_28px_rgba(0,0,0,0.5),inset_0_2px_0_rgba(255,255,255,0.2)] px-2.5 py-2.5 sm:px-5 sm:py-3.5 flex items-center justify-between gap-1.5 sm:gap-3"
      aria-label="Control retro 3D"
    >
      {renderDpad()}
      {renderStartPause()}
      {renderButtonsCluster()}
    </div>
  );
};
