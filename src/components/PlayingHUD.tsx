import React, { useState } from 'react';
import {
  BotCarState,
  GameplaySettings,
  LandingQuality,
  TrainingModeId,
  TrainingPack,
  TrainingSituation,
  TutorialLesson,
} from '../types/game';

export interface GoalCelebrationTelemetry {
  speedKmh: number;
  distanceMeters: number;
  shotTypeLabel: string;
  isNewRecord: boolean;
  fastestGoalKmh: number;
  scoringTeam: 'blue' | 'orange';
}

export interface LiveInputTelemetry {
  throttle: number;
  steer: number;
  pitch: number;
  jump: boolean;
  boost: boolean;
  powerslide: boolean;
  airRoll: boolean;
}

export interface TickerItem {
  id: number;
  label: string;
  accent: 'sky' | 'amber' | 'emerald' | 'fuchsia' | 'rose';
}

export interface LiveTelemetry {
  speedKmh: number;
  ballSpeedKmh: number;
  boost: number;
  isSupersonic: boolean;
  ballCam: boolean;
  freeCamOffsetActive: boolean;
  onGround: boolean;
  surfaceType: string;
  canDodge: boolean;
  hasFlipReset: boolean;
  dribbleTime: number;
  isDribbling: boolean;
  lastTouchSpeed: number;
  lastTouchType: string;
  lastLandingQuality: LandingQuality;
  lastLandingScore: number;
  shotTimer: number;
  timeRemaining: number | null;
  streak: number;
  blueScore: number;
  orangeScore: number;
  sessionGoals: number;
  sessionShots: number;
  liveInputs: LiveInputTelemetry;
}

interface PlayingHUDProps {
  telemetry: LiveTelemetry;
  goalCelebration: GoalCelebrationTelemetry | null;
  tickerFeed: TickerItem[];
  activeMode: TrainingModeId;
  activePack: TrainingPack | null;
  activeSituation: TrainingSituation;
  situationIndex: number;
  totalSituations: number;
  activeTutorial: TutorialLesson | null;
  tutorialStepIndex: number;
  bannerMessage: string | null;
  isMuted: boolean;
  unlimitedBoost: boolean;
  isNightMode?: boolean;
  targetsEnabled: boolean;
  ghostEnabled: boolean;
  gameSpeed: number;
  gameplaySettings?: GameplaySettings;
  onUpdateGameplaySetting?: <K extends keyof GameplaySettings>(
    key: K,
    value: GameplaySettings[K]
  ) => void;
  botState: BotCarState;
  onQuickAction: (action: string) => void;
  onSetCameraMode: (ballCam: boolean) => void;
  onResetFreeCamView: () => void;
  onToggleMute: () => void;
  onOpenHub: (tab?: string) => void;
  onOpenReplay: () => void;
  onPrevSituation: () => void;
  onNextSituation: () => void;
  onResetSituation: () => void;
}

const MODE_LABELS: Record<TrainingModeId, string> = {
  freeplay: 'FREEPLAY',
  shots: 'SHOT TRAINING',
  aerial: 'AERIAL TRAINING',
  wall: 'WALL TRAINING',
  dribbling: 'DRIBBLING',
  recovery: 'RECOVERY',
  boost: 'BOOST ROUTES',
  mechanics: 'MECHANICS LAB',
  tutorials: 'TUTORIAL',
  custom_pack: 'TRAINING PACK',
};

function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const TOTAL_BOOST_SEGMENTS = 28;
const BOOST_SEGMENTS = Array.from({ length: TOTAL_BOOST_SEGMENTS }, (_, i) => {
  const frac = i / (TOTAL_BOOST_SEGMENTS - 1);
  // Sweep 255 degrees from bottom-left (142 deg) clockwise to bottom-right (37 deg)
  const angleDeg = 142 + frac * 255;
  const angleRad = (angleDeg * Math.PI) / 180;
  const rInner = 40;
  const rOuter = 54;
  const x1 = 64 + Math.cos(angleRad) * rInner;
  const y1 = 64 + Math.sin(angleRad) * rInner;
  const x2 = 64 + Math.cos(angleRad) * rOuter;
  const y2 = 64 + Math.sin(angleRad) * rOuter;
  // Color gradient from deep orange (#ea580c) -> amber (#f59e0b) -> bright gold (#facc15)
  const color =
    frac < 0.32 ? '#ea580c' : frac < 0.68 ? '#f59e0b' : '#facc15';
  return { i, x1, y1, x2, y2, color, threshold: (i / TOTAL_BOOST_SEGMENTS) * 100 };
});

