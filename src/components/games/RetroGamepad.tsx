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
  /** When true, renders ONLY the transparent directional arrows (up, down, left, right) */
  dpadOnly?: boolean;
}

const DEFAULT_KEY_BADGES = ['A', 'B', 'X', 'Y', 'C'];

const TRANSPARENT_BTN_TINTS = [
  'bg-rose-500/15 hover:bg-rose-500/30 border-rose-200/45 text-white/95',
  'bg-amber-400/15 hover:bg-amber-400/30 border-amber-200/45 text-white/95',
  'bg-sky-400/15 hover:bg-sky-400/30 border-sky-200/45 text-white/95',
  'bg-emerald-400/15 hover:bg-emerald-400/30 border-emerald-200/45 text-white/95',
  'bg-violet-400/15 hover:bg-violet-400/30 border-violet-200/45 text-white/95',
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
  dpadOnly = false,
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

  const dpadSize = dpadOnly
    ? 'w-[120px] h-[120px] sm:w-[136px] sm:h-[136px]'
    : fullscreen || compact
      ? 'w-[84px] h-[84px] sm:w-[96px] sm:h-[96px]'
      : 'w-[86px] h-[86px] sm:w-[98px] sm:h-[98px]';

  const armBase =
    'bg-white/10 hover:bg-white/22 border border-white/35 text-white/95 backdrop-blur-[1px] shadow-[0_2px_10px_rgba(0,0,0,0.22)]';

  const armActive = 'translate-y-0.5 scale-95 bg-white/30 border-[#ffd62e]/85 ring-2 ring-[#ffd62e]/70';

  const renderDpad = () => (
    <div
      className={`relative ${dpadSize} shrink-0 select-none touch-none pointer-events-auto`}
      role="group"
      aria-label="Cruceta direccional"
    >
      <div
        aria-hidden="true"
        className="absolute inset-1 rounded-full bg-black/10 border border-white/15"
      />
      <div
        aria-hidden="true"
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[32%] h-[32%] rounded-md bg-white/5 border border-white/20 flex items-center justify-center"
      >
        <span className="w-2 h-2 rounded-full bg-white/25" />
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
        <ChevronUp className={`${dpadOnly ? 'w-6 h-6' : 'w-4 h-4'} drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]`} />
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
        <ChevronDown className={`${dpadOnly ? 'w-6 h-6' : 'w-4 h-4'} drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]`} />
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
        <ChevronLeft className={`${dpadOnly ? 'w-6 h-6' : 'w-4 h-4'} drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]`} />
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
        <ChevronRight className={`${dpadOnly ? 'w-6 h-6' : 'w-4 h-4'} drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]`} />
      </button>
    </div>
  );

  // Minimal transparent D-pad only mode (used by The Cross Matrix)
  if (dpadOnly) {
    return (
      <div
        className="pointer-events-none w-full bg-transparent px-4 pb-4 pt-1 flex items-end justify-start"
        aria-label="Control transparente direccional"
      >
        {renderDpad()}
      </div>
    );
  }

  // Render up to 5 transparent round arcade buttons
  const visibleActions = actions.slice(0, 5);
  const topRow = visibleActions.slice(0, 2);
  const bottomRow = visibleActions.slice(2, 5);

  const renderActionBtn = (btn: GamepadActionButton, idx: number) => {
    const colorCls = TRANSPARENT_BTN_TINTS[idx % TRANSPARENT_BTN_TINTS.length];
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
              ? 'w-[38px] h-[38px] sm:w-[44px] sm:h-[44px]'
              : 'w-[40px] h-[40px] sm:w-[46px] sm:h-[46px]'
          } rounded-full border backdrop-blur-[1px] font-display font-black uppercase leading-none flex items-center justify-center shadow-[0_2px_10px_rgba(0,0,0,0.22)] transition-all cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed ${colorCls} ${
            isPressed ? 'translate-y-0.5 scale-95 ring-2 ring-white/80 bg-white/30' : ''
          }`}
        >
          <span className="relative text-[15px] sm:text-[18px] font-black leading-none tracking-tight drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
            {badge}
          </span>
        </button>
        <span className="text-[7px] sm:text-[8px] font-bold leading-none text-white/85 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] max-w-[42px] sm:max-w-[50px] truncate text-center">
          {btn.label}
        </span>
      </div>
    );
  };

  const renderStartPause = () => (
    <div className="pointer-events-auto flex flex-col items-center justify-center gap-1 select-none min-w-0 shrink">
      {centerLabel && (
        <span className="inline-flex px-2 py-0.5 rounded-full bg-black/25 border border-white/20 text-[8px] sm:text-[9px] font-extrabold text-emerald-200 drop-shadow tabular-nums whitespace-nowrap max-w-[100px] sm:max-w-none truncate">
          {centerLabel}
        </span>
      )}
      <div className="flex items-center justify-center gap-1 flex-wrap">
        {onStart && (
          <button
            type="button"
            onClick={onStart}
            className="px-2 py-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-200/45 text-white text-[8px] font-black uppercase tracking-wide backdrop-blur-[1px] active:translate-y-0.5 flex items-center gap-0.5 cursor-pointer transition-all"
            title="Start / Play"
          >
            <Play className="w-2.5 h-2.5 fill-current" />
            <span>{paused ? 'Play' : 'Start'}</span>
          </button>
        )}
        {onPause && (
          <button
            type="button"
            onClick={onPause}
            className={`px-2 py-1 rounded-full border text-[8px] font-black uppercase tracking-wide backdrop-blur-[1px] active:translate-y-0.5 flex items-center gap-0.5 cursor-pointer transition-all ${
              paused
                ? 'bg-amber-400/35 border-amber-200/80 text-white animate-pulse'
                : 'bg-white/12 hover:bg-white/25 border-white/30 text-white'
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
        )}
      </div>
      <button
        type="button"
        onClick={() => setControlsVisible((v) => !v)}
        className="text-[7.5px] font-bold text-white/75 hover:text-white underline drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] cursor-pointer leading-none"
      >
        {controlsVisible ? 'Ocultar' : 'Controles'}
      </button>
    </div>
  );

  const renderButtonsCluster = () => (
    <div
      className="pointer-events-auto flex flex-col items-end justify-center gap-1 shrink-0 select-none touch-none max-w-full"
      role="group"
      aria-label="Botones de acción A B X Y C"
    >
      {topRow.length > 0 && (
        <div className="flex items-center justify-end gap-1.5 pr-2 sm:pr-3">
          {topRow.map((btn, i) => renderActionBtn(btn, i))}
        </div>
      )}
      {bottomRow.length > 0 && (
        <div className="flex items-center justify-end gap-1.5">
          {bottomRow.map((btn, i) => renderActionBtn(btn, i + 2))}
        </div>
      )}
    </div>
  );

  if (!controlsVisible) {
    return (
      <div
        className="pointer-events-none shrink-0 w-full flex items-center justify-center gap-2 px-2 py-1.5 bg-transparent"
        aria-label="Control transparente retro"
      >
        {onStart && (
          <button
            type="button"
            onClick={onStart}
            className="pointer-events-auto px-2.5 py-1 rounded-full bg-emerald-500/25 border border-emerald-200/45 text-white text-[9px] font-black uppercase inline-flex items-center gap-1 cursor-pointer backdrop-blur-[1px]"
          >
            <Play className="w-2.5 h-2.5 fill-current" /> Start
          </button>
        )}
        {onPause && (
          <button
            type="button"
            onClick={onPause}
            className="pointer-events-auto px-2.5 py-1 rounded-full bg-white/15 border border-white/30 text-white text-[9px] font-black uppercase inline-flex items-center gap-1 cursor-pointer backdrop-blur-[1px]"
          >
            <Pause className="w-2.5 h-2.5 fill-current" /> {paused ? 'Seguir' : 'Pause'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setControlsVisible(true)}
          className="pointer-events-auto px-3 py-1 rounded-full bg-amber-400/30 border border-amber-200/60 text-white text-[9px] font-black uppercase cursor-pointer backdrop-blur-[1px]"
        >
          Mostrar controles
        </button>
      </div>
    );
  }

  return (
    <div
      className="pointer-events-none shrink-0 w-full max-w-full overflow-visible bg-transparent border-0 shadow-none px-2.5 pb-2.5 pt-1 sm:px-5 sm:pb-3.5 flex items-end justify-between gap-2"
      aria-label="Control transparente retro"
    >
      {renderDpad()}
      {renderStartPause()}
      {renderButtonsCluster()}
    </div>
  );
};
