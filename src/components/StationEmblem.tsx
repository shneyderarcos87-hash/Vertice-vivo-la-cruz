import React, { useState } from 'react';
import { Disc3, Mic2, Mountain, Radio, Sparkles, Waves } from 'lucide-react';
import { getStationEmblemSpec } from '../constants/assets';
import { RadioStationItem } from '../types';

interface StationEmblemProps {
  station: RadioStationItem;
  size?: 'sm' | 'md' | 'lg';
  isPlaying?: boolean;
}

export const StationEmblem: React.FC<StationEmblemProps> = ({
  station,
  size = 'md',
  isPlaying = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const spec = getStationEmblemSpec(station);
  const sizeClass =
    size === 'sm'
      ? 'w-9 h-9 rounded-xl'
      : size === 'lg'
        ? 'w-14 h-14 rounded-2xl'
        : 'w-11 h-11 rounded-2xl';
  const iconClass = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-7 h-7' : 'w-5 h-5';

  const Icon =
    spec.kind === 'mic'
      ? Mic2
      : spec.kind === 'waves'
        ? Waves
        : spec.kind === 'mountain'
          ? Mountain
          : spec.kind === 'disc'
            ? Disc3
            : spec.kind === 'antenna'
              ? Radio
              : Sparkles;

  const showLogo = Boolean(station.logoUrl && !imgFailed);

  return (
    <div
      className={`relative ${sizeClass} bg-gradient-to-br ${spec.bgClass} text-white flex items-center justify-center shadow-sm shrink-0 border border-white/20 overflow-hidden`}
      title={station.name}
    >
      {showLogo ? (
        <img
          src={station.logoUrl}
          alt={station.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <Icon
          className={`${iconClass} ${isPlaying && spec.kind === 'disc' ? 'animate-spin' : ''}`}
          style={{ color: spec.accentHex }}
        />
      )}
      {isPlaying && (
        <span
          aria-hidden="true"
          className="absolute top-0.5 right-0.5 w-3 h-3 rounded-full bg-[#ef3340] border-2 border-white dark:border-[#161f27] animate-pulse"
        />
      )}
    </div>
  );
};
