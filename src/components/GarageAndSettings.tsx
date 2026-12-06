import React, { useState } from 'react';
import {
  AllSettings,
  ArenaThemeId,
  CarBodyId,
  ControlBindings,
  DecalId,
  GarageConfig,
  PaintFinishId,
  WheelModelId,
} from '../types/game';
import { ARENA_THEMES } from '../data/trainingData';
import {
  DEFAULT_GARAGE,
  DEFAULT_SETTINGS,
  exportAllSaveData,
  importAllSaveData,
} from '../utils/storage';

interface GarageViewProps {
  garage: GarageConfig;
  onChangeGarage: (next: GarageConfig) => void;
}

export const GarageView: React.FC<GarageViewProps> = ({
  garage,
  onChangeGarage,
}) => {
  const update = (patch: Partial<GarageConfig>) => {
    onChangeGarage({ ...garage, ...patch });
  };

  const colorPresets = [
    '#0ea5e9',
    '#2563eb',
    '#10b981',
    '#f59e0b',
    '#ef4444',
    '#ec4899',
    '#8b5cf6',
    '#f8fafc',
    '#1e293b',
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left 7 Cols: Vehicle Body, Paint, Wheels, Boost & Decal Customization */}
      <div className="lg:col-span-7 flex flex-col gap-5">
        <div className="p-5 rounded-xl bg-slate-900 border border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-display font-bold uppercase tracking-wide text-slate-100">
                1. Battle-Car Chassis Model
              </h3>
              <p className="text-xs text-slate-400">
                Changes update your live 3D vehicle in real time behind the menu.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onChangeGarage(DEFAULT_GARAGE)}
              className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
            >
              Reset Default Car
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                {
                  id: 'apex',
                  name: 'Apex Buggy',
                  desc: 'Octane-class angled nose & elevated spoiler wing.',
                },
                {
                  id: 'vanguard',
                  name: 'Vanguard Hatch',
                  desc: 'Fennec-class boxy rally silhouette matching OBB corners.',
                },
                {
                  id: 'striker',
                  name: 'Striker Coupe',
                  desc: 'Dominus-class flat wide paddle deck for power flicks.',
                },
              ] as { id: CarBodyId; name: string; desc: string }[]
            ).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => update({ bodyModel: b.id })}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  garage.bodyModel === b.id
                    ? 'bg-amber-500/15 border-amber-500 text-slate-100'
                    : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="font-display font-bold text-base uppercase text-amber-400">
                  {b.name}
                </div>
                <div className="text-xs text-slate-400 mt-1">{b.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Paint Finish, Colors & Decals */}
        <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-4">
          <h3 className="text-lg font-display font-bold uppercase tracking-wide text-slate-100">
            2. Paint Finish, Decal &amp; Colorway
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Paint Material Finish
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(
                  ['metallic', 'glossy', 'matte', 'pearlescent', 'carbon'] as PaintFinishId[]
                ).map((finish) => (
                  <button
                    key={finish}
                    type="button"
                    onClick={() => update({ paintFinish: finish })}
                    className={`px-3 py-1.5 rounded-lg border text-xs capitalize cursor-pointer ${
                      garage.paintFinish === finish
                        ? 'bg-sky-500/20 border-sky-400 text-sky-300 font-semibold'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    {finish}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Chassis Decal Trim
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(['none', 'stripes', 'wings', 'tech'] as DecalId[]).map((decal) => (
                  <button
                    key={decal}
                    type="button"
                    onClick={() => update({ decal })}
                    className={`px-3 py-1.5 rounded-lg border text-xs capitalize cursor-pointer ${
                      garage.decal === decal
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-semibold'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    {decal}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Primary Body Color
              </label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {colorPresets.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Select primary color ${c}`}
                    onClick={() => update({ primaryColor: c })}
                    className={`w-7 h-7 rounded-md border-2 cursor-pointer ${
                      garage.primaryColor === c ? 'border-white scale-110' : 'border-slate-800'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Accent &amp; Decal Color
              </label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {colorPresets.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Select accent color ${c}`}
                    onClick={() => update({ accentColor: c })}
                    className={`w-7 h-7 rounded-md border-2 cursor-pointer ${
                      garage.accentColor === c ? 'border-white scale-110' : 'border-slate-800'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Wheels & Rocket Thruster Plume */}
        <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Wheel Rim Style &amp; Alloy Color
            </label>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {(
                ['apex_rim', 'turbine', 'cyber_disc', 'aerostar'] as WheelModelId[]
              ).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => update({ wheelModel: w })}
                  className={`px-2.5 py-1 rounded border text-xs uppercase cursor-pointer ${
                    garage.wheelModel === w
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  {w.replace('_', ' ')}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {['#f59e0b', '#38bdf8', '#f8fafc', '#10b981', '#f43f5e', '#94a3b8'].map(
                (c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Wheel color ${c}`}
                    onClick={() => update({ wheelColor: c })}
                    className={`w-6 h-6 rounded border cursor-pointer ${
                      garage.wheelColor === c ? 'border-white scale-110' : 'border-slate-800'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                )
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Rocket Boost Thruster Color
            </label>
            <div className="flex items-center gap-2 mt-2">
              {[
                { name: 'Solar Amber', hex: '#f59e0b' },
                { name: 'Plasma Cyan', hex: '#38bdf8' },
                { name: 'Crimson Flame', hex: '#f43f5e' },
                { name: 'Emerald Ion', hex: '#10b981' },
                { name: 'Void Violet', hex: '#a855f7' },
              ].map((b) => (
                <button
                  key={b.hex}
                  type="button"
                  title={b.name}
                  aria-label={`Boost color ${b.name}`}
                  onClick={() => update({ boostColor: b.hex, trailColor: b.hex })}
                  className={`w-8 h-8 rounded-lg border-2 cursor-pointer ${
                    garage.boostColor === b.hex ? 'border-white scale-110' : 'border-slate-800'
                  }`}
                  style={{ backgroundColor: b.hex }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right 5 Cols: 6 Competitive Arena Themes Selector */}
      <div className="lg:col-span-5 p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-4">
        <div>
          <h3 className="text-lg font-display font-bold uppercase tracking-wide text-slate-100">
            3. Competitive Arena Environment
          </h3>
          <p className="text-xs text-slate-400">
            Select from 6 high-visibility stadium lighting and surface themes.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          {ARENA_THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => update({ arenaTheme: theme.id as ArenaThemeId })}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                garage.arenaTheme === theme.id
                  ? 'bg-slate-800 border-amber-500 shadow-lg'
                  : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div>
                <div className="font-display font-bold text-base text-slate-100">
                  {theme.name}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {theme.description}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span
                  className="w-4 h-8 rounded-l border border-slate-700"
                  style={{ backgroundColor: theme.floorColor }}
                />
                <span
                  className="w-4 h-8 border-y border-slate-700"
                  style={{ backgroundColor: theme.blueAccent }}
                />
                <span
                  className="w-4 h-8 rounded-r border border-slate-700"
                  style={{ backgroundColor: theme.orangeAccent }}
                />
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

interface SettingsViewProps {
  settings: AllSettings;
  onChangeSettings: (next: AllSettings) => void;
  onResetAllData: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onChangeSettings,
  onResetAllData,
}) => {
  const [subTab, setSubTab] = useState<'gameplay' | 'camera' | 'controls' | 'data'>('gameplay');
  const [listeningKeyFor, setListeningKeyFor] = useState<keyof ControlBindings | null>(null);
  const [importText, setImportText] = useState('');
  const [dataMessage, setDataMessage] = useState<string | null>(null);

  const updateGameplay = (patch: Partial<AllSettings['gameplay']>) => {
    onChangeSettings({
      ...settings,
      gameplay: { ...settings.gameplay, ...patch },
    });
  };

  const updateCamera = (patch: Partial<AllSettings['camera']>) => {
    onChangeSettings({
      ...settings,
      camera: { ...settings.camera, ...patch },
    });
  };

  const handleKeyCapture = (actionKey: keyof ControlBindings) => {
    setListeningKeyFor(actionKey);
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      window.removeEventListener('keydown', onKeyDown, true);
      setListeningKeyFor(null);
      if (e.code === 'Escape') return;
      onChangeSettings({
        ...settings,
        controls: {
          ...settings.controls,
          [actionKey]: e.code,
        },
      });
    };
    window.addEventListener('keydown', onKeyDown, true);
  };

  // Detect duplicate keybinding conflicts
  const bindingValues = Object.entries(settings.controls);
  const findConflicts = (key: string, code: string) => {
    // Allow W/S to be shared between Ground Throttle and Air Pitch intentionally
    const allowedPairs = new Set([
      'throttleForward:pitchDown',
      'pitchDown:throttleForward',
      'throttleReverse:pitchUp',
      'pitchUp:throttleReverse',
    ]);
    return bindingValues.filter(
      ([otherKey, otherCode]) =>
        otherKey !== key &&
        otherCode === code &&
        !allowedPairs.has(`${key}:${otherKey}`)
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          {(
            [
              { id: 'gameplay', label: 'Gameplay & Physics' },
              { id: 'camera', label: 'Camera (FOV / Stiffness)' },
              { id: 'controls', label: 'Controls & Keybindings' },
              { id: 'data', label: 'Save Data & Backup' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-4 py-2 rounded-lg text-xs font-mono uppercase tracking-wider cursor-pointer transition-colors ${
                subTab === t.id
                  ? 'bg-amber-500 text-slate-950 font-bold'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onChangeSettings(DEFAULT_SETTINGS)}
          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
        >
          Restore All Default Settings
        </button>
      </div>

      {subTab === 'gameplay' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-4">
            <h4 className="text-sm font-mono uppercase text-amber-400">
              Sensitivities &amp; Deadzones
            </h4>

            {[
              {
                label: 'Steering Sensitivity',
                val: settings.gameplay.steeringSensitivity,
                min: 0.5,
                max: 3.0,
                step: 0.05,
                key: 'steeringSensitivity' as const,
              },
              {
                label: 'Aerial Sensitivity',
                val: settings.gameplay.aerialSensitivity,
                min: 0.5,
                max: 3.0,
                step: 0.05,
                key: 'aerialSensitivity' as const,
              },
              {
                label: 'Air Roll Rotation Sensitivity',
                val: settings.gameplay.rotationSensitivity,
                min: 0.5,
                max: 3.0,
                step: 0.05,
                key: 'rotationSensitivity' as const,
              },
              {
                label: 'Controller Stick Deadzone',
                val: settings.gameplay.controllerDeadzone,
                min: 0.05,
                max: 0.35,
                step: 0.01,
                key: 'controllerDeadzone' as const,
              },
              {
                label: 'Dodge / Flip Deadzone',
                val: settings.gameplay.dodgeDeadzone,
                min: 0.2,
                max: 0.9,
                step: 0.05,
                key: 'dodgeDeadzone' as const,
              },
            ].map((item) => (
              <div key={item.key}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">{item.label}</span>
                  <span className="font-mono text-amber-400 tabular-nums">
                    {item.val.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={item.min}
                  max={item.max}
                  step={item.step}
                  value={item.val}
                  onChange={(e) =>
                    updateGameplay({ [item.key]: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-500"
                />
              </div>
            ))}
          </div>

          <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-4">
            <h4 className="text-sm font-mono uppercase text-sky-400">
              Training Mutators &amp; Visual Helpers
            </h4>

            {[
              {
                label: 'Simulation Game Speed (Slow-Mo Practice)',
                val: settings.gameplay.gameSpeed,
                min: 0.25,
                max: 1.5,
                step: 0.05,
                key: 'gameSpeed' as const,
                unit: 'x',
              },
              {
                label: 'Ball Bounciness Multiplier',
                val: settings.gameplay.ballBounciness,
                min: 0.5,
                max: 1.5,
                step: 0.05,
                key: 'ballBounciness' as const,
                unit: 'x',
              },
              {
                label: 'Arena Gravity Multiplier',
                val: settings.gameplay.gravityMultiplier,
                min: 0.5,
                max: 1.5,
                step: 0.05,
                key: 'gravityMultiplier' as const,
                unit: 'x',
              },
            ].map((item) => (
              <div key={item.key}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">{item.label}</span>
                  <span className="font-mono text-sky-400 tabular-nums">
                    {item.val.toFixed(2)}
                    {item.unit}
                  </span>
                </div>
                <input
                  type="range"
                  min={item.min}
                  max={item.max}
                  step={item.step}
                  value={item.val}
                  onChange={(e) =>
                    updateGameplay({ [item.key]: parseFloat(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </div>
            ))}

            <div className="flex flex-col gap-2.5 pt-2 border-t border-slate-800">
              {[
                {
                  label: 'Unlimited Boost in Free Play',
                  key: 'unlimitedBoostInFreePlay' as const,
                },
                {
                  label: 'Show 3D Ball Trajectory Prediction Arc',
                  key: 'showBallTrajectory' as const,
                },
                {
                  label: 'Show Car OBB Physics Hitbox Wireframe',
                  key: 'showHitboxWireframe' as const,
                },
                {
                  label: 'Camera Shake on Goal & Heavy Impacts',
                  key: 'cameraShake' as const,
                },
              ].map((toggle) => (
                <label
                  key={toggle.key}
                  className="flex items-center justify-between text-xs text-slate-200 cursor-pointer"
                >
                  <span>{toggle.label}</span>
                  <input
                    type="checkbox"
                    checked={settings.gameplay[toggle.key]}
                    onChange={(e) =>
                      updateGameplay({ [toggle.key]: e.target.checked })
                    }
                    className="w-4 h-4 accent-amber-500"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'camera' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-4">
            <h4 className="text-sm font-mono uppercase text-amber-400">
              Pro Camera Geometry
            </h4>

            {[
              {
                label: 'Field of View (FOV)',
                val: settings.camera.fov,
                min: 70,
                max: 110,
                step: 1,
                key: 'fov' as const,
                unit: '°',
              },
              {
                label: 'Camera Distance',
                val: settings.camera.distance,
                min: 6,
                max: 16,
                step: 0.5,
                key: 'distance' as const,
                unit: 'm',
              },
              {
                label: 'Camera Height',
                val: settings.camera.height,
                min: 2,
                max: 7,
                step: 0.2,
                key: 'height' as const,
                unit: 'm',
              },
              {
                label: 'Camera Pitch Angle',
                val: settings.camera.angle,
                min: -15,
                max: 0,
                step: 0.5,
                key: 'angle' as const,
                unit: '°',
              },
            ].map((item) => (
              <div key={item.key}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">{item.label}</span>
                  <span className="font-mono text-amber-400 tabular-nums">
                    {item.val}
                    {item.unit}
                  </span>
                </div>
                <input
                  type="range"
                  min={item.min}
                  max={item.max}
                  step={item.step}
                  value={item.val}
                  onChange={(e) =>
                    updateCamera({ [item.key]: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-500"
                />
              </div>
            ))}
          </div>

          <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-4">
            <h4 className="text-sm font-mono uppercase text-sky-400">
              Damping, Stiffness &amp; Ball Cam Behavior
            </h4>

            {[
              {
                label: 'Camera Stiffness',
                val: settings.camera.stiffness,
                min: 0.1,
                max: 1.0,
                step: 0.05,
                key: 'stiffness' as const,
              },
              {
                label: 'Swivel Speed',
                val: settings.camera.swivelSpeed,
                min: 1,
                max: 10,
                step: 0.5,
                key: 'swivelSpeed' as const,
              },
              {
                label: 'Ball Cam Transition Speed',
                val: settings.camera.transitionSpeed,
                min: 0.5,
                max: 2.0,
                step: 0.1,
                key: 'transitionSpeed' as const,
              },
            ].map((item) => (
              <div key={item.key}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">{item.label}</span>
                  <span className="font-mono text-sky-400 tabular-nums">
                    {item.val.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={item.min}
                  max={item.max}
                  step={item.step}
                  value={item.val}
                  onChange={(e) =>
                    updateCamera({ [item.key]: parseFloat(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </div>
            ))}

            <label className="flex items-center justify-between text-xs text-slate-200 pt-2 border-t border-slate-800 cursor-pointer">
              <span>Start Situations with Ball Cam Enabled by Default</span>
              <input
                type="checkbox"
                checked={settings.camera.defaultBallCam}
                onChange={(e) =>
                  updateCamera({ defaultBallCam: e.target.checked })
                }
                className="w-4 h-4 accent-amber-500"
              />
            </label>
          </div>
        </div>
      )}

      {subTab === 'controls' && (
        <div className="p-5 rounded-xl bg-slate-900 border border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h4 className="text-sm font-mono uppercase text-amber-400">
                Keyboard &amp; Controller Bindings
              </h4>
              <p className="text-xs text-slate-400">
                Click any binding button and press a key to remap. Standard XInput / DualSense gamepads are automatically supported via the browser Gamepad API.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {(
              [
                { key: 'throttleForward', label: 'Drive Forward' },
                { key: 'throttleReverse', label: 'Brake / Reverse' },
                { key: 'steerLeft', label: 'Steer / Yaw Left' },
                { key: 'steerRight', label: 'Steer / Yaw Right' },
                { key: 'pitchDown', label: 'Air Pitch Down (Front Flip)' },
                { key: 'pitchUp', label: 'Air Pitch Up (Pull Back)' },
                { key: 'jump', label: 'Jump / Double Jump / Dodge' },
                { key: 'boost', label: 'Rocket Boost (or Right Mouse)' },
                { key: 'powerslide', label: 'Powerslide / Drift' },
                { key: 'airRoll', label: 'Free Air Roll Modifier' },
                { key: 'airRollLeft', label: 'Directional Air Roll Left' },
                { key: 'airRollRight', label: 'Directional Air Roll Right' },
                { key: 'ballCam', label: 'Toggle Ball Cam' },
                { key: 'resetShot', label: 'Instant Reset Situation' },
              ] as { key: keyof ControlBindings; label: string }[]
            ).map((item) => {
              const code = settings.controls[item.key];
              const conflicts = findConflicts(item.key, code);
              const isListening = listeningKeyFor === item.key;

              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between px-3.5 py-2 rounded-lg bg-slate-950/75 border border-slate-800"
                >
                  <div>
                    <div className="text-xs font-medium text-slate-200">
                      {item.label}
                    </div>
                    {conflicts.length > 0 && (
                      <div className="text-[10px] font-mono text-rose-400">
                        Conflict with {conflicts.map(([k]) => k).join(', ')}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleKeyCapture(item.key)}
                    className={`px-3 py-1 rounded font-mono text-xs cursor-pointer ${
                      isListening
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : conflicts.length > 0
                        ? 'bg-rose-950 border border-rose-500 text-rose-300'
                        : 'bg-slate-800 hover:bg-slate-700 text-sky-400'
                    }`}
                  >
                    {isListening ? 'Press any key...' : code}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'data' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-3">
            <h4 className="text-sm font-mono uppercase text-sky-400">
              Export / Backup Save Data
            </h4>
            <p className="text-xs text-slate-400">
              Copy or download your complete profile including custom training packs, statistics, garage presets, and keybindings.
            </p>
            <textarea
              readOnly
              rows={6}
              value={exportAllSaveData()}
              className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-300"
            />
          </div>

          <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-3">
            <h4 className="text-sm font-mono uppercase text-amber-400">
              Import or Reset Save Data
            </h4>
            <textarea
              rows={4}
              placeholder="Paste exported JSON save data here..."
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-200"
            />
            {dataMessage && (
              <div className="text-xs font-mono text-emerald-400">{dataMessage}</div>
            )}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  if (importAllSaveData(importText)) {
                    setDataMessage('Save data imported! Reloading state...');
                    window.location.reload();
                  } else {
                    setDataMessage('Invalid JSON save payload.');
                  }
                }}
                className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer"
              >
                Import Save JSON
              </button>

              <button
                type="button"
                onClick={onResetAllData}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs cursor-pointer"
              >
                Reset All Local Data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
