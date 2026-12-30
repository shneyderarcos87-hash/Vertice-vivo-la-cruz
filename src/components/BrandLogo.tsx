import React, { useState } from 'react';
import { ASSETS } from '../constants/assets';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'splash' | 'lg';
  animated?: 'alive' | 'action';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', animated = 'alive' }) => {
  const [src, setSrc] = useState<string>(ASSETS.APP_LOGO);
  const dim =
    size === 'lg'
      ? 'w-80 h-80 sm:w-[420px] sm:h-[420px]'
      : size === 'splash'
        ? 'w-[232px] h-[232px] sm:w-[298px] sm:h-[298px]'
        : size === 'sm'
          ? 'w-20 h-20 sm:w-[96px] sm:h-[96px]'
          : 'w-36 h-36 sm:w-44 sm:h-44';
  const animClass = animated === 'action' ? 'vv-logo-splash-action' : 'vv-logo-alive';

  const isTransparentBlend = animated === 'action' || size === 'splash';
  return (
    <div className={`${dim} bg-transparent flex items-center justify-center shrink-0`}>
      <img
        src={src}
        alt="Logo Vértice Vivo"
        referrerPolicy="no-referrer"
        onError={() => {
          if (src !== '/logo-preview.png') {
            setSrc('/logo-preview.png');
          }
        }}
        className={`w-full h-full object-contain scale-105 bg-transparent ${animClass} ${
          isTransparentBlend
            ? 'mix-blend-screen [mask-image:radial-gradient(circle,black_58%,transparent_94%)] [-webkit-mask-image:radial-gradient(circle,black_58%,transparent_94%)] drop-shadow-[0_6px_24px_rgba(22,184,78,0.35)]'
            : 'drop-shadow-[0_4px_14px_rgba(0,0,0,0.4)]'
        }`}
      />
    </div>
  );
};
