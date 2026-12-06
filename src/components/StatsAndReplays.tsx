import React, { useEffect, useState } from 'react';
import {
  PlayerStats,
  ReplayEvent,
  ReplayFrame,
  ReplaySession,
  TrainingModeId,
} from '../types/game';
import { toRocketLeagueKmh } from '../game/physics';

interface StatisticsViewProps {
  stats: PlayerStats;
}

export const StatisticsView: React.FC<StatisticsViewProps> = ({ stats }) => {
  const accuracy =
    stats.totalShots > 0
      ? Math.round((stats.goalsScored / stats.totalShots) * 100)
      : 0;
  const totalMinutes = (stats.totalTrainingSeconds / 60).toFixed(1);

  const modeLabels: Record<TrainingModeId, string> = {
    freeplay: 'Free Play',
    shots: 'Shot Training',
    aerial: 'Aerial Training',
    wall: 'Wall Training',
    dribbling: 'Dribbling & Carry',
    recovery: 'Recovery Drills',
    boost: 'Boost Pathing',
    mechanics: 'Mechanics Lab',
    tutorials: 'Guided Tutorials',
    custom_pack: 'Training Packs',
  };

  const modeEntries = Object.entries(stats.timeByMode) as [
    TrainingModeId,
    number
  ][];
  const maxModeTime = Math.max(
    1,
    ...modeEntries.map(([, seconds]) => seconds)
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Top KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {[
          {
            kicker: 'TRAINING TIME',
            val: `${totalMinutes}m`,
            sub: `${stats.sessionsCount} sessions`,
            color: 'text-amber-400',
          },
          {
            kicker: 'GOALS / SHOTS',
            val: `${stats.goalsScored} / ${stats.totalShots}`,
            sub: `${accuracy}% conversion`,
            color: 'text-emerald-400',
          },
          {
            kicker: 'BALL TOUCHES',
            val: `${stats.ballTouches}`,
            sub: `${stats.aerialTouches} aerial · ${stats.wallHits} wall`,
            color: 'text-sky-400',
          },
          {
            kicker: 'CLEAN RECOVERIES',
            val: `${stats.cleanRecoveries}`,
            sub: `${stats.flipResets} flip resets`,
            color: 'text-fuchsia-400',
          },
          {
            kicker: 'FASTEST SHOT',
            val: `${stats.fastestGoalKmh} km/h`,
            sub: `Peak carry ${stats.longestAirDribbleSec.toFixed(1)}s`,
            color: 'text-amber-300',
          },
          {
            kicker: 'BOOST COLLECTED',
            val: `${stats.boostPadsCollected} pads`,
            sub: `${Math.round(stats.totalBoostUsed)} total used`,
            color: 'text-slate-100',
          },
        ].map((kpi) => (
          <div
            key={kpi.kicker}
            className="p-4 rounded-xl bg-slate-900 border border-slate-800"
          >
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              {kpi.kicker}
            </div>
            <div
              className={`text-2xl font-display font-extrabold tabular-nums mt-1 ${kpi.color}`}
            >
              {kpi.val}
            </div>
            <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Charts Row: Time by Mechanic Mode & Daily Progression */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Time Distribution Across Training Modes */}
        <div className="lg:col-span-7 p-5 rounded-xl bg-slate-900 border border-slate-800">
          <h3 className="text-sm font-mono uppercase tracking-wider text-amber-400 mb-4">
            Time Breakdown By Training Discipline
          </h3>
          <div className="flex flex-col gap-2.5">
            {modeEntries.map(([mode, sec]) => {
              const pct = Math.min(100, Math.round((sec / maxModeTime) * 100));
              return (
                <div key={mode} className="flex items-center gap-3 text-xs">
                  <div className="w-36 text-slate-300 truncate">
                    {modeLabels[mode]}
                  </div>
                  <div className="flex-1 h-2.5 rounded-full bg-slate-950 overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full"
                      style={{ width: `${Math.max(sec > 0 ? 4 : 0, pct)}%` }}
                    />
                  </div>
                  <div className="w-16 text-right font-mono text-slate-400 tabular-nums">
                    {sec >= 60
                      ? `${(sec / 60).toFixed(1)}m`
                      : `${Math.round(sec)}s`}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Personal Records & Session History */}
        <div className="lg:col-span-5 p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm font-mono uppercase tracking-wider text-sky-400 mb-3">
              Personal Mechanical Records
            </h3>
            <div className="flex flex-col gap-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-800">
                <span className="text-slate-400">Fastest Recorded Goal</span>
                <span className="font-mono font-bold text-slate-100 tabular-nums">
                  {stats.fastestGoalKmh} km/h
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-800">
                <span className="text-slate-400">Highest Aerial Contact</span>
                <span className="font-mono font-bold text-slate-100 tabular-nums">
                  {stats.highestAerialMeters.toFixed(1)} m
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-800">
                <span className="text-slate-400">Longest Roof Dribble Carry</span>
                <span className="font-mono font-bold text-slate-100 tabular-nums">
                  {stats.longestAirDribbleSec.toFixed(1)} s
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-800">
                <span className="text-slate-400">Total Dribble Control Time</span>
                <span className="font-mono font-bold text-slate-100 tabular-nums">
                  {stats.dribbleSeconds.toFixed(1)} s
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-slate-400">Total Situation Attempts</span>
                <span className="font-mono font-bold text-slate-100 tabular-nums">
                  {stats.totalAttempts}
                </span>
              </div>
            </div>
          </div>

          {/* Daily Progression Log */}
          <div>
            <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-2">
              Daily Progression History
            </h4>
            <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto">
              {stats.dailyHistory.map((d) => (
                <div
                  key={d.date}
                  className="flex items-center justify-between px-3 py-1.5 rounded bg-slate-950/70 text-xs font-mono tabular-nums"
                >
                  <span className="text-slate-300">{d.date}</span>
                  <span className="text-amber-400">{d.trainingMinutes}m</span>
                  <span className="text-emerald-400">
                    {d.goals}G / {d.shots}S ({d.accuracy}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ReplayAnalyzerViewProps {
  liveFrames: ReplayFrame[];
  liveEvents: ReplayEvent[];
  savedReplays: ReplaySession[];
  onSaveCurrentReplay: (title: string) => void;
  onDeleteReplay: (id: string) => void;
  onPreviewFrameIn3D?: (frame: ReplayFrame, camMode: 'ball' | 'car' | 'free') => void;
}

export const ReplayAnalyzerView: React.FC<ReplayAnalyzerViewProps> = ({
  liveFrames,
  liveEvents,
  savedReplays,
  onSaveCurrentReplay,
  onDeleteReplay,
  onPreviewFrameIn3D,
}) => {
  const [selectedSessionId, setSelectedSessionId] = useState<string>('live');
  const [frameIndex, setFrameIndex] = useState<number>(
    Math.max(0, liveFrames.length - 1)
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [camMode, setCamMode] = useState<'ball' | 'car' | 'free'>('ball');
  const [saveTitle, setSaveTitle] = useState('Recent Training Sequence');

  const activeSession =
    selectedSessionId === 'live'
      ? {
          id: 'live',
          title: 'Live Rolling Buffer (Current Session)',
          frames: liveFrames,
          events: liveEvents,
        }
      : savedReplays.find((r) => r.id === selectedSessionId) || {
          id: 'live',
          title: 'Live Rolling Buffer',
          frames: liveFrames,
          events: liveEvents,
        };

  const frames = activeSession.frames;
  const events = activeSession.events;
  const safeIdx = Math.min(Math.max(0, frameIndex), Math.max(0, frames.length - 1));
  const currentFrame = frames[safeIdx] || null;

  useEffect(() => {
    if ( currentFrame && onPreviewFrameIn3D) {
      onPreviewFrameIn3D(currentFrame, camMode);
    }
  }, [safeIdx, camMode, currentFrame, onPreviewFrameIn3D]);

  useEffect(() => {
    if (!isPlaying || frames.length <= 1) return;
    const intervalMs = Math.max(16, Math.round(33 / playbackSpeed));
    const timer = window.setInterval(() => {
      setFrameIndex((prev) => {
        if (prev >= frames.length - 1) {
          setIsPlaying(false);
          return 0;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, playbackSpeed, frames.length]);

  // Automated diagnostic analysis on the recorded clip
  const lowBoostTouches = frames.filter(
    (f) => f.carBoost < 12 && f.ballSpeed > 15
  ).length;
  const peakBallSpeed = frames.reduce(
    (max, f) => Math.max(max, toRocketLeagueKmh(f.ballSpeed)),
    0
  );
  const peakCarSpeed = frames.reduce(
    (max, f) => Math.max(max, toRocketLeagueKmh(f.carSpeed)),
    0
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left 8 Cols: Interactive Trajectory Map, Scrubber & Telemetry */}
      <div className="lg:col-span-8 flex flex-col gap-4">
        <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-mono uppercase text-amber-400">
                Replay &amp; Trajectory Telemetry Analyzer
              </span>
              <h3 className="text-lg font-display font-bold text-slate-100">
                {activeSession.title} ({frames.length} frames)
              </h3>
            </div>

            {/* Camera Angle Selector (drives the live 3D viewport behind the modal!) */}
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'ball', label: 'Ball Cam' },
                  { id: 'car', label: 'Car Cam' },
                  { id: 'free', label: 'Overhead Cam' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCamMode(c.id)}
                  className={`px-3 py-1 rounded text-xs font-mono cursor-pointer ${
                    camMode === c.id
                      ? 'bg-sky-500 text-slate-950 font-bold'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2D Telemetry Trajectory Canvas + 3D Live Preview Window */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col items-center">
              <div className="w-full flex justify-between text-[11px] font-mono text-slate-400 mb-2">
                <span>TOP-DOWN TRAJECTORY</span>
                <span>
                  <strong className="text-sky-400">━━ Car</strong> ·{' '}
                  <strong className="text-amber-400">━━ Ball</strong>
                </span>
              </div>

              <svg
                viewBox="-45 -65 90 130"
                className="w-full max-w-[210px] h-56 rounded border border-slate-800 bg-slate-900"
              >
                <rect
                  x="-42"
                  y="-60"
                  width="84"
                  height="120"
                  fill="none"
                  stroke="#334155"
                  strokeWidth="1.5"
                />
                <line
                  x1="-42"
                  y1="0"
                  x2="42"
                  y2="0"
                  stroke="#1e293b"
                  strokeWidth="1"
                />
                <circle
                  cx="0"
                  cy="0"
                  r="12"
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="1"
                />
                <rect x="-11" y="60" width="22" height="4" fill="#f59e0b" />
                <rect x="-11" y="-64" width="22" height="4" fill="#38bdf8" />

                {/* Car Path Polyline */}
                {frames.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="1.4"
                    opacity="0.7"
                    points={frames
                      .slice(0, safeIdx + 1)
                      .map((f) => `${f.carPos.x.toFixed(1)},${f.carPos.z.toFixed(1)}`)
                      .join(' ')}
                  />
                )}
                {/* Ball Path Polyline */}
                {frames.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="1.6"
                    opacity="0.85"
                    points={frames
                      .slice(0, safeIdx + 1)
                      .map((f) => `${f.ballPos.x.toFixed(1)},${f.ballPos.z.toFixed(1)}`)
                      .join(' ')}
                  />
                )}

                {/* Event Contact Markers */}
                {events.map((ev, i) => (
                  <circle
                    key={i}
                    cx={ev.position.x}
                    cy={ev.position.z}
                    r="2.6"
                    fill={ev.type === 'goal' ? '#10b981' : '#f43f5e'}
                  />
                ))}

                {/* Current Frame Markers */}
                {currentFrame && (
                  <>
                    <circle
                      cx={currentFrame.carPos.x}
                      cy={currentFrame.carPos.z}
                      r="3.2"
                      fill="#38bdf8"
                      stroke="#ffffff"
                      strokeWidth="1"
                    />
                    <circle
                      cx={currentFrame.ballPos.x}
                      cy={currentFrame.ballPos.z}
                      r="3.2"
                      fill="#f59e0b"
                      stroke="#ffffff"
                      strokeWidth="1"
                    />
                  </>
                )}
              </svg>
            </div>

            {/* Frame Telemetry & Error Analysis Readout */}
            <div className="flex flex-col gap-3">
              {currentFrame ? (
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col gap-2 text-xs font-mono tabular-nums">
                  <div className="text-amber-400 uppercase font-bold">
                    Frame Telemetry (t = {currentFrame.time.toFixed(2)}s)
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Car Speed:</span>
                    <span className="text-sky-400 font-bold">
                      {toRocketLeagueKmh(currentFrame.carSpeed)} km/h
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Ball Speed:</span>
                    <span className="text-amber-400 font-bold">
                      {toRocketLeagueKmh(currentFrame.ballSpeed)} km/h
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Car Altitude (Y):</span>
                    <span className="text-slate-200">
                      {currentFrame.carPos.y.toFixed(1)} m
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Ball Altitude (Y):</span>
                    <span className="text-slate-200">
                      {currentFrame.ballPos.y.toFixed(1)} m
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Boost Reserve:</span>
                    <span className="text-emerald-400">
                      {Math.round(currentFrame.carBoost)}%
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
                  Drive in the arena for a few seconds to populate replay telemetry frames.
                </div>
              )}

              {/* Coaching & Diagnostic Insights */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs flex flex-col gap-1.5">
                <div className="font-mono uppercase text-emerald-400 font-bold">
                  Automated Session Analysis
                </div>
                <div className="text-slate-300">
                  · Peak Ball Velocity: <strong>{peakBallSpeed} km/h</strong> · Peak Car Velocity: <strong>{peakCarSpeed} km/h</strong>
                </div>
                <div className="text-slate-300">
                  ·{' '}
                  {lowBoostTouches > 10
                    ? 'Tip: You spent several frames near high-speed plays with <12 boost. Practice feathering boost or routing over small pads.'
                    : 'Good boost reserves maintained during ball approaches.'}
                </div>
              </div>
            </div>
          </div>

          {/* Timeline Scrubber & Transport Controls */}
          <div className="flex flex-col gap-2 pt-2 border-t border-slate-800">
            <input
              type="range"
              min={0}
              max={Math.max(0, frames.length - 1)}
              value={safeIdx}
              onChange={(e) => {
                setIsPlaying(false);
                setFrameIndex(parseInt(e.target.value, 10));
              }}
              className="w-full accent-amber-500"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase cursor-pointer"
                >
                  {isPlaying ? '⏸ Pause' : '▶ Play Replay'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIndex((i) => Math.max(0, i - 5));
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono text-slate-200 cursor-pointer"
                >
                  -5f
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIndex((i) => Math.min(frames.length - 1, i + 5));
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono text-slate-200 cursor-pointer"
                >
                  +5f
                </button>
              </div>

              {/* Speed Multipliers */}
              <div className="flex items-center gap-1">
                {[0.25, 0.5, 1.0, 2.0].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setPlaybackSpeed(spd)}
                    className={`px-2.5 py-1 rounded text-xs font-mono cursor-pointer ${
                      playbackSpeed === spd
                        ? 'bg-sky-500 text-slate-950 font-bold'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right 4 Cols: Recorded Events & Saved Replay Clips */}
      <div className="lg:col-span-4 flex flex-col gap-4">
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-3">
          <h4 className="text-xs font-mono uppercase tracking-wider text-amber-400">
            Save Current Replay Clip
          </h4>
          <div className="flex gap-2">
            <input
              type="text"
              value={saveTitle}
              onChange={(e) => setSaveTitle(e.target.value)}
              className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100"
            />
            <button
              type="button"
              onClick={() => onSaveCurrentReplay(saveTitle)}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs cursor-pointer whitespace-nowrap"
            >
              Save Clip
            </button>
          </div>

          <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                setSelectedSessionId('live');
                setFrameIndex(Math.max(0, liveFrames.length - 1));
              }}
              className={`px-3 py-2 rounded-lg border text-left text-xs cursor-pointer ${
                selectedSessionId === 'live'
                  ? 'bg-slate-800 border-amber-500 text-slate-100'
                  : 'bg-slate-950 border-slate-800 text-slate-400'
              }`}
            >
              ● Live Buffer ({liveFrames.length} frames)
            </button>

            {savedReplays.map((rep) => (
              <div
                key={rep.id}
                className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
                  selectedSessionId === rep.id
                    ? 'bg-slate-800 border-sky-500 text-slate-100'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSessionId(rep.id);
                    setFrameIndex(0);
                  }}
                  className="text-left truncate flex-1 cursor-pointer"
                >
                  {rep.title} ({rep.frames.length}f)
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteReplay(rep.id)}
                  className="ml-2 text-rose-400 hover:text-rose-300 font-mono cursor-pointer"
                >
                  Del
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Timeline Events List */}
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-2">
          <h4 className="text-xs font-mono uppercase tracking-wider text-sky-400">
            Key Contact &amp; Mechanic Events ({events.length})
          </h4>
          {events.length > 0 ? (
            <div className="flex flex-col gap-1.5 max-h-52 overflow-y-auto">
              {events.map((ev, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    const idx = frames.findIndex((f) => f.time >= ev.time);
                    if (idx >= 0) setFrameIndex(idx);
                  }}
                  className="flex items-center justify-between px-3 py-1.5 rounded bg-slate-950 hover:bg-slate-800 text-xs font-mono text-left cursor-pointer"
                >
                  <span className="text-slate-200">{ev.label}</span>
                  <span className="text-amber-400 tabular-nums">
                    {ev.time.toFixed(1)}s
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Touch the ball, perform aerials, or score goals to log key timestamp markers.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
