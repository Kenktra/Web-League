import React, { useState } from 'react';
import {
  AllSettings,
  DifficultyLevel,
  GarageConfig,
  MechanicItem,
  PackProgress,
  PlayerStats,
  ReplayEvent,
  ReplayFrame,
  ReplaySession,
  TrainingModeId,
  TrainingPack,
  TrainingSituation,
  TutorialLesson,
} from '../types/game';
import {
  BUILTIN_TRAINING_PACKS,
  GUIDED_TUTORIALS,
  MECHANICS_LIST,
  MODE_PRESET_SITUATIONS,
} from '../data/trainingData';
import { CustomPackEditor } from './CustomPackEditor';
import { GarageView, SettingsView } from './GarageAndSettings';
import { ReplayAnalyzerView, StatisticsView } from './StatsAndReplays';

export type HubSectionId =
  | 'freeplay'
  | 'mechanics'
  | 'shots'
  | 'aerial'
  | 'wall'
  | 'recovery'
  | 'dribbling'
  | 'boost'
  | 'tutorials'
  | 'packs'
  | 'custom_editor'
  | 'replays'
  | 'statistics'
  | 'garage'
  | 'settings';

interface TrainingHubModalProps {
  initialSection: HubSectionId;
  activeMode: TrainingModeId;
  settings: AllSettings;
  garage: GarageConfig;
  stats: PlayerStats;
  customPacks: TrainingPack[];
  packProgress: Record<string, PackProgress>;
  mechanicsProgress: Record<string, number>;
  completedTutorials: string[];
  liveReplayFrames: ReplayFrame[];
  liveReplayEvents: ReplayEvent[];
  savedReplays: ReplaySession[];
  onResume: () => void;
  onReturnToTitle: () => void;
  onStartMode: (mode: TrainingModeId, situationIdx?: number) => void;
  onStartMechanic: (mechanic: MechanicItem) => void;
  onStartTutorial: (tutorial: TutorialLesson, stepIdx?: number) => void;
  onLaunchPack: (pack: TrainingPack, startIdx?: number) => void;
  onToggleFavoritePack: (packId: string) => void;
  onSaveCustomPack: (pack: TrainingPack) => void;
  onDeleteCustomPack: (packId: string) => void;
  onChangeGarage: (next: GarageConfig) => void;
  onChangeSettings: (next: AllSettings) => void;
  onSaveCurrentReplay: (title: string) => void;
  onDeleteReplay: (id: string) => void;
  onPreviewReplayFrame?: (frame: ReplayFrame, camMode: 'ball' | 'car' | 'free') => void;
  onResetAllData: () => void;
}

const SIDEBAR_ITEMS: { id: HubSectionId; label: string; group: string }[] = [
  { id: 'freeplay', label: 'FREE PLAY', group: 'TRAINING MODES' },
  { id: 'mechanics', label: 'MECHANICS TRAINING', group: 'TRAINING MODES' },
  { id: 'shots', label: 'SHOT TRAINING', group: 'TRAINING MODES' },
  { id: 'aerial', label: 'AERIAL TRAINING', group: 'TRAINING MODES' },
  { id: 'wall', label: 'WALL TRAINING', group: 'TRAINING MODES' },
  { id: 'recovery', label: 'RECOVERY TRAINING', group: 'TRAINING MODES' },
  { id: 'dribbling', label: 'DRIBBLING', group: 'TRAINING MODES' },
  { id: 'boost', label: 'BOOST TRAINING', group: 'TRAINING MODES' },
  { id: 'tutorials', label: 'GUIDED TUTORIALS', group: 'ACADEMY & PACKS' },
  { id: 'packs', label: 'TRAINING PACKS', group: 'ACADEMY & PACKS' },
  { id: 'custom_editor', label: 'CUSTOM TRAINING', group: 'ACADEMY & PACKS' },
  { id: 'replays', label: 'REPLAYS', group: 'TELEMETRY & PROFILE' },
  { id: 'statistics', label: 'STATISTICS', group: 'TELEMETRY & PROFILE' },
  { id: 'garage', label: 'GARAGE', group: 'TELEMETRY & PROFILE' },
  { id: 'settings', label: 'SETTINGS', group: 'TELEMETRY & PROFILE' },
];

