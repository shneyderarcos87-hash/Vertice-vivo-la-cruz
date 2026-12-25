import React, { useState } from 'react';
import { Camera, Trash2, UploadCloud } from 'lucide-react';
import { uploadMediaFile } from '../lib/media';

export const SIX_PHOTO_ANGLES = [
  'Frontal',
  'Atrás',
  'Arriba',
  'Abajo',
  'Izquierda',
  'Derecha',
] as const;

export type PhotoSlots = [string, string, string, string, string, string];

export const EMPTY_PHOTO_SLOTS: PhotoSlots = ['', '', '', '', '', ''];

export function packPhotoSlots(slots: PhotoSlots): {
  images: string[];
  imageLabels: string[];
} {
  const images: string[] = [];
  const imageLabels: string[] = [];
  slots.forEach((url, idx) => {
    if (url) {
      images.push(url);
      imageLabels.push(SIX_PHOTO_ANGLES[idx]);
    }
  });
  return { images, imageLabels };
}

interface SixPhotoUploaderProps {
  userId: string | null;
  slots: PhotoSlots;
  onChange: (next: PhotoSlots) => void;
  title?: string;
  compact?: boolean;
}

export const SixPhotoUploader: React.FC<SixPhotoUploaderProps> = ({
  userId,
  slots,
  onChange,
  title = 'Fotos desde los 6 ángulos (Frontal, Atrás, Arriba, Abajo, Izquierda y Derecha)',
  compact = false,
}) => {
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSlotUpload = async (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !userId) return;
    setUploadingIdx(idx);
    setErrorMsg(null);

    const { url, error } = await uploadMediaFile(file, 'posts', userId);
    setUploadingIdx(null);
    e.target.value = '';

    if (error) {
      setErrorMsg(`Error subiendo foto ${SIX_PHOTO_ANGLES[idx]}: ${error}`);
      return;
    }
    if (url) {
      const next: PhotoSlots = [...slots] as PhotoSlots;
      next[idx] = url;
      onChange(next);
    }
  };

  const handleClearSlot = (idx: number) => {
    const next: PhotoSlots = [...slots] as PhotoSlots;
    next[idx] = '';
    onChange(next);
  };

  const filledCount = slots.filter(Boolean).length;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          {title}
        </label>
        <span className="text-[11px] font-bold text-[#16b84e] tabular-nums">
          {filledCount} / 6 fotos
        </span>
      </div>

      {errorMsg && (
        <p className="text-xs text-amber-600 dark:text-amber-400">{errorMsg}</p>
      )}

      <div
        className={`grid ${
          compact ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-2 sm:grid-cols-3'
        } gap-2.5`}
      >
        {SIX_PHOTO_ANGLES.map((angle, idx) => {
          const url = slots[idx];
          const isBusy = uploadingIdx === idx;
          return (
            <div
              key={angle}
              className="relative rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 overflow-hidden"
            >
              {url ? (
                <div className={compact ? 'h-20' : 'h-28'}>
                  <img
                    src={url}
                    alt={`Vista ${angle}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-bold">
                    {angle}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleClearSlot(idx)}
                    aria-label={`Quitar foto ${angle}`}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/70 hover:bg-amber-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <label
                  className={`${
                    compact ? 'h-20' : 'h-28'
                  } flex flex-col items-center justify-center gap-1 p-2 text-center cursor-pointer hover:bg-emerald-50/60 dark:hover:bg-emerald-950/25 transition-colors`}
                >
                  {isBusy ? (
                    <UploadCloud className="w-5 h-5 animate-bounce text-[#16b84e]" />
                  ) : (
                    <Camera className="w-5 h-5 text-[#16b84e]" />
                  )}
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {angle}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {isBusy ? 'Subiendo...' : 'Subir foto'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={isBusy || !userId}
                    onChange={(e) => handleSlotUpload(idx, e)}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
