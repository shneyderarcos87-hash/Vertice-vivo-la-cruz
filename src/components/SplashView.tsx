import React from 'react';
import { ArrowRight, MapPin, Moon, Sun } from 'lucide-react';
import { ASSETS } from '../constants/assets';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface SplashViewProps {
  brandTitle?: string;
  subtitle: string;
  startLabel?: string;
  backgroundUrl?: string;
  darkMode: boolean;
  onToggleDark: () => void;
  onStart: () => void;
}

export const SplashView: React.FC<SplashViewProps> = ({
  brandTitle = 'Vértice Vivo',
  subtitle,
  startLabel = 'comenzar',
  backgroundUrl,
  darkMode,
  onToggleDark,
  onStart,
}) => {
  const isVideoBg = Boolean(
    backgroundUrl && /\.(mp4|webm|mov|m4v)(\?|$)/i.test(backgroundUrl)
  );

  return (
    <div className="relative min-h-screen w-full flex flex-col justify-between overflow-hidden bg-[#0a2917] text-white">
      {/* Background photo, GIF or video of La Cruz (pueblo) */}
      {isVideoBg && backgroundUrl ? (
        <video
          src={backgroundUrl}
          autoPlay
          muted
          loop
          playsInline
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      ) : (
        <img
          src={backgroundUrl || ASSETS.PUEBLO_BG}
          alt="Panorámica de La Cruz, Nariño"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      )}
      {/* Sleek dark obsidian-emerald scrim so transparent logo blends seamlessly */}
      <div
        className="absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(6,24,14,0.82)_0%,rgba(4,8,10,0.94)_62%,rgba(2,14,8,0.98)_100%)]"
        aria-hidden="true"
      />

      {/* Top row */}
      <header className="relative z-10 flex items-center justify-between px-5 pt-5 max-w-5xl mx-auto w-full">
        <div className="flex items-center gap-2 text-sm font-medium text-emerald-100">
          <MapPin className="w-4 h-4 text-[#ffd62e] shrink-0" />
          <span>La Cruz, Nariño · Colombia</span>
        </div>
        <button
          type="button"
          onClick={onToggleDark}
          aria-label={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-black/35 hover:bg-black/50 backdrop-blur-md border border-white/20 text-white transition-colors cursor-pointer"
        >
          {darkMode ? <Sun className="w-5 h-5 text-[#ffd62e]" /> : <Moon className="w-5 h-5" />}
        </button>
      </header>

      {/* Center focal identity */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-4 text-center max-w-xl mx-auto w-full">
        <BrandLogo size="splash" animated="action" />
        <h1 className="mt-3 font-display text-4xl sm:text-6xl font-black tracking-tight text-balance">
          {!brandTitle ||
          brandTitle.trim().toLowerCase() === 'vértice vivo' ||
          brandTitle.trim().toLowerCase() === 'vertice vivo' ? (
            <>
              <span className="vv-brand-outlined">Vértice</span>{' '}
              <span className="vv-brand-outlined-vivo uppercase tracking-wider">Vivo</span>
            </>
          ) : (
            <span className="vv-brand-outlined">{brandTitle}</span>
          )}
        </h1>
        <p className="mt-1.5 text-base sm:text-lg font-semibold tracking-wide text-[#ffd62e]">
          Conecta · Compra · Mueve · Crece
        </p>
        <p className="mt-3 text-base sm:text-xl italic font-medium text-white/95 max-w-md text-balance">
          “{subtitle}”
        </p>
      </main>

      {/* Bottom Thumb-Zone Action: strictly Comenzar */}
      <footer className="relative z-10 px-5 pb-8 pt-4 max-w-md mx-auto w-full flex flex-col gap-3">
        <button
          type="button"
          onClick={onStart}
          className="w-full min-h-[54px] px-6 py-3.5 rounded-2xl bg-[#16b84e] hover:bg-[#13a043] active:scale-[0.99] text-white font-display font-bold text-lg shadow-lg shadow-black/30 flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <span>{startLabel}</span>
          <ArrowRight className="w-5 h-5" />
        </button>

        <div className="flex justify-center">
          <PWAInstallButton variant="hero" />
        </div>

        <p className="text-center text-xs text-emerald-100/80 mt-1">
          Plataforma comunitaria de comercio, servicios y territorio
        </p>
      </footer>
    </div>
  );
};
