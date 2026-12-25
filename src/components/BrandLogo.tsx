import React, { useState } from 'react';
import { ASSETS } from '../constants/assets';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md' }) => {
  const [src, setSrc] = useState<string>(ASSETS.APP_LOGO);
  const dim =
    size === 'lg'
      ? 'w-72 h-72 sm:w-80 sm:h-80'
      : size === 'sm'
        ? 'w-12 h-12 sm:w-16 sm:h-16'
        : 'w-28 h-28 sm:w-36 sm:h-36';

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
        className="w-full h-full object-contain vv-logo-alive drop-shadow-[0_2px_10px_rgba(0,0,0,0.3)] dark:drop-shadow-[0_0_10px_rgba(255,255,255,0.22)]"
      />
    </div>
  );
};
