import React from 'react';
import { TrainingModeId } from '../types/game';

interface TitleScreenProps {
  onStartGame: (mode?: TrainingModeId) => void;
  onStart1v1Match?: () => void;
  onOpenHub: (initialTab: string) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartGame,
  onStart1v1Match,
  onOpenHub,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex flex-col justify-between p-6 md:p-12 pointer-events-none"
      style={{
        background:
          'linear-gradient(95deg, rgba(2, 6, 23, 0.90) 0%, rgba(2, 6, 23, 0.65) 34%, rgba(2, 6, 23, 0.08) 68%, rgba(2, 6, 23, 0.0) 100%)',
      }}
    >
      {/* Top Bar: Authentic Rocket League Season / Engine Header */}
      <div className="flex items-center justify-between w-full">
        <div className="flex items-center gap-3">
          <div className="h-5 w-1.5 bg-sky-400 -skew-x-12" />
          <span className="text-xs font-mono font-bold tracking-[0.22em] text-sky-300 uppercase">
            ROCKET WEB · PRO TRAINING SIMULATOR
          </span>
          <span className="text-slate-600" aria-hidden="true">
            |
          </span>
          <span className="text-xs font-mono text-amber-400 tracking-wider uppercase">
            120HZ PHYSICS ENGINE
          </span>
        </div>
      </div>

      {/* Left-Aligned Rocket League Iconic Vertical Angled Menu */}
      <div className="max-w-lg my-auto pointer-events-auto flex flex-col gap-6">
        {/* Bespoke Rocket League-Inspired Crest & Wordmark (Zero-Overlap Flex Lockup) */}
        <div className="flex items-center gap-4 drop-shadow-2xl">
          <svg
            viewBox="0 0 104 124"
            className="w-20 h-24 shrink-0"
            role="img"
            aria-label="ROCKET WEB Emblem"
          >
            <defs>
              <linearGradient id="rlBlueGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#1d4ed8" />
              </linearGradient>
              <linearGradient id="rlOrangeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fbbf24" />
                <stop offset="100%" stopColor="#ea580c" />
              </linearGradient>
            </defs>

            {/* Esports Shield Crest */}
            <polygon
              points="10,12 92,6 82,94 50,114 18,94"
              fill="url(#rlBlueGrad)"
              stroke="#e0f2fe"
              strokeWidth="2.5"
            />
            <polygon
              points="20,20 82,16 74,86 50,102 26,86"
              fill="#020617"
            />
            {/* Ball & Fennec Silhouette inside Shield */}
            <circle cx="52" cy="44" r="12" fill="#e2e8f0" />
            <circle cx="52" cy="44" r="5" fill="#38bdf8" />
            <path d="M28 74 L50 60 L74 64 L70 80 L26 80 Z" fill="url(#rlOrangeGrad)" />
            <circle cx="37" cy="80" r="5.5" fill="#f8fafc" />
            <circle cx="62" cy="80" r="5.5" fill="#f8fafc" />
          </svg>

          <div className="flex flex-col">
            <h1 className="flex items-baseline gap-2.5 font-display font-black italic text-6xl md:text-7xl tracking-wider uppercase leading-none whitespace-nowrap">
              <span className="text-slate-50">ROCKET</span>
              <span className="text-sky-400">WEB</span>
            </h1>

            {/* Blue / Orange Split Speed Stripe */}
            <div className="mt-2 flex items-center gap-2 w-full">
              <div className="h-1.5 flex-1 bg-gradient-to-r from-sky-400 to-blue-600 -skew-x-12" />
              <div className="h-1.5 flex-1 bg-gradient-to-r from-amber-400 to-orange-600 -skew-x-12" />
            </div>

            <div className="mt-2 text-[11px] font-mono font-bold tracking-[0.18em] text-slate-300 uppercase whitespace-nowrap">
              FREE PLAY · 1V1 DUEL · MECHANICS LAB
            </div>
          </div>
        </div>

