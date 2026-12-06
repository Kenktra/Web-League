import React, { useState } from 'react';
import {
  DifficultyLevel,
  TrainingPack,
  TrainingSituation,
} from '../types/game';
import { BALL_RADIUS, CAR_HALF_H } from '../game/physics';

interface CustomPackEditorProps {
  customPacks: TrainingPack[];
  onSavePack: (pack: TrainingPack) => void;
  onDeletePack: (packId: string) => void;
  onLaunchPack: (pack: TrainingPack, startIdx?: number) => void;
}

const createDefaultSituation = (index: number): TrainingSituation => ({
  id: `custom-sit-${Date.now()}-${index}`,
  name: `Situation ${index + 1}`,
  description: 'Custom training situation created in Rocket Web Pack Builder.',
  carPos: { x: 0, y: CAR_HALF_H, z: -22 },
  carYaw: 0,
  carPitch: 0,
  carSpeed: 0,
  carSurface: 'floor',
  ballPos: { x: 0, y: 6.5, z: 12 },
  ballVel: { x: 0, y: 5.5, z: 10 },
  startBoost: 100,
  unlimitedBoost: false,
  timeLimit: 8,
  targetGoal: 'orange',
  goalObjective: 'score_goal',
});

export const CustomPackEditor: React.FC<CustomPackEditorProps> = ({
  customPacks,
  onSavePack,
  onDeletePack,
  onLaunchPack,
}) => {
  const [editingPack, setEditingPack] = useState<TrainingPack>(() =>
    customPacks[0]
      ? JSON.parse(JSON.stringify(customPacks[0]))
      : {
          id: `custom-pack-${Date.now()}`,
          title: 'My Custom Striker & Aerial Pack',
          creator: 'Local Player',
          category: 'Shots',
          difficulty: 'Intermediate',
          rankLevel: 'Diamond / Champion',
          description: 'Custom training situations tailored for my mechanical progression.',
          isCustom: true,
          createdAt: new Date().toISOString().slice(0, 10),
          situations: [createDefaultSituation(0)],
        }
  );

  const [selectedSitIdx, setSelectedSitIdx] = useState(0);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const currentSit =
    editingPack.situations[selectedSitIdx] || editingPack.situations[0];

  const updateCurrentSituation = (patch: Partial<TrainingSituation>) => {
    setEditingPack((prev) => {
      const nextSits = [...prev.situations];
      nextSits[selectedSitIdx] = {
        ...nextSits[selectedSitIdx],
        ...patch,
      };
      return { ...prev, situations: nextSits };
    });
  };

  const handleCreateNewPack = () => {
    const fresh: TrainingPack = {
      id: `custom-pack-${Date.now()}`,
      title: `Custom Pack #${customPacks.length + 1}`,
      creator: 'Local Player',
      category: 'Aerials',
      difficulty: 'Intermediate',
      rankLevel: 'Gold / Platinum',
      description: 'New custom practice situations.',
      isCustom: true,
      createdAt: new Date().toISOString().slice(0, 10),
      situations: [createDefaultSituation(0)],
    };
    setEditingPack(fresh);
    setSelectedSitIdx(0);
  };

  const handleAddSituation = () => {
    const nextIdx = editingPack.situations.length;
    const newSit = createDefaultSituation(nextIdx);
    setEditingPack((prev) => ({
      ...prev,
      situations: [...prev.situations, newSit],
    }));
    setSelectedSitIdx(nextIdx);
  };

  const handleDuplicateSituation = () => {
    if (!currentSit) return;
    const copy: TrainingSituation = {
      ...JSON.parse(JSON.stringify(currentSit)),
      id: `custom-sit-${Date.now()}-${editingPack.situations.length}`,
      name: `${currentSit.name} (Copy)`,
    };
    const nextIdx = editingPack.situations.length;
    setEditingPack((prev) => ({
      ...prev,
      situations: [...prev.situations, copy],
    }));
    setSelectedSitIdx(nextIdx);
  };

  const handleDeleteSituation = (idx: number) => {
    if (editingPack.situations.length <= 1) return;
    setEditingPack((prev) => {
      const nextSits = prev.situations.filter((_, i) => i !== idx);
      return { ...prev, situations: nextSits };
    });
    setSelectedSitIdx((prev) => Math.max(0, Math.min(prev, editingPack.situations.length - 2)));
  };

  const handleMoveSituation = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= editingPack.situations.length) return;
    setEditingPack((prev) => {
      const nextSits = [...prev.situations];
      const temp = nextSits[idx];
      nextSits[idx] = nextSits[target];
      nextSits[target] = temp;
      return { ...prev, situations: nextSits };
    });
    setSelectedSitIdx(target);
  };

  const handleSave = () => {
    onSavePack(editingPack);
    setSaveFeedback('Pack saved to local storage!');
    setTimeout(() => setSaveFeedback(null), 2500);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column: Pack Selector & Situation List */}
      <div className="lg:col-span-4 flex flex-col gap-4">
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-mono uppercase tracking-wider text-amber-400">
              Your Custom Packs ({customPacks.length})
            </h3>
            <button
              type="button"
              onClick={handleCreateNewPack}
              className="px-3 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs cursor-pointer"
            >
              + New Pack
            </button>
          </div>

          {customPacks.length > 0 ? (
            <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto pr-1">
              {customPacks.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
                    p.id === editingPack.id
                      ? 'bg-slate-800 border-amber-500 text-slate-100'
                      : 'bg-slate-950/60 border-slate-800 text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPack(JSON.parse(JSON.stringify(p)));
                      setSelectedSitIdx(0);
                    }}
                    className="text-left font-medium truncate flex-1 cursor-pointer"
                  >
                    {p.title} ({p.situations.length} shots)
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePack(p.id)}
                    aria-label={`Delete pack ${p.title}`}
                    className="ml-2 text-rose-400 hover:text-rose-300 font-mono cursor-pointer"
                  >
                    Del
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              No saved custom packs yet. Customize the pack on the right and click Save Pack.
            </p>
          )}
        </div>

        {/* Pack Metadata Form */}
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-3">
          <h3 className="text-sm font-mono uppercase tracking-wider text-sky-400">
            Pack Metadata
          </h3>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Pack Title</label>
            <input
              type="text"
              value={editingPack.title}
              onChange={(e) =>
                setEditingPack((prev) => ({ ...prev, title: e.target.value }))
              }
              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Category</label>
              <select
                value={editingPack.category}
                onChange={(e) =>
                  setEditingPack((prev) => ({
                    ...prev,
                    category: e.target.value as TrainingPack['category'],
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100"
              >
                <option value="Shots">Shots</option>
                <option value="Aerials">Aerials</option>
                <option value="Walls">Walls</option>
                <option value="Dribbling">Dribbling</option>
                <option value="Recoveries">Recoveries</option>
                <option value="Freestyle">Freestyle</option>
                <option value="Boost">Boost</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Difficulty</label>
              <select
                value={editingPack.difficulty}
                onChange={(e) =>
                  setEditingPack((prev) => ({
                    ...prev,
                    difficulty: e.target.value as DifficultyLevel,
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
                <option value="Expert">Expert</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Description</label>
            <textarea
              rows={2}
              value={editingPack.description}
              onChange={(e) =>
                setEditingPack((prev) => ({ ...prev, description: e.target.value }))
              }
              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
            />
          </div>
        </div>

        {/* Situations List */}
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-mono uppercase tracking-wider text-slate-200">
              Situations ({editingPack.situations.length})
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleDuplicateSituation}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
              >
                Duplicate
              </button>
              <button
                type="button"
                onClick={handleAddSituation}
                className="px-2.5 py-1 rounded bg-sky-500 hover:bg-sky-400 text-xs font-semibold text-slate-950 cursor-pointer"
              >
                + Add Shot
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto pr-1">
            {editingPack.situations.map((sit, idx) => (
              <div
                key={sit.id}
                className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
                  idx === selectedSitIdx
                    ? 'bg-slate-800 border-sky-500 text-slate-100'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedSitIdx(idx)}
                  className="text-left font-medium truncate flex-1 cursor-pointer"
                >
                  #{idx + 1} · {sit.name}
                </button>
                <div className="flex items-center gap-1 ml-2">
                  <button
                    type="button"
                    onClick={() => handleMoveSituation(idx, -1)}
                    className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-700 text-slate-300 cursor-pointer"
                    title="Move Up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveSituation(idx, 1)}
                    className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-700 text-slate-300 cursor-pointer"
                    title="Move Down"
                  >
                    ↓
                  </button>
                  {editingPack.situations.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSituation(idx)}
                      className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-rose-900/50 text-rose-400 cursor-pointer"
                      title="Delete Situation"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Column: Active Situation Spatial & Physics Parameters */}
      {currentSit && (
        <div className="lg:col-span-8 p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <span className="text-xs font-mono uppercase text-amber-400">
                  Editing Situation #{selectedSitIdx + 1}
                </span>
                <h3 className="text-xl font-display font-bold text-slate-100">
                  {currentSit.name}
                </h3>
              </div>

              <div className="flex items-center gap-2.5">
                {saveFeedback && (
                  <span className="text-xs font-mono text-emerald-400">
                    {saveFeedback}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleSave}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs uppercase tracking-wider cursor-pointer"
                >
                  Save Pack
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSavePack(editingPack);
                    onLaunchPack(editingPack, selectedSitIdx);
                  }}
                  className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm uppercase tracking-wider cursor-pointer"
                >
                  ▶ Test Shot Live
                </button>
              </div>
            </div>

            {/* Situation Name & Quick Archetype Presets */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Situation Name
                </label>
                <input
                  type="text"
                  value={currentSit.name}
                  onChange={(e) => updateCurrentSituation({ name: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Quick Situation Template
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentSituation({
                        carPos: { x: 0, y: CAR_HALF_H, z: -22 },
                        carYaw: 0,
                        carSurface: 'floor',
                        ballPos: { x: 0, y: BALL_RADIUS, z: 12 },
                        ballVel: { x: 0, y: 3, z: 8 },
                      })
                    }
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                  >
                    Ground Shot
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentSituation({
                        carPos: { x: -12, y: CAR_HALF_H, z: -10 },
                        carYaw: 0.2,
                        carSurface: 'floor',
                        ballPos: { x: 8, y: 14, z: 26 },
                        ballVel: { x: -4, y: 4, z: 4 },
                      })
                    }
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                  >
                    High Aerial
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentSituation({
                        carPos: { x: -41.4, y: 8, z: -10 },
                        carYaw: 0,
                        carSurface: 'wall_left',
                        carSpeed: 15,
                        ballPos: { x: -39.5, y: 11.5, z: 0 },
                        ballVel: { x: 2, y: 7, z: 14 },
                      })
                    }
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                  >
                    Left Wall
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentSituation({
                        carPos: { x: 0, y: 23.4, z: -4 },
                        carYaw: 0,
                        carSurface: 'ceiling',
                        carSpeed: 15,
                        ballPos: { x: 0, y: 15, z: 14 },
                        ballVel: { x: 0, y: 3, z: 14 },
                      })
                    }
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                  >
                    Ceiling Drop
                  </button>
                </div>
              </div>
            </div>

            {/* Car & Ball Position / Velocity Sliders */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5">
              {/* Car Parameters */}
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col gap-3">
                <h4 className="text-xs font-mono uppercase tracking-wider text-sky-400">
                  Car Starting State
                </h4>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400">
                      Surface Placement
                    </label>
                    <select
                      value={currentSit.carSurface || 'floor'}
                      onChange={(e) =>
                        updateCurrentSituation({
                          carSurface: e.target.value as TrainingSituation['carSurface'],
                        })
                      }
                      className="w-full mt-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-100"
                    >
                      <option value="floor">Pitch Floor</option>
                      <option value="wall_left">Left Wall</option>
                      <option value="wall_right">Right Wall</option>
                      <option value="ceiling">Ceiling</option>
                      <option value="air">Mid-Air</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400">
                      Orientation Yaw ({Math.round(((currentSit.carYaw || 0) * 180) / Math.PI)}°)
                    </label>
                    <input
                      type="range"
                      min={-3.14}
                      max={3.14}
                      step={0.05}
                      value={currentSit.carYaw || 0}
                      onChange={(e) =>
                        updateCurrentSituation({ carYaw: parseFloat(e.target.value) })
                      }
                      className="w-full mt-2 accent-sky-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400">
                      Car X ({currentSit.carPos.x.toFixed(0)}m)
                    </label>
                    <input
                      type="range"
                      min={-38}
                      max={38}
                      step={1}
                      value={currentSit.carPos.x}
                      onChange={(e) =>
                        updateCurrentSituation({
                          carPos: { ...currentSit.carPos, x: parseFloat(e.target.value) },
                        })
                      }
                      className="w-full accent-sky-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400">
                      Car Y ({currentSit.carPos.y.toFixed(1)}m)
                    </label>
                    <input
                      type="range"
                      min={CAR_HALF_H}
                      max={23}
                      step={0.5}
                      value={currentSit.carPos.y}
                      onChange={(e) =>
                        updateCurrentSituation({
                          carPos: { ...currentSit.carPos, y: parseFloat(e.target.value) },
                        })
                      }
                      className="w-full accent-sky-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400">
                      Car Z ({currentSit.carPos.z.toFixed(0)}m)
                    </label>
                    <input
                      type="range"
                      min={-52}
                      max={52}
                      step={1}
                      value={currentSit.carPos.z}
                      onChange={(e) =>
                        updateCurrentSituation({
                          carPos: { ...currentSit.carPos, z: parseFloat(e.target.value) },
                        })
                      }
                      className="w-full accent-sky-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400">
                      Starting Boost ({currentSit.startBoost})
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={currentSit.startBoost}
                      onChange={(e) =>
                        updateCurrentSituation({ startBoost: parseInt(e.target.value, 10) })
                      }
                      className="w-full accent-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400">
                      Timer ({currentSit.timeLimit === 0 ? '∞' : `${currentSit.timeLimit}s`})
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={25}
                      step={1}
                      value={currentSit.timeLimit}
                      onChange={(e) =>
                        updateCurrentSituation({ timeLimit: parseInt(e.target.value, 10) })
                      }
                      className="w-full accent-amber-400"
                    />
                  </div>
                </div>
              </div>

              {/* Ball Position & Launch Vector */}
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col gap-3">
                <h4 className="text-xs font-mono uppercase tracking-wider text-amber-400">
                  Ball Position &amp; Velocity Vector
                </h4>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400">
                      Ball X ({currentSit.ballPos.x.toFixed(0)}m)
                    </label>
                    <input
                      type="range"
                      min={-38}
                      max={38}
                      step={1}
                      value={currentSit.ballPos.x}
                      onChange={(e) =>
                        updateCurrentSituation({
                          ballPos: { ...currentSit.ballPos, x: parseFloat(e.target.value) },
                        })
                      }
                      className="w-full accent-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400">
                      Ball Y ({currentSit.ballPos.y.toFixed(1)}m)
                    </label>
                    <input
                      type="range"
                      min={BALL_RADIUS}
                      max={21}
                      step={0.5}
                      value={currentSit.ballPos.y}
                      onChange={(e) =>
                        updateCurrentSituation({
                          ballPos: { ...currentSit.ballPos, y: parseFloat(e.target.value) },
                        })
                      }
                      className="w-full accent-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400">
                      Ball Z ({currentSit.ballPos.z.toFixed(0)}m)
                    </label>
                    <input
                      type="range"
                      min={-52}
                      max={52}
                      step={1}
                      value={currentSit.ballPos.z}
                      onChange={(e) =>
                        updateCurrentSituation({
                          ballPos: { ...currentSit.ballPos, z: parseFloat(e.target.value) },
                        })
                      }
                      className="w-full accent-amber-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400">
                      Vel X ({currentSit.ballVel.x.toFixed(0)} m/s)
                    </label>
                    <input
                      type="range"
                      min={-30}
                      max={30}
                      step={1}
                      value={currentSit.ballVel.x}
                      onChange={(e) =>
                        updateCurrentSituation({
                          ballVel: { ...currentSit.ballVel, x: parseFloat(e.target.value) },
                        })
                      }
                      className="w-full accent-emerald-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400">
                      Vel Y ({currentSit.ballVel.y.toFixed(0)} m/s)
                    </label>
                    <input
                      type="range"
                      min={-15}
                      max={22}
                      step={1}
                      value={currentSit.ballVel.y}
                      onChange={(e) =>
                        updateCurrentSituation({
                          ballVel: { ...currentSit.ballVel, y: parseFloat(e.target.value) },
                        })
                      }
                      className="w-full accent-emerald-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400">
                      Vel Z ({currentSit.ballVel.z.toFixed(0)} m/s)
                    </label>
                    <input
                      type="range"
                      min={-30}
                      max={30}
                      step={1}
                      value={currentSit.ballVel.z}
                      onChange={(e) =>
                        updateCurrentSituation({
                          ballVel: { ...currentSit.ballVel, z: parseFloat(e.target.value) },
                        })
                      }
                      className="w-full accent-emerald-400"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={currentSit.unlimitedBoost}
                      onChange={(e) =>
                        updateCurrentSituation({ unlimitedBoost: e.target.checked })
                      }
                      className="accent-amber-500"
                    />
                    Unlimited Boost in this drill
                  </label>

                  <select
                    value={currentSit.goalObjective}
                    onChange={(e) =>
                      updateCurrentSituation({
                        goalObjective: e.target.value as TrainingSituation['goalObjective'],
                      })
                    }
                    className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200"
                  >
                    <option value="score_goal">Goal: Score in Net</option>
                    <option value="aerial_touch">Goal: Aerial Touch</option>
                    <option value="dribble_hold">Goal: Roof Dribble Carry</option>
                    <option value="wall_hit">Goal: Wall Hit</option>
                    <option value="recovery_land">Goal: Clean 4-Wheel Recovery</option>
                    <option value="flip_reset">Goal: Flip Reset</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive 2D Pitch Top-Down Mini-Map Visualizer for Situation */}
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-4">
            <div className="text-xs text-slate-400">
              <div className="font-mono text-slate-200 uppercase mb-1">
                2D Pitch Telemetry Preview
              </div>
              <div>
                Cyan Dot = Car Start ({currentSit.carPos.x}m, {currentSit.carPos.z}m) · Amber Dot = Ball ({currentSit.ballPos.x}m, {currentSit.ballPos.z}m)
              </div>
            </div>
            <svg
              viewBox="-45 -65 90 130"
              className="w-24 h-32 rounded border border-slate-800 bg-slate-900 shrink-0"
            >
              {/* Pitch boundary */}
              <rect
                x="-42"
                y="-60"
                width="84"
                height="120"
                fill="none"
                stroke="#334155"
                strokeWidth="2"
              />
              <line x1="-42" y1="0" x2="42" y2="0" stroke="#1e293b" strokeWidth="1.5" />
              <circle cx="0" cy="0" r="12" fill="none" stroke="#1e293b" strokeWidth="1.5" />
              {/* Orange Goal at +Z (bottom in SVG Y) */}
              <rect x="-11" y="60" width="22" height="4" fill="#f59e0b" />
              {/* Blue Goal at -Z (top in SVG Y) */}
              <rect x="-11" y="-64" width="22" height="4" fill="#38bdf8" />
              {/* Ball Velocity Arrow */}
              <line
                x1={currentSit.ballPos.x}
                y1={currentSit.ballPos.z}
                x2={currentSit.ballPos.x + currentSit.ballVel.x * 1.2}
                y2={currentSit.ballPos.z + currentSit.ballVel.z * 1.2}
                stroke="#10b981"
                strokeWidth="2.5"
              />
              {/* Car Dot */}
              <circle
                cx={currentSit.carPos.x}
                cy={currentSit.carPos.z}
                r="4"
                fill="#38bdf8"
              />
              {/* Ball Dot */}
              <circle
                cx={currentSit.ballPos.x}
                cy={currentSit.ballPos.z}
                r="4"
                fill="#f59e0b"
              />
            </svg>
          </div>
        </div>
      )}
    </div>
  );
};
