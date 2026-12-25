import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';

interface HelpTipProps {
  title: string;
  text: string;
  side?: 'top' | 'bottom';
  className?: string;
}

/**
 * Interactive contextual help icon.
 * Opens automatically after hovering briefly (~420ms) on desktop,
 * or immediately when tapped/clicked on mobile.
 */
export const HelpTip: React.FC<HelpTipProps> = ({
  title,
  text,
  side = 'top',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const hoverTimerRef = useRef<number | null>(null);
  const wrapRef = useRef<HTMLSpanElement | null>(null);

  const clearTimer = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  useEffect(() => () => clearTimer(), []);

  return (
    <span
      ref={wrapRef}
      className={`relative inline-flex items-center ${className}`}
      onMouseEnter={() => {
        clearTimer();
        hoverTimerRef.current = window.setTimeout(() => setOpen(true), 420);
      }}
      onMouseLeave={() => {
        clearTimer();
        setOpen(false);
      }}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          clearTimer();
          setOpen((v) => !v);
        }}
        aria-label={`Ayuda: ${title}`}
        className="w-5 h-5 rounded-full bg-slate-200/80 dark:bg-slate-700/80 hover:bg-[#16b84e] hover:text-white text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {open && (
        <span
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          className={`absolute left-1/2 -translate-x-1/2 ${
            side === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2'
          } z-50 w-56 sm:w-64 rounded-2xl bg-slate-950 text-white border border-[#16b84e]/60 p-3 shadow-2xl text-left pointer-events-auto`}
        >
          <span className="flex items-start justify-between gap-2 mb-1">
            <span className="font-display font-bold text-xs text-[#ffd62e]">{title}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
              }}
              aria-label="Cerrar ayuda"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </span>
          <span className="block text-[11px] leading-relaxed text-slate-200 font-normal">
            {text}
          </span>
        </span>
      )}
    </span>
  );
};
