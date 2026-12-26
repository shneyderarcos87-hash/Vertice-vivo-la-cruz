import React, { useState } from 'react';
import { ASSETS } from '../constants/assets';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  animated?: 'alive' | 'action';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', animated = 'alive' }) => {
  const [src, setSrc] = useState<string>(ASSETS.APP_LOGO);
  const dim =
    size === 'lg'
      ? 'w-80 h-80 sm:w-96 sm:h-96'
      : size === 'sm'
        ? 'w-16 h-16 sm:w-[86px] sm:h-[86px]'
        : 'w-32 h-32 sm:w-40 sm:h-40';
  const animClass = animated === 'action' ? 'vv-logo-splash-action' : 'vv-logo-alive';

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
        className={`w-full h-full object-contain ${animClass} drop-shadow-[0_3px_12px_rgba(0,0,0,0.35)] dark:drop-shadow-[0_0_12px_rgba(255,255,255,0.28)]`}
      />
    </div>
  );
};
