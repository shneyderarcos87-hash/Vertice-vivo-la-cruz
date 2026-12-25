import React, { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

export type DpadDirection = 'up' | 'down' | 'left' | 'right';

export interface GamepadActionButton {
  id: string;
  label: string;
  sublabel?: string;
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
  dpadLabels?: Partial<Record<DpadDirection, string>>;
  onDirectionPress?: (dir: DpadDirection) => void;
  onDirectionHoldStart?: (dir: DpadDirection) => void;
  onDirectionHoldEnd?: (dir: DpadDirection) => void;
  actions: GamepadActionButton[];
  compact?: boolean;
}

const DEFAULT_BTN_COLORS = [
  'bg-sky-500/85 hover:bg-sky-400 border-sky-200/80 text-white',
  'bg-[#16b84e]/90 hover:bg-[#1ed45b] border-emerald-200/80 text-white',
  'bg-amber-500/90 hover:bg-amber-400 border-amber-100/90 text-slate-950',
  'bg-orange-500/90 hover:bg-orange-400 border-orange-200/80 text-white',
  'bg-[#ffd62e]/95 hover:bg-[#ffe066] border-white text-slate-950',
];

const DEFAULT_BTN_COLORS_FS = [
  'bg-sky-500/45 hover:bg-sky-400/70 border-sky-200/60 text-white',
  'bg-[#16b84e]/45 hover:bg-[#16b84e]/75 border-emerald-200/60 text-white',
  'bg-amber-400/45 hover:bg-amber-400/75 border-amber-100/70 text-slate-950',
  'bg-orange-500/45 hover:bg-orange-500/75 border-orange-200/60 text-white',
  'bg-[#ffd62e]/50 hover:bg-[#ffd62e]/80 border-white/80 text-slate-950',
];

export const RetroGamepad: React.FC<RetroGamepadProps> = ({
  fullscreen = false,
  centerLabel,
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

  const dpadSize = compact ? 'w-[104px] h-[104px]' : 'w-[116px] h-[116px] sm:w-[132px] sm:h-[132px]';
  const armBase = fullscreen
    ? 'bg-slate-950/45 hover:bg-slate-900/65 backdrop-blur-xs border border-white/45 text-white shadow-lg'
    : 'bg-gradient-to-b from-slate-700 to-slate-900 hover:from-slate-600 hover:to-slate-800 border border-slate-500/70 text-white shadow-md';

  const armActive = 'scale-95 brightness-125 ring-2 ring-[#ffd62e]';

  const renderDpad = () => (
    <div
      className={`relative ${dpadSize} shrink-0 select-none touch-none`}
      role="group"
      aria-label="Cruceta direccional"
    >
      {/* Subtle circular pad well */}
      <div
        aria-hidden="true"
        className={`absolute inset-1.5 rounded-full ${
          fullscreen
            ? 'bg-black/25 border border-white/20'
            : 'bg-slate-950/60 border border-slate-700/80 shadow-inner'
        }`}
      />
      {/* Center dimple */}
      <div
        aria-hidden="true"
        className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[34%] h-[34%] rounded-md ${
          fullscreen ? 'bg-slate-950/50 border border-white/20' : 'bg-slate-800 border border-slate-700'
        } flex items-center justify-center`}
      >
        <span className="w-2.5 h-2.5 rounded-full bg-black/40 border border-white/15" />
      </div>

      {/* UP */}
      <button
        type="button"
        aria-label={dpadLabels?.up || 'Arriba'}
        title={dpadLabels?.up || 'Arriba'}
        onPointerDown={handleDirDown('up')}
        onPointerUp={handleDirUp('up')}
        onPointerLeave={handleDirUp('up')}
        onPointerCancel={handleDirUp('up')}
        className={`absolute top-0 left-1/2 -translate-x-1/2 w-[36%] h-[38%] rounded-t-xl flex items-center justify-center cursor-pointer transition-transform ${armBase} ${
          activeDir === 'up' ? armActive : ''
        }`}
      >
        <ChevronUp className="w-5 h-5" />
      </button>

      {/* DOWN */}
      <button
        type="button"
        aria-label={dpadLabels?.down || 'Abajo'}
        title={dpadLabels?.down || 'Abajo'}
        onPointerDown={handleDirDown('down')}
        onPointerUp={handleDirUp('down')}
        onPointerLeave={handleDirUp('down')}
        onPointerCancel={handleDirUp('down')}
        className={`absolute bottom-0 left-1/2 -translate-x-1/2 w-[36%] h-[38%] rounded-b-xl flex items-center justify-center cursor-pointer transition-transform ${armBase} ${
          activeDir === 'down' ? armActive : ''
        }`}
      >
        <ChevronDown className="w-5 h-5" />
      </button>

      {/* LEFT */}
      <button
        type="button"
        aria-label={dpadLabels?.left || 'Izquierda'}
        title={dpadLabels?.left || 'Izquierda'}
        onPointerDown={handleDirDown('left')}
        onPointerUp={handleDirUp('left')}
        onPointerLeave={handleDirUp('left')}
        onPointerCancel={handleDirUp('left')}
        className={`absolute left-0 top-1/2 -translate-y-1/2 w-[38%] h-[36%] rounded-l-xl flex items-center justify-center cursor-pointer transition-transform ${armBase} ${
          activeDir === 'left' ? armActive : ''
        }`}
      >
        <ChevronLeft className="w-5 h-5" />
      </button>

      {/* RIGHT */}
      <button
        type="button"
        aria-label={dpadLabels?.right || 'Derecha'}
        title={dpadLabels?.right || 'Derecha'}
        onPointerDown={handleDirDown('right')}
        onPointerUp={handleDirUp('right')}
        onPointerLeave={handleDirUp('right')}
        onPointerCancel={handleDirUp('right')}
        className={`absolute right-0 top-1/2 -translate-y-1/2 w-[38%] h-[36%] rounded-r-xl flex items-center justify-center cursor-pointer transition-transform ${armBase} ${
          activeDir === 'right' ? armActive : ''
        }`}
      >
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  );

  // Render up to 5 round arcade buttons cleanly in a staggered SNES-style cluster (top row 2, bottom row 3)
  const visibleActions = actions.slice(0, 5);
  const topRow = visibleActions.slice(0, 2);
  const bottomRow = visibleActions.slice(2, 5);

  const renderActionBtn = (btn: GamepadActionButton, idx: number) => {
    const palette = fullscreen ? DEFAULT_BTN_COLORS_FS : DEFAULT_BTN_COLORS;
    const colorCls = btn.colorClass || palette[idx % palette.length];
    const isPressed = activeBtn === btn.id || btn.active;

    return (
      <button
        key={btn.id}
        type="button"
        disabled={btn.disabled}
        aria-label={btn.label}
        title={btn.label}
        onPointerDown={handleBtnDown(btn)}
        onPointerUp={handleBtnUp(btn)}
        onPointerLeave={handleBtnUp(btn)}
        onPointerCancel={handleBtnUp(btn)}
        className={`relative select-none touch-none ${
          compact
            ? 'w-[54px] h-[54px] text-[9px]'
            : 'w-[56px] h-[56px] sm:w-[66px] sm:h-[66px] text-[9px] sm:text-[10px]'
        } rounded-full border-2 font-display font-black uppercase leading-tight flex flex-col items-center justify-center gap-0.5 shadow-[0_4px_0_rgba(0,0,0,0.45),0_6px_14px_rgba(0,0,0,0.3)] transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
          fullscreen ? 'backdrop-blur-xs' : ''
        } ${colorCls} ${isPressed ? 'translate-y-0.5 scale-95 ring-2 ring-white brightness-110' : ''}`}
      >
        {btn.icon && <span className="shrink-0 leading-none">{btn.icon}</span>}
        <span className="truncate max-w-[92%] tracking-tight">{btn.label}</span>
        {btn.sublabel && (
          <span className="text-[8px] font-bold opacity-85 leading-none">{btn.sublabel}</span>
        )}
      </button>
    );
  };

  const renderButtonsCluster = () => (
    <div
      className="flex flex-col items-end justify-center gap-1.5 sm:gap-2 shrink-0 select-none touch-none"
      role="group"
      aria-label="Botones de acción"
    >
      {topRow.length > 0 && (
        <div className="flex items-center justify-end gap-1.5 sm:gap-2 pr-3 sm:pr-4">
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
        <div className="pointer-events-auto">{renderButtonsCluster()}</div>
      </div>
    );
  }

  return (
    <div
      className="w-full rounded-[2rem] bg-gradient-to-b from-[#2b313b] via-[#1d222b] to-[#13171e] border-2 border-slate-600/70 shadow-[0_10px_28px_rgba(0,0,0,0.45),inset_0_2px_0_rgba(255,255,255,0.14)] px-3 py-3 sm:px-6 sm:py-4 flex items-center justify-between gap-2 sm:gap-4"
      aria-label="Control retro"
    >
      {renderDpad()}

      <div className="hidden md:flex flex-col items-center justify-center gap-1.5 text-center px-2 select-none">
        <span className="text-[10px] font-display font-black uppercase tracking-[0.2em] text-[#ffd62e]/85">
          Vértice Pad · 16-Bit
        </span>
        {centerLabel && (
          <span className="px-3 py-1 rounded-full bg-black/45 border border-white/15 text-[10px] font-bold text-emerald-300 tabular-nums">
            {centerLabel}
          </span>
        )}
        <div className="flex items-center gap-2 pt-0.5">
          <span className="w-7 h-2 rounded-full bg-slate-600/80 border border-white/15 -rotate-12" />
          <span className="w-7 h-2 rounded-full bg-slate-600/80 border border-white/15 -rotate-12" />
        </div>
      </div>

      {renderButtonsCluster()}
    </div>
  );
};