        {/* Authentic Rocket League Angled Vertical Menu Stack */}
        <nav className="flex flex-col gap-2.5 w-80" aria-label="Menu Principal">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartGame('freeplay');
            }}
            className="group relative flex items-center justify-between px-6 py-4 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-slate-950 font-display font-extrabold italic text-2xl tracking-wider uppercase -skew-x-12 border-l-4 border-white shadow-xl transition-all hover:translate-x-2 cursor-pointer"
          >
            <span className="skew-x-12">JOUER · FREE PLAY</span>
            <span className="skew-x-12 text-xs font-mono font-bold bg-slate-950/20 px-2 py-0.5 rounded">
              [ENTER]
            </span>
          </button>

          {onStart1v1Match && (
            <button
              type="button"
              data-testid="start-1v1-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onStart1v1Match();
              }}
              className="group flex items-center justify-between px-6 py-3.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-display font-extrabold italic text-xl tracking-wider uppercase -skew-x-12 border-l-4 border-white shadow-xl transition-all hover:translate-x-2 cursor-pointer"
            >
              <span className="skew-x-12">1V1 VS PHONK-BOT</span>
              <span className="skew-x-12 text-xs font-mono font-bold bg-slate-950/20 px-2 py-0.5 rounded">
                DUEL IA
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenHub('modes');
            }}
            className="group flex items-center justify-between px-6 py-3.5 bg-slate-950/90 hover:bg-slate-900 text-slate-100 hover:text-amber-400 font-display font-bold italic text-xl tracking-wider uppercase -skew-x-12 border-l-4 border-amber-500 border-y border-r border-slate-800 shadow-lg transition-all hover:translate-x-2 cursor-pointer"
          >
            <span className="skew-x-12">ENTRAÎNEMENT &amp; PACKS</span>
            <span className="skew-x-12 text-xs font-mono text-slate-400">▸</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenHub('garage');
            }}
            className="group flex items-center justify-between px-6 py-3.5 bg-slate-950/90 hover:bg-slate-900 text-slate-200 hover:text-sky-400 font-display font-bold italic text-xl tracking-wider uppercase -skew-x-12 border-l-4 border-sky-500 border-y border-r border-slate-800 shadow-lg transition-all hover:translate-x-2 cursor-pointer"
          >
            <span className="skew-x-12">GARAGE</span>
            <span className="skew-x-12 text-xs font-mono text-slate-400">▸</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenHub('settings');
            }}
            className="group flex items-center justify-between px-6 py-3 bg-slate-950/85 hover:bg-slate-900 text-slate-300 hover:text-white font-display font-bold italic text-lg tracking-wider uppercase -skew-x-12 border-l-4 border-slate-500 border-y border-r border-slate-800 shadow-md transition-all hover:translate-x-2 cursor-pointer"
          >
            <span className="skew-x-12">PARAMÈTRES &amp; CAMÉRA</span>
            <span className="skew-x-12 text-xs font-mono text-slate-500">▸</span>
          </button>
        </nav>
      </div>

      {/* Bottom Rocket League Flat Controls Bar */}
      <div className="w-full flex items-center justify-between text-xs font-mono text-slate-300/90 tracking-wide">
        <div>
          <strong className="text-sky-400">WASD/FLÈCHES</strong> Conduire / Pitch ·{' '}
          <strong className="text-sky-400">ESPACE</strong> Saut / Flip ·{' '}
          <strong className="text-amber-400">SHIFT/B/CLIC-DROIT</strong> Boost ·{' '}
          <strong className="text-sky-400">C</strong> Drift ·{' '}
          <strong className="text-sky-400">Q/E</strong> Tonneau ·{' '}
          <strong className="text-amber-400">TAB/F</strong> Cam Ballon ·{' '}
          <strong className="text-emerald-400">G</strong> Balle Devant ·{' '}
          <strong className="text-sky-400">U</strong> Boost ∞ ·{' '}
          <strong className="text-slate-200">R</strong> Reset
        </div>
      </div>
    </div>
  );
};