export const TrainingHubModal: React.FC<TrainingHubModalProps> = ({
  initialSection,
  settings,
  garage,
  stats,
  customPacks,
  packProgress,
  mechanicsProgress,
  completedTutorials,
  liveReplayFrames,
  liveReplayEvents,
  savedReplays,
  onResume,
  onReturnToTitle,
  onStartMode,
  onStartMechanic,
  onStartTutorial,
  onLaunchPack,
  onToggleFavoritePack,
  onSaveCustomPack,
  onDeleteCustomPack,
  onChangeGarage,
  onChangeSettings,
  onSaveCurrentReplay,
  onDeleteReplay,
  onPreviewReplayFrame,
  onResetAllData,
}) => {
  const [section, setSection] = useState<HubSectionId>(initialSection);

  // Mechanics filter state
  const [mechDifficulty, setMechDifficulty] = useState<DifficultyLevel | 'All'>('All');

  // Training Pack Browser filter state
  const [packSearch, setPackSearch] = useState('');
  const [packCategoryFilter, setPackCategoryFilter] = useState<string>('All');
  const [packDifficultyFilter, setPackDifficultyFilter] = useState<string>('All');
  const [packViewMode, setPackViewMode] = useState<'all' | 'favorites' | 'recent'>('all');

  const allPacks = [...BUILTIN_TRAINING_PACKS, ...customPacks];

  const filteredPacks = allPacks.filter((p) => {
    const prog = packProgress[p.id];
    if (packViewMode === 'favorites' && !prog?.isFavorite) return false;
    if (packViewMode === 'recent' && !prog?.lastPlayedAt) return false;
    if (packCategoryFilter !== 'All' && p.category !== packCategoryFilter) return false;
    if (packDifficultyFilter !== 'All' && p.difficulty !== packDifficultyFilter) return false;
    if (packSearch.trim()) {
      const q = packSearch.toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.creator.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const renderDrillCardsForMode = (
    mode: 'shots' | 'aerial' | 'wall' | 'recovery' | 'dribbling' | 'boost',
    heading: string,
    subtitle: string
  ) => {
    const drills = MODE_PRESET_SITUATIONS[mode] || [];
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-xl bg-slate-900 border border-slate-800">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-amber-400">
              SPECIALIZED DISCIPLINE MODULE
            </span>
            <h3 className="text-2xl font-display font-bold uppercase text-slate-100 mt-0.5">
              {heading}
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">{subtitle}</p>
          </div>
          <button
            type="button"
            data-start="true"
            onClick={() => onStartMode(mode, 0)}
            className="px-6 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-lg uppercase tracking-wider cursor-pointer"
          >
            ▶ Launch All {drills.length} Drills
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {drills.map((drill, idx) => (
            <div
              key={drill.id}
              className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-1">
                  <span>DRILL #{idx + 1}</span>
                  <span>
                    Boost: {drill.unlimitedBoost ? '∞' : drill.startBoost} · Timer:{' '}
                    {drill.timeLimit > 0 ? `${drill.timeLimit}s` : 'Unlimited'}
                  </span>
                </div>
                <h4 className="text-lg font-display font-bold text-slate-100">
                  {drill.name}
                </h4>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  {drill.description}
                </p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                <span className="text-xs font-mono text-sky-400">
                  Objective: {drill.goalObjective.replace('_', ' ').toUpperCase()}
                </span>
                <button
                  type="button"
                  onClick={() => onStartMode(mode, idx)}
                  className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-100 font-semibold text-xs uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Practice Situation ▶
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const isLive3DPreviewSection = section === 'garage';

  return (
    <div
      className={`fixed inset-0 z-30 flex items-center justify-center p-3 md:p-6 transition-colors ${
        isLive3DPreviewSection ? 'bg-slate-950/35' : 'bg-slate-950/88'
      }`}
    >
      <div
        role="dialog"
        aria-label="Rocket Web Training Hub"
        className={`w-full max-w-[1340px] h-[90vh] rounded-2xl border border-slate-800 shadow-2xl flex flex-col overflow-hidden transition-colors ${
          isLive3DPreviewSection ? 'bg-slate-950/82' : 'bg-slate-950'
        }`}
      >
        {/* Modal Top Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-slate-900/90 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-2xl font-display font-extrabold italic tracking-wider text-slate-100">
              ROCKET <span className="text-amber-500">WEB</span>
            </span>
            <span className="text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="text-xs font-mono uppercase tracking-widest text-slate-400">
              COMMAND &amp; TRAINING HUB
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onReturnToTitle}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono uppercase cursor-pointer"
            >
              Title Screen
            </button>
            <button
              type="button"
              data-start="true"
              onClick={onResume}
              className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base uppercase tracking-wider cursor-pointer"
            >
              Resume Arena [Esc]
            </button>
          </div>
        </div>

        {/* Body Split: Left 15-Section Sidebar & Right Active Content Area */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Navigation Sidebar */}
          <nav
            aria-label="Training Hub Sections"
            className="w-56 md:w-64 bg-slate-900/60 border-r border-slate-800 p-3.5 overflow-y-auto shrink-0 flex flex-col gap-1"
          >
            {SIDEBAR_ITEMS.map((item, i) => {
              const prevGroup = i > 0 ? SIDEBAR_ITEMS[i - 1].group : null;
              const showGroupHeader = item.group !== prevGroup;
              const isActive = section === item.id;

              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader && (
                    <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500 px-3 pt-3 pb-1">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`w-full text-left px-3.5 py-2 rounded-lg font-display font-bold text-sm tracking-wider uppercase transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-amber-500 text-slate-950 shadow'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                </React.Fragment>
              );
            })}
          </nav>

          {/* Main Content Scroll Viewport */}
          <div className="flex-1 p-5 md:p-7 overflow-y-auto">
            {/* 1. FREE PLAY */}
            {section === 'freeplay' && (
              <div className="flex flex-col gap-6">
                <div className="p-6 rounded-xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-xs font-mono uppercase text-amber-400">
                      UNLIMITED SANDBOX ARENA
                    </span>
                    <h3 className="text-2xl font-display font-bold uppercase text-slate-100 mt-0.5">
                      Free Play Mode &amp; Instant Situation Spawners
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 max-w-2xl">
                      Practice without timers or boundaries. Use keys [1]–[7] or the bottom control dock at any moment to teleport the ball in front, place it on your roof, receive a pass, pop it up, or practice from the walls and ceiling.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartMode('freeplay', 0)}
                    className="px-7 py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xl uppercase tracking-wider cursor-pointer"
                  >
                    ▶ Launch Free Play Now
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      title: 'Instant Ball & Car Commands',
                      desc: 'Press [1] Ball in Front, [2] Ball on Roof, [3] Pass to Car, [4] Pop Ball Up, [5] Defend Shot, [6] Wall Setup, [7] Ceiling Setup, or [R] Reset Kickoff.',
                    },
                    {
                      title: 'Live Physics Mutators',
                      desc: 'Practice tricky mechanics in 0.5x Slow-Motion, toggle Unlimited Boost, inspect your Car OBB Hitbox wireframe, or enable the 3D Ball Trajectory arc.',
                    },
                    {
                      title: 'AI Bot Goalie & Shadow Defender',
                      desc: 'Toggle the automated Bot Defender on the bottom dock to practice shooting past an active goalkeeper or beating a shadow defender.',
                    },
                  ].map((card) => (
                    <div
                      key={card.title}
                      className="p-5 rounded-xl bg-slate-900 border border-slate-800"
                    >
                      <h4 className="font-display font-bold text-base uppercase text-sky-400">
                        {card.title}
                      </h4>
                      <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                        {card.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 2. MECHANICS TRAINING */}
            {section === 'mechanics' && (
              <div className="flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-2xl font-display font-bold uppercase text-slate-100">
                      Rocket League Mechanics Academy
                    </h3>
                    <p className="text-xs text-slate-400">
                      Select any mechanic to view its physics breakdown, exact key inputs, and launch directly into its dedicated practice setup.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {(['All', 'Beginner', 'Intermediate', 'Advanced', 'Expert'] as const).map(
                      (diff) => (
                        <button
                          key={diff}
                          type="button"
                          onClick={() => setMechDifficulty(diff)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-mono cursor-pointer ${
                            mechDifficulty === diff
                              ? 'bg-amber-500 text-slate-950 font-bold'
                              : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {diff}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {MECHANICS_LIST.filter(
                    (m) => mechDifficulty === 'All' || m.category === mechDifficulty
                  ).map((mech) => {
                    const count = mechanicsProgress[mech.id] || 0;
                    const pct = Math.min(100, Math.round((count / mech.targetCount) * 100));

                    return (
                      <div
                        key={mech.id}
                        className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-4"
                      >
                        <div>
                          <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-1">
                            <span>
                              {mech.category.toUpperCase()} · {mech.type.toUpperCase()}
                            </span>
                            <span className="text-emerald-400 tabular-nums">
                              Mastery: {count} / {mech.targetCount} ({pct}%)
                            </span>
                          </div>
                          <h4 className="text-xl font-display font-bold text-slate-100">
                            {mech.name}
                          </h4>
                          <p className="text-xs text-slate-300 mt-1">{mech.summary}</p>
                          <p className="text-xs text-slate-400 mt-1.5">{mech.howItWorks}</p>

                          <div className="mt-3 p-3 rounded-lg bg-slate-950/75 border border-slate-800/80">
                            <div className="text-[10px] font-mono uppercase text-amber-400 mb-1">
                              Execution Steps:
                            </div>
                            <ol className="text-xs text-slate-300 space-y-1 list-decimal list-inside">
                              {mech.keySteps.map((step, idx) => (
                                <li key={idx}>{step}</li>
                              ))}
                            </ol>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                          <span className="text-xs font-mono text-slate-400">
                            Challenge: {mech.challengeGoal}
                          </span>
                          <button
                            type="button"
                            onClick={() => onStartMechanic(mech)}
                            className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm uppercase tracking-wider cursor-pointer whitespace-nowrap"
                          >
                            ▶ Train Mechanic
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. SHOT TRAINING */}
            {section === 'shots' &&
              renderDrillCardsForMode(
                'shots',
                'Shot Training & Finishing Drills',
                'Practice ground power shots, half-volleys, high-speed redirects, backboard double touches, and low-boost precision snipes.'
              )}

            {/* 4. AERIAL TRAINING */}
            {section === 'aerial' &&
              renderDrillCardsForMode(
                'aerial',
                'Aerial Car Control & Fast Aerials',
                'Master stationary mid-air intercepts, fast double-jump aerials, directional Air Roll (Q/E) angled strikes, and mid-air Flip Resets.'
              )}

            {/* 5. WALL TRAINING */}
            {section === 'wall' &&
              renderDrillCardsForMode(
                'wall',
                'Wall Play & Ceiling Transitions',
                'Train wall clears, wall-to-air dribbles, and ceiling shot delayed dodge setups on left/right walls and the stadium roof.'
              )}

            {/* 6. RECOVERY TRAINING */}
            {section === 'recovery' &&
              renderDrillCardsForMode(
                'recovery',
                'Recovery, Half-Flip & Wave-Dash Lab',
                'The physics engine scores every landing from mid-air based on 4-wheel alignment and momentum retention. Master half-flips and wave-dashes.'
              )}

            {/* 7. DRIBBLING */}
            {section === 'dribbling' &&
              renderDrillCardsForMode(
                'dribbling',
                'Ball Control, Roof Dribbling & Flicks',
                'Balance the ball inside the ground indicator ring without wasting boost, catch high lobs softly, and execute front and 45-degree flicks.'
              )}

            {/* 8. BOOST TRAINING */}
            {section === 'boost' &&
              renderDrillCardsForMode(
                'boost',
                'Boost Management & Small Pad Pathing',
                'Learn to score starting from 0 boost using the 12-boost pad lanes and conserve thruster fuel during high aerials.'
              )}

            {/* 9. GUIDED TUTORIALS */}
            {section === 'tutorials' && (
              <div className="flex flex-col gap-5">
                <div>
                  <h3 className="text-2xl font-display font-bold uppercase text-slate-100">
                    Interactive Guided Tutorials
                  </h3>
                  <p className="text-xs text-slate-400">
                    Step-by-step interactive lessons that explain the mechanic, display live input prompts, automatically detect your completion, and advance to the next drill.
                  </p>
                </div>

                <div className="flex flex-col gap-4">
                  {GUIDED_TUTORIALS.map((tut, tIdx) => {
                    const completedStepsCount = tut.steps.filter((s) =>
                      completedTutorials.includes(s.id)
                    ).length;
                    const isFullyDone = completedStepsCount === tut.steps.length;

                    return (
                      <div
                        key={tut.id}
                        className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="text-xs font-mono text-amber-400">
                              MODULE #{tIdx + 1} · {tut.difficulty.toUpperCase()} ·{' '}
                              {completedStepsCount}/{tut.steps.length} STEPS COMPLETED
                            </div>
                            <h4 className="text-xl font-display font-bold text-slate-100">
                              {tut.title}
                            </h4>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {tut.description}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => onStartTutorial(tut, 0)}
                            className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base uppercase tracking-wider cursor-pointer"
                          >
                            {isFullyDone ? '↻ Replay Tutorial' : '▶ Start Lesson'}
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                          {tut.steps.map((step, sIdx) => {
                            const done = completedTutorials.includes(step.id);
                            return (
                              <button
                                key={step.id}
                                type="button"
                                onClick={() => onStartTutorial(tut, sIdx)}
                                className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                                  done
                                    ? 'bg-emerald-950/30 border-emerald-700/60 text-slate-200'
                                    : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                                }`}
                              >
                                <div className="flex items-center justify-between text-xs font-mono">
                                  <span className="text-sky-400">{step.title}</span>
                                  <span className={done ? 'text-emerald-400' : 'text-slate-500'}>
                                    {done ? '✓ DONE' : 'START'}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                                  {step.instruction}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 10. TRAINING PACK BROWSER */}
            {section === 'packs' && (
              <div className="flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-2xl font-display font-bold uppercase text-slate-100">
                      Training Pack Browser ({filteredPacks.length})
                    </h3>
                    <p className="text-xs text-slate-400">
                      Search, filter, bookmark, and track your completion rate and best times across built-in and custom packs.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSection('custom_editor')}
                    className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs uppercase tracking-wider cursor-pointer"
                  >
                    + Create Custom Pack
                  </button>
                </div>

                {/* Search & Filter Toolbar */}
                <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                  <input
                    type="text"
                    placeholder="Search pack title, mechanic, or creator..."
                    value={packSearch}
                    onChange={(e) => setPackSearch(e.target.value)}
                    className="flex-1 min-w-[200px] px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100"
                  />

                  <select
                    value={packCategoryFilter}
                    onChange={(e) => setPackCategoryFilter(e.target.value)}
                    aria-label="Filter by Mechanic Category"
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
                  >
                    <option value="All">All Mechanics</option>
                    <option value="Shots">Shots</option>
                    <option value="Aerials">Aerials</option>
                    <option value="Walls">Walls</option>
                    <option value="Dribbling">Dribbling</option>
                    <option value="Recoveries">Recoveries</option>
                    <option value="Freestyle">Freestyle</option>
                    <option value="Boost">Boost</option>
                  </select>

                  <select
                    value={packDifficultyFilter}
                    onChange={(e) => setPackDifficultyFilter(e.target.value)}
                    aria-label="Filter by Difficulty"
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
                  >
                    <option value="All">All Difficulties</option>
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                    <option value="Expert">Expert</option>
                  </select>

                  <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                    {(
                      [
                        { id: 'all', label: 'All Packs' },
                        { id: 'favorites', label: '★ Favorites' },
                        { id: 'recent', label: 'Recently Played' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPackViewMode(tab.id)}
                        className={`px-3 py-1 rounded text-xs font-mono cursor-pointer ${
                          packViewMode === tab.id
                            ? 'bg-amber-500 text-slate-950 font-bold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Packs Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredPacks.map((pack) => {
                    const prog = packProgress[pack.id];
                    const completedCount = prog?.completedSituationIds?.length || 0;
                    const totalCount = pack.situations.length;
                    const rate =
                      totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

                    return (
                      <div
                        key={pack.id}
                        className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-4"
                      >
                        <div>
                          <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-1">
                            <span>
                              {pack.category.toUpperCase()} · {pack.difficulty.toUpperCase()} ·{' '}
                              {pack.rankLevel}
                            </span>
                            <button
                              type="button"
                              onClick={() => onToggleFavoritePack(pack.id)}
                              aria-label={`Favorite ${pack.title}`}
                              className={`text-sm cursor-pointer ${
                                prog?.isFavorite ? 'text-amber-400' : 'text-slate-600 hover:text-slate-400'
                              }`}
                            >
                              {prog?.isFavorite ? '★ Favorited' : '☆ Favorite'}
                            </button>
                          </div>

                          <h4 className="text-xl font-display font-bold text-slate-100">
                            {pack.title}
                          </h4>
                          <p className="text-xs text-slate-400 mt-1">
                            {pack.description}
                          </p>
                        </div>

                        <div className="flex flex-col gap-3 pt-3 border-t border-slate-800">
                          <div className="flex items-center justify-between text-xs font-mono text-slate-400 tabular-nums">
                            <span>
                              Shots: <strong className="text-slate-200">{totalCount}</strong> ·
                              Progress:{' '}
                              <strong className="text-emerald-400">
                                {completedCount}/{totalCount} ({rate}%)
                              </strong>
                            </span>
                            <span>
                              Attempts: {prog?.attempts || 0}
                              {prog?.bestTimeSeconds
                                ? ` · Best: ${prog.bestTimeSeconds.toFixed(1)}s`
                                : ''}
                            </span>
                          </div>

                          <div className="flex items-center justify-between">
                            <span className="text-xs text-slate-500">
                              By {pack.creator}
                            </span>
                            <button
                              type="button"
                              onClick={() => onLaunchPack(pack, 0)}
                              className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm uppercase tracking-wider cursor-pointer"
                            >
                              ▶ Play Pack ({totalCount} Shots)
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 11. CUSTOM TRAINING EDITOR */}
            {section === 'custom_editor' && (
              <CustomPackEditor
                customPacks={customPacks}
                onSavePack={onSaveCustomPack}
                onDeletePack={onDeleteCustomPack}
                onLaunchPack={onLaunchPack}
              />
            )}

            {/* 12. REPLAYS & TELEMETRY */}
            {section === 'replays' && (
              <ReplayAnalyzerView
                liveFrames={liveReplayFrames}
                liveEvents={liveReplayEvents}
                savedReplays={savedReplays}
                onSaveCurrentReplay={onSaveCurrentReplay}
                onDeleteReplay={onDeleteReplay}
                onPreviewFrameIn3D={onPreviewReplayFrame}
              />
            )}

            {/* 13. STATISTICS */}
            {section === 'statistics' && <StatisticsView stats={stats} />}

            {/* 14. GARAGE */}
            {section === 'garage' && (
              <GarageView garage={garage} onChangeGarage={onChangeGarage} />
            )}

            {/* 15. SETTINGS */}
            {section === 'settings' && (
              <SettingsView
                settings={settings}
                onChangeSettings={onChangeSettings}
                onResetAllData={onResetAllData}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
