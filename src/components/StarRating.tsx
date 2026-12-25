import React from 'react';
import { Star } from 'lucide-react';

interface StarRatingDisplayProps {
  average: number;
  count: number;
  size?: 'sm' | 'md';
}

export const StarRatingDisplay: React.FC<StarRatingDisplayProps> = ({
  average,
  count,
  size = 'sm',
}) => {
  const iconCls = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const rounded = Math.round(average * 10) / 10;

  if (count === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500">
        <Star className={iconCls} />
        <span>Sin reseñas</span>
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-[#ffd62e] tabular-nums"
      title={`${rounded} de 5 estrellas (${count} valoraciones)`}
    >
      <Star className={`${iconCls} fill-[#ffd62e] text-[#ffd62e]`} />
      <span>{rounded.toFixed(1)}</span>
      <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
        ({count})
      </span>
    </span>
  );
};

interface StarRatingPickerProps {
  value: number;
  onChange: (stars: number) => void;
  label?: string;
}

export const StarRatingPicker: React.FC<StarRatingPickerProps> = ({
  value,
  onChange,
  label = 'Tu calificación:',
}) => {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</span>
      <div className="flex items-center gap-1" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((star) => {
          const active = star <= value;
          return (
            <button
              key={star}
              type="button"
              onClick={() => onChange(star)}
              aria-label={`${star} estrella${star === 1 ? '' : 's'}`}
              aria-checked={value === star}
              className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors cursor-pointer"
            >
              <Star
                className={`w-5 h-5 transition-colors ${
                  active
                    ? 'fill-[#ffd62e] text-[#ffd62e]'
                    : 'text-slate-300 dark:text-slate-600'
                }`}
              />
            </button>
          );
        })}
      </div>
      {value > 0 && (
        <span className="text-xs font-bold text-amber-600 dark:text-[#ffd62e] tabular-nums">
          {value}/5
        </span>
      )}
    </div>
  );
};