export const PlayingHUD: React.FC<PlayingHUDProps> = ({
  telemetry,
  goalCelebration,
  tickerFeed,
  activeMode,
  activePack,
  activeSituation,
  situationIndex,
  totalSituations,
  activeTutorial,
  tutorialStepIndex,
  bannerMessage,
  isMuted,
  unlimitedBoost,
  isNightMode = true,
  targetsEnabled,
  ghostEnabled,
  gameSpeed,
  gameplaySettings,
  onUpdateGameplaySetting,
  botState,
  onQuickAction,
  onSetCameraMode,
  onResetFreeCamView,
  onToggleMute,
  onOpenHub,
  onOpenReplay,
  onPrevSituation,
  onNextSituation,
  onResetSituation,
}) => {
  const [tuningOpen, setTuningOpen] = useState(false);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'KeyH') {
        setTuningOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const boostInt = Math.round(telemetry.boost);

  const currentTutorialStep =
    activeMode === 'tutorials' && activeTutorial
      ? activeTutorial.steps[tutorialStepIndex] || activeTutorial.steps[0]
      : null;

  const tickerAccentClasses: Record<TickerItem['accent'], string> = {
    sky: 'border-l-sky-400 text-sky-300',
    amber: 'border-l-amber-400 text-amber-300',
    emerald: 'border-l-emerald-400 text-emerald-300',
    fuchsia: 'border-l-fuchsia-400 text-fuchsia-300',
    rose: 'border-l-rose-400 text-rose-300',
  };

  const showDashesForScore =
    activeMode === 'freeplay' &&
    !botState.active &&
    telemetry.blueScore === 0 &&
    telemetry.orangeScore === 0;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3.5 md:p-4">
      {/* TOP BAR: Exact Phonk League / Utopia Colosseum Layout */}
      <div className="grid grid-cols-3 items-start w-full gap-2">
        {/* TOP-LEFT: RESET [R] | BALL [G] | INF BOOST [U] + Live Flip Reset / Air Dribble Readout */}
        <div className="flex flex-col items-start gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Reset Shot [R]"
              title="Reset [R]"
              onClick={(e) => {
                e.currentTarget.blur();
                onResetSituation();
              }}
              className="h-8 px-3 bg-slate-950/90 hover:bg-slate-800 border border-slate-700/90 -skew-x-12 text-slate-100 text-[11px] font-mono font-bold tracking-wider uppercase cursor-pointer transition-colors shadow-md"
            >
              <span className="skew-x-12 inline-block">RESET [R]</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Place Ball in Front [G]"
              title="Ball in Front [G]"
              onClick={(e) => {
                e.currentTarget.blur();
                onQuickAction('ball_front');
              }}
              className="h-8 px-3 bg-slate-950/90 hover:bg-slate-800 border border-amber-500/80 -skew-x-12 text-amber-400 text-[11px] font-mono font-bold tracking-wider uppercase cursor-pointer transition-colors shadow-md"
            >
              <span className="skew-x-12 inline-block">BALL [G]</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Infinite Boost [U]"
              title="Infinite Boost [U]"
              onClick={(e) => {
                e.currentTarget.blur();
                onQuickAction('toggle_unlimited_boost');
              }}
              className={`h-8 px-3 -skew-x-12 text-[11px] font-mono font-bold tracking-wider uppercase cursor-pointer transition-colors shadow-md border ${
                unlimitedBoost
                  ? 'bg-cyan-950/90 border-cyan-400 text-cyan-300'
                  : 'bg-slate-950/90 hover:bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              <span className="skew-x-12 inline-block">INF BOOST [U]</span>
            </button>
          </div>

          {/* Subtle Flip Reset / Air Dribble / Touch Indicator */}
          {(telemetry.hasFlipReset ||
            telemetry.isDribbling ||
            telemetry.lastTouchSpeed > 0) && (
            <div className="flex items-center gap-2 px-3 py-1 bg-slate-950/85 border border-slate-800 -skew-x-12 text-[11px] font-mono shadow-md">
              <div className="skew-x-12 flex items-center gap-2">
                {telemetry.hasFlipReset && (
                  <span className="text-fuchsia-300 font-bold tracking-wider uppercase animate-pulse">
                    ★ FLIP RESET READY
                  </span>
                )}
                {telemetry.isDribbling && (
                  <span className="text-amber-400 font-bold tabular-nums">
                    AIR/DRIBBLE {telemetry.dribbleTime.toFixed(1)}s
                  </span>
                )}
                {telemetry.lastTouchSpeed > 0 && (
                  <span className="text-slate-300 tabular-nums">
                    TOUCH <strong className="text-cyan-300">{telemetry.lastTouchSpeed} KM/H</strong>
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* TOP-CENTER: PHONK LEAGUE TRAPEZOID SCOREBOARD (BLUE -- | FREEPLAY | -- ORANGE) + BALL CAM [C / F] */}
        <div className="flex flex-col items-center">
          <div className="flex items-stretch shadow-2xl">
            {/* BLUE TEAM WING */}
            <div className="flex items-center gap-3 px-4 py-1.5 bg-slate-950/90 border border-r-0 border-cyan-500/70 -skew-x-12">
              <span className="skew-x-12 text-[11px] font-mono font-bold tracking-widest uppercase text-cyan-400">
                BLUE
              </span>
              <span
                data-testid="blue-score"
                className="skew-x-12 text-lg font-display font-black tracking-wider tabular-nums leading-none text-white"
              >
                {showDashesForScore ? '--' : telemetry.blueScore}
              </span>
            </div>

            {/* CENTRAL MODE / TIMER BOX */}
            <div className="px-5 py-1.5 bg-slate-950/95 border-y border-slate-700/90 -skew-x-12 flex items-center justify-center min-w-[116px]">
              <span className="skew-x-12 text-xs md:text-sm font-mono font-bold tracking-[0.2em] uppercase text-cyan-300">
                {telemetry.timeRemaining !== null
                  ? formatClock(Math.ceil(telemetry.timeRemaining))
                  : activePack
                  ? activePack.title.slice(0, 12)
                  : MODE_LABELS[activeMode]}
              </span>
            </div>

            {/* ORANGE TEAM WING */}
            <div className="flex items-center gap-3 px-4 py-1.5 bg-slate-950/90 border border-l-0 border-orange-500/70 -skew-x-12">
              <span
                data-testid="orange-score"
                className="skew-x-12 text-lg font-display font-black tracking-wider tabular-nums leading-none text-white"
              >
                {showDashesForScore ? '--' : telemetry.orangeScore}
              </span>
              <span className="skew-x-12 text-[11px] font-mono font-bold tracking-widest uppercase text-orange-400">
                ORANGE
              </span>
            </div>
          </div>

          {/* BALL CAM [C / F] PILL DIRECTLY UNDER SCOREBOARD */}
          <div className="mt-1.5 flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              data-testid="cam-mode-ball"
              onClick={(e) => {
                e.currentTarget.blur();
                onSetCameraMode(!telemetry.ballCam);
              }}
              className={`h-7 px-3.5 -skew-x-12 border text-[11px] font-mono font-bold tracking-wider uppercase cursor-pointer transition-colors shadow-md ${
                telemetry.ballCam
                  ? 'bg-slate-950/90 border-cyan-500/80 text-cyan-300 hover:bg-slate-900'
                  : 'bg-amber-950/90 border-amber-400 text-amber-300 hover:bg-amber-900/80'
              }`}
            >
              <span className="skew-x-12 inline-block">
                {telemetry.ballCam ? 'BALL CAM [C / F]' : 'CAM LIBRE [C / F]'}
              </span>
            </button>

            {/* Preserve dedicated cam-mode-free testid button for automated camera tests */}
            <button
              type="button"
              tabIndex={-1}
              data-testid="cam-mode-free"
              onClick={(e) => {
                e.currentTarget.blur();
                onSetCameraMode(false);
              }}
              className="sr-only"
            >
              CAM LIBRE
            </button>

            {!telemetry.ballCam && (
              <button
                type="button"
                tabIndex={-1}
                title="Réinitialiser l'angle de la Caméra Libre [Y]"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onResetFreeCamView();
                }}
                className="h-7 px-2.5 bg-slate-950/90 hover:bg-slate-800 border border-amber-500/60 -skew-x-12 text-[10px] font-mono text-amber-300 cursor-pointer"
              >
                <span className="skew-x-12 inline-block">[Y] Centrer</span>
              </button>
            )}
          </div>

          {/* Drill / Tutorial instruction strip when outside default Freeplay */}
          {(activeMode !== 'freeplay' || currentTutorialStep || telemetry.streak > 0) && (
            <div className="mt-1 px-3 py-0.5 bg-slate-950/80 border border-slate-800/80 -skew-x-12 text-[10px] text-slate-300 max-w-md truncate">
              <div className="skew-x-12 flex items-center gap-2">
                <span className="font-mono text-amber-400 font-bold">
                  {situationIndex + 1}/{Math.max(1, totalSituations)}
                </span>
                <span className="text-slate-600">|</span>
                <span className="truncate">
                  {currentTutorialStep
                    ? `${currentTutorialStep.controlsHint}: ${currentTutorialStep.instruction}`
                    : activeSituation.name}
                </span>
                {telemetry.streak > 0 && (
                  <>
                    <span className="text-slate-600">|</span>
                    <span className="font-mono text-emerald-400 font-bold">
                      {telemetry.streak}x STREAK
                    </span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* TOP-RIGHT: NUIT [N] | TUNING [H] | AUDIO [M] | MENU [ESC] */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex flex-wrap items-center justify-end gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Toggle Night or Day Stadium [N]"
              title="Mode Nuit / Jour [N]"
              onClick={(e) => {
                e.currentTarget.blur();
                onQuickAction('toggle_night');
              }}
              className={`h-8 px-3 -skew-x-12 border text-[11px] font-mono font-bold tracking-wider uppercase cursor-pointer transition-colors shadow-md ${
                isNightMode
                  ? 'bg-indigo-950/90 border-indigo-400/80 text-indigo-200 hover:bg-indigo-900/80'
                  : 'bg-amber-950/90 border-amber-400/80 text-amber-200 hover:bg-amber-900/80'
              }`}
            >
              <span className="skew-x-12 inline-block">
                {isNightMode ? 'NUIT [N]' : 'JOUR [N]'}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="toggle-physics-tuning-btn"
              aria-label="Toggle Physics Tuning & Mechanics Dock [H]"
              title="Tuning & Mechanics [H]"
              onClick={(e) => {
                e.currentTarget.blur();
                setTuningOpen((prev) => !prev);
              }}
              className={`h-8 px-3 -skew-x-12 border text-[11px] font-mono font-bold tracking-wider uppercase cursor-pointer transition-colors shadow-md ${
                tuningOpen
                  ? 'bg-cyan-950/90 border-cyan-400 text-cyan-300'
                  : 'bg-slate-950/90 hover:bg-slate-800 border-slate-700/90 text-slate-200'
              }`}
            >
              <span className="skew-x-12 inline-block">TUNING [H]</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={isMuted ? 'Unmute Audio [M]' : 'Mute Audio [M]'}
              title="Audio [M]"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className={`h-8 px-3 -skew-x-12 border text-[11px] font-mono font-bold tracking-wider uppercase cursor-pointer transition-colors shadow-md ${
                isMuted
                  ? 'bg-rose-950/90 border-rose-500/70 text-rose-300'
                  : 'bg-slate-950/90 hover:bg-slate-800 border-slate-700/90 text-slate-200'
              }`}
            >
              <span className="skew-x-12 inline-block">AUDIO [M]</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Open Training Hub and Menu [Esc]"
              title="Menu [Esc]"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenHub('modes');
              }}
              className="h-8 px-3 bg-slate-950/90 hover:bg-slate-800 border border-slate-700/90 -skew-x-12 text-slate-200 text-[11px] font-mono font-bold tracking-wider uppercase cursor-pointer transition-colors shadow-md"
            >
              <span className="skew-x-12 inline-block">MENU [ESC]</span>
            </button>
          </div>

          {/* Rocket League Live Top-Right Match / Mechanic Event Ticker */}
          {tickerFeed.length > 0 && (
            <div className="flex flex-col items-end gap-1 mt-1">
              {tickerFeed.slice(0, 3).map((item) => (
                <div
                  key={item.id}
                  className={`px-3 py-1 bg-slate-950/85 border border-slate-800/80 border-l-4 -skew-x-12 text-xs font-display font-bold italic tracking-wider uppercase shadow-md ${tickerAccentClasses[item.accent]}`}
                >
                  <span className="skew-x-12 inline-block">{item.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* CENTER: AUTHENTIC ROCKET LEAGUE EXPLOSIVE GOAL SCORED + KM/H TELEMETRY BANNER */}
      {goalCelebration ? (
        <div
          data-testid="goal-speed-overlay"
          className="mx-auto my-auto flex flex-col items-center pointer-events-none"
        >
          <div
            className={`px-12 py-2.5 -skew-x-12 border-y-2 shadow-2xl ${
              goalCelebration.scoringTeam === 'blue'
                ? 'bg-gradient-to-r from-blue-800/95 via-sky-500/95 to-blue-800/95 border-sky-200'
                : 'bg-gradient-to-r from-orange-700/95 via-amber-500/95 to-orange-700/95 border-amber-200'
            }`}
          >
            <div className="skew-x-12 text-5xl md:text-6xl font-display font-black italic tracking-widest uppercase text-white drop-shadow-lg">
              BUT ! · GOAL !
            </div>
          </div>

          <div className="mt-2 px-9 py-4 bg-slate-950/95 border-2 border-sky-400/80 -skew-x-12 shadow-2xl flex items-center gap-6">
            <div className="skew-x-12 flex items-baseline gap-2">
              <span
                data-testid="goal-speed-kmh-value"
                className="text-6xl md:text-7xl font-display font-black italic tabular-nums leading-none text-amber-400"
              >
                {goalCelebration.speedKmh}
              </span>
              <span className="text-2xl font-display font-extrabold italic uppercase text-sky-300">
                KM/H
              </span>
            </div>

            <div className="h-12 w-px bg-slate-700" />

            <div className="skew-x-12 flex flex-col items-start gap-1 text-left">
              <div className="flex items-center gap-2">
                <span className="text-sm font-display font-extrabold italic tracking-wider uppercase text-white">
                  {goalCelebration.shotTypeLabel}
                </span>
                {goalCelebration.isNewRecord && (
                  <span className="px-2 py-0.5 bg-amber-500 text-slate-950 text-[10px] font-mono font-bold uppercase">
                    NEW RECORD!
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 text-xs font-mono text-slate-300 tabular-nums">
                <span>
                  DISTANCE: <strong className="text-amber-400">{goalCelebration.distanceMeters}M</strong>
                </span>
                <span>·</span>
                <span>
                  RECORD: <strong className="text-sky-300">{goalCelebration.fastestGoalKmh} KM/H</strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        bannerMessage && (
          <div className="mx-auto my-auto px-8 py-3 bg-slate-950/90 border-y-2 border-amber-400 -skew-x-12 shadow-2xl text-center">
            <div className="skew-x-12 text-3xl md:text-4xl font-display font-black italic tracking-wider uppercase text-amber-400">
              {bannerMessage}
            </div>
          </div>
        )
      )}

      {/* BOTTOM ROW: Collapsible Tuning & Mechanics Drawer [H] + Bottom-Right Segmented 100 Boost Dial & 0 KM/H */}
      <div className="flex items-end justify-between w-full gap-4 mt-auto">
        {/* Left Spacer / Optional Quick Mechanics & Physics Tuning Drawer when TUNING [H] is open */}
        <div className="flex flex-col items-start gap-2 pointer-events-auto">
          {tuningOpen && (
            <div
              data-testid="live-physics-tuning-panel"
              className="w-80 md:w-96 p-3.5 bg-slate-950/95 border border-cyan-500/70 shadow-2xl text-xs font-mono text-slate-200 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                <span className="font-display font-extrabold italic text-sm tracking-wider uppercase text-cyan-400">
                  ⚙ TUNING & AIR DRIBBLE LAB [H]
                </span>
                <button
                  type="button"
                  onClick={() => setTuningOpen(false)}
                  className="text-slate-400 hover:text-white px-1.5 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {gameplaySettings && onUpdateGameplaySetting && (
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-slate-300">Rebond Balle</span>
                      <span className="text-amber-400 font-bold tabular-nums">
                        {gameplaySettings.ballBounciness.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={1.5}
                      step={0.05}
                      value={gameplaySettings.ballBounciness}
                      onChange={(e) =>
                        onUpdateGameplaySetting('ballBounciness', parseFloat(e.target.value))
                      }
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-slate-300">Gravité</span>
                      <span className="text-amber-400 font-bold tabular-nums">
                        {gameplaySettings.gravityMultiplier.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={1.5}
                      step={0.05}
                      value={gameplaySettings.gravityMultiplier}
                      onChange={(e) =>
                        onUpdateGameplaySetting('gravityMultiplier', parseFloat(e.target.value))
                      }
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-slate-300">Direction (Steer)</span>
                      <span className="text-cyan-400 font-bold tabular-nums">
                        {gameplaySettings.steeringSensitivity.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.8}
                      max={2.2}
                      step={0.05}
                      value={gameplaySettings.steeringSensitivity}
                      onChange={(e) =>
                        onUpdateGameplaySetting('steeringSensitivity', parseFloat(e.target.value))
                      }
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-slate-300">Aérien (Aerial)</span>
                      <span className="text-cyan-400 font-bold tabular-nums">
                        {gameplaySettings.aerialSensitivity.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.8}
                      max={2.2}
                      step={0.05}
                      value={gameplaySettings.aerialSensitivity}
                      onChange={(e) =>
                        onUpdateGameplaySetting('aerialSensitivity', parseFloat(e.target.value))
                      }
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                  </label>
                </div>
              )}

              {/* Quick Setup Buttons for Air Dribble, Flip Reset, Wall, Ceiling & 1v1 Bot */}
              <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-800">
                {totalSituations > 1 && (
                  <>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={onPrevSituation}
                      className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-200 cursor-pointer"
                    >
                      ◀
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={onNextSituation}
                      className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-200 cursor-pointer"
                    >
                      ▶
                    </button>
                  </>
                )}
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => onQuickAction('air_dribble')}
                  className="px-2 py-1 bg-fuchsia-950/80 hover:bg-fuchsia-900 border border-fuchsia-400 text-[10px] text-fuchsia-200 font-bold cursor-pointer"
                >
                  [X] Air Dribble / Flip Reset
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => onQuickAction('ball_roof')}
                  className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-amber-300 cursor-pointer"
                >
                  [2] Toit
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => onQuickAction('pass_ball')}
                  className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-emerald-300 cursor-pointer"
                >
                  [3] Passe
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => onQuickAction('pop_ball')}
                  className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-200 cursor-pointer"
                >
                  [4] Pop
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => onQuickAction('defend_shot')}
                  className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-rose-300 cursor-pointer"
                >
                  [5] Tir But
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => onQuickAction('car_wall_left')}
                  className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-cyan-300 cursor-pointer"
                >
                  [6] Mur Air-Dribble
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => onQuickAction('car_ceiling')}
                  className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-300 cursor-pointer"
                >
                  [7] Plafond
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={onOpenReplay}
                  className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-sky-300 cursor-pointer"
                >
                  [V] Replay
                </button>
              </div>
            </div>
          )}

          {/* Keep quick-action testid buttons mounted for instant keyboard/automated access */}
          <div className={tuningOpen ? 'flex flex-wrap items-center gap-1' : 'sr-only'}>
            <button
              type="button"
              tabIndex={-1}
              data-testid="toggle-targets-btn"
              onClick={() => onQuickAction('toggle_targets')}
              className="px-2 py-1 bg-slate-900/90 border border-slate-700 text-[10px] font-mono text-cyan-300 cursor-pointer"
            >
              [8] Cibles {targetsEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-testid="toggle-ghost-btn"
              onClick={() => onQuickAction('toggle_ghost')}
              className="px-2 py-1 bg-slate-900/90 border border-slate-700 text-[10px] font-mono text-fuchsia-300 cursor-pointer"
            >
              [9] Fantôme {ghostEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-testid="cycle-speed-btn"
              onClick={() => onQuickAction('cycle_game_speed')}
              className="px-2 py-1 bg-slate-900/90 border border-slate-700 text-[10px] font-mono text-emerald-300 cursor-pointer"
            >
              [T] {gameSpeed}x
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-testid="toggle-bot-btn"
              onClick={() => onQuickAction('toggle_bot')}
              className="px-2 py-1 bg-slate-900/90 border border-slate-700 text-[10px] font-mono text-amber-300 cursor-pointer"
            >
              Bot: {botState.active ? '1V1 PHONK-BOT' : 'OFF'}
            </button>
          </div>
        </div>

        {/* BOTTOM-RIGHT: EXACT PHONK LEAGUE SEGMENTED YELLOW-ORANGE CIRCULAR BOOST DIAL + KM/H */}
        <div className="flex flex-col items-end gap-1.5 ml-auto">
          {/* Speed Readout directly above Boost Dial (matching "0 KM/H" in reference screenshot) */}
          <div className="flex items-baseline gap-2.5 pr-2">
            {telemetry.ballSpeedKmh > 0 && (
              <div
                data-testid="live-ball-kmh"
                className="flex items-baseline gap-1 text-xs font-mono text-cyan-300/90 drop-shadow"
              >
                <span className="text-[9px] uppercase">BALL</span>
                <span className="font-bold tabular-nums">{telemetry.ballSpeedKmh}</span>
                <span className="text-[9px]">KM/H</span>
              </div>
            )}
            {telemetry.ballSpeedKmh === 0 && (
              <span data-testid="live-ball-kmh" className="sr-only">
                0 KM/H
              </span>
            )}

            <div
              data-testid="live-car-kmh"
              className="flex items-baseline gap-1 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
            >
              <span
                className={`text-lg font-mono font-extrabold tabular-nums leading-none ${
                  telemetry.isSupersonic ? 'text-amber-300' : 'text-white'
                }`}
              >
                {telemetry.speedKmh}
              </span>
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-400">
                KM/H
              </span>
            </div>
          </div>

          {/* Segmented Circular Boost Gauge */}
          <div className="relative w-32 h-32 rounded-full bg-slate-950/90 border border-amber-500/40 shadow-[0_0_28px_rgba(245,158,11,0.28)] flex items-center justify-center">
            <svg viewBox="0 0 128 128" className="w-full h-full">
              {/* Subtle Inner & Outer Accent Rings */}
              <circle
                cx="64"
                cy="64"
                r="58"
                fill="none"
                stroke="#f59e0b"
                strokeOpacity="0.22"
                strokeWidth="1.5"
              />
              <circle
                cx="64"
                cy="64"
                r="36"
                fill="#090d16"
                stroke="#f59e0b"
                strokeOpacity="0.3"
                strokeWidth="1.5"
              />

              {/* 28 Discrete Radial Boost Segments */}
              {BOOST_SEGMENTS.map((seg) => {
                const active = boostInt > seg.threshold;
                return (
                  <line
                    key={seg.i}
                    x1={seg.x1}
                    y1={seg.y1}
                    x2={seg.x2}
                    y2={seg.y2}
                    stroke={active ? seg.color : '#1e293b'}
                    strokeWidth="4.2"
                    strokeLinecap="butt"
                  />
                );
              })}
            </svg>

            {/* Glowing Golden Center Boost Readout */}
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-3xl font-mono font-black tabular-nums tracking-tight text-amber-200 drop-shadow-[0_0_10px_rgba(250,204,21,0.85)]">
                {boostInt}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
