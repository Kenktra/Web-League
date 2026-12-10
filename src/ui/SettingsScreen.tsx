import { useCallback, useEffect, useState } from 'react';
import type { BindAction, KeyBinds, Settings } from '../engine/game/types';
import { keyLabel } from '../engine/core/input';

const BIND_ROWS: { action: BindAction; label: string }[] = [
  { action: 'jump', label: 'JUMP / FLIP' },
  { action: 'boost', label: 'BOOST' },
  { action: 'drift', label: 'DRIFT' },
  { action: 'airLeft', label: 'AIR ROLL L' },
  { action: 'airRight', label: 'AIR ROLL R' },
  { action: 'ballCam', label: 'BALL CAM' },
  { action: 'reset', label: 'RESET' },
];

function Binds({ binds, onChange }: { binds: KeyBinds; onChange: (b: KeyBinds) => void }) {
  const [listening, setListening] = useState<BindAction | null>(null);
  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setListening(null);
        return;
      }
      const next = { ...binds };
      const previous = binds[listening];
      (Object.keys(next) as BindAction[]).forEach((k) => {
        if (next[k] === e.code) next[k] = previous;
      });
      next[listening] = e.code;
      onChange(next);
      setListening(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [listening, binds, onChange]);

  return (
    <div className="bind-grid">
      {BIND_ROWS.map(({ action, label }) => (
        <div className="bind-row" key={action}>
          <span>{label}</span>
          <button
            className={listening === action ? 'bind-key listening' : 'bind-key'}
            onClick={() => setListening(action)}
          >
            {listening === action ? 'PRESS…' : keyLabel(binds[action])}
          </button>
        </div>
      ))}
    </div>
  );
}

interface SettingsProps {
  settings: Settings;
  onChange: (s: Settings) => void;
  onBack: () => void;
  onDefaults: () => void;
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="setting">
      <label>
        {label}
        <span className="value">
          {value}
          {suffix}
        </span>
      </label>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ ['--fill' as string]: `${pct}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="setting">
      <label>{label}</label>
      <div className="seg">
        <button className={!on ? 'active' : ''} onClick={() => onChange(false)}>OFF</button>
        <button className={on ? 'active' : ''} onClick={() => onChange(true)}>ON</button>
      </div>
    </div>
  );
}

export function SettingsScreen({ settings, onChange, onBack, onDefaults }: SettingsProps) {
  const set = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });
  const setBinds = useCallback((binds: KeyBinds) => onChange({ ...settings, binds }), [onChange, settings]);
  return (
    <div className="modal-screen" style={{ flexDirection: 'column', justifyContent: 'center' }}>
      <div className="panel settings-panel">
        <div className="panel-head">
          <div className="panel-title">SETTINGS</div>
          <div className="mono">SYSTEM // DISPLAY // INPUT</div>
        </div>
        <div className="settings-body">
          <div className="settings-col">
            <h4>GRAPHICS</h4>
            <div className="setting">
              <label>QUALITY</label>
              <div className="seg">
                {(['low', 'medium', 'high', 'ultra'] as const).map((q) => (
                  <button key={q} className={settings.quality === q ? 'active' : ''} onClick={() => set({ quality: q })}>
                    {q.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>
            <Toggle label="BLOOM" on={settings.bloom} onChange={(bloom) => set({ bloom })} />
            <Toggle label="SHADOWS" on={settings.shadows} onChange={(shadows) => set({ shadows })} />
            <Slider label="CAMERA SHAKE" value={Math.round(settings.cameraShake * 100)} min={0} max={100} suffix="%" onChange={(v) => set({ cameraShake: v / 100 })} />
            <Slider label="FIELD OF VIEW" value={settings.fov} min={62} max={100} suffix="°" onChange={(fov) => set({ fov })} />
            <Slider label="CAMERA DISTANCE" value={settings.cameraDistance} min={7} max={17} step={0.5} suffix="m" onChange={(cameraDistance) => set({ cameraDistance })} />
            <h4 style={{ marginTop: 22 }}>AUDIO</h4>
            <Slider label="MASTER VOLUME" value={Math.round(settings.volume * 100)} min={0} max={100} suffix="%" onChange={(v) => set({ volume: v / 100 })} />
          </div>
          <div className="settings-col">
            <h4>GAMEPLAY</h4>
            <Toggle label="BALL CAM DEFAULT" on={settings.ballCam} onChange={(ballCam) => set({ ballCam })} />
            <Toggle label="INVERT AIR PITCH" on={settings.invertPitch} onChange={(invertPitch) => set({ invertPitch })} />
            <Slider label="STEERING SENSITIVITY" value={Number(settings.sensitivity.toFixed(2))} min={0.6} max={1.6} step={0.05} suffix="×" onChange={(sensitivity) => set({ sensitivity })} />
            <Slider label="AIR SENSITIVITY" value={Number(settings.airSensitivity.toFixed(2))} min={0.5} max={1.8} step={0.05} suffix="×" onChange={(airSensitivity) => set({ airSensitivity })} />
            <Slider label="STICK DEADZONE" value={Number(settings.deadzone.toFixed(2))} min={0} max={0.35} step={0.01} onChange={(deadzone) => set({ deadzone })} />
            <Slider label="STICK CURVE" value={Number(settings.steerCurve.toFixed(2))} min={0.8} max={2} step={0.05} suffix="×" onChange={(steerCurve) => set({ steerCurve })} />
            <div className="setting">
              <label>MATCH LENGTH</label>
              <div className="seg">
                {[120, 180, 300, 480].map((d) => (
                  <button key={d} className={settings.duration === d ? 'active' : ''} onClick={() => set({ duration: d })}>
                    {d / 60}M
                  </button>
                ))}
              </div>
            </div>
            <div className="setting">
              <label>SCORE LIMIT</label>
              <div className="seg">
                {[0, 3, 5, 7].map((d) => (
                  <button key={d} className={settings.scoreLimit === d ? 'active' : ''} onClick={() => set({ scoreLimit: d })}>
                    {d === 0 ? 'OFF' : d}
                  </button>
                ))}
              </div>
            </div>
            <h4 style={{ marginTop: 22 }}>KEY BINDINGS</h4>
            <Binds binds={settings.binds} onChange={setBinds} />
            <h4 style={{ marginTop: 22 }}>NOTES</h4>
            <p className="note">
              Changing quality rebuilds the stadium. If the frame rate drops below 45 FPS the renderer lowers its
              resolution automatically. Bloom is only available on HIGH and ULTRA.
            </p>
          </div>
        </div>
        <div className="settings-foot">
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn ghost" onClick={onBack}>◂ BACK</button>
            <button className="btn ghost" onClick={onDefaults}>DEFAULTS</button>
          </div>
          <button className="btn primary" onClick={onBack}>APPLY</button>
        </div>
      </div>
    </div>
  );
}

export function HowToScreen({ onBack, binds }: { onBack: () => void; binds: KeyBinds }) {
  const keys: Array<[string, string[]]> = [
    ['Accelerate', ['W', '↑']],
    ['Reverse / brake', ['S', '↓']],
    ['Steer', ['A', 'D']],
    ['Jump', [keyLabel(binds.jump)]],
    ['Double jump / flip', [`${keyLabel(binds.jump)} ×2`]],
    ['Boost', [keyLabel(binds.boost)]],
    ['Drift / powerslide', [keyLabel(binds.drift)]],
    ['Air roll', [keyLabel(binds.airLeft), keyLabel(binds.airRight)]],
    ['Air roll (pad)', ['RS']],
    ['Air pitch', ['W', 'S', 'LS']],
    ['Ball camera', [keyLabel(binds.ballCam)]],
    ['Reset position', [keyLabel(binds.reset)]],
    ['Pause', ['ESC']],
  ];
  return (
    <div className="modal-screen">
      <div className="panel settings-panel" style={{ width: 'min(880px, 100%)' }}>
        <div className="panel-head">
          <div className="panel-title">HOW TO PLAY</div>
          <div className="mono">KEYBOARD / GAMEPAD</div>
        </div>
        <div className="howto-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div>
            <div className="eyebrow" style={{ marginBottom: 8 }}>CONTROLS</div>
            {keys.map(([label, ks]) => (
              <div className="keyrow" key={label}>
                <b>{label}</b>
                <div className="keys">
                  {ks.map((k) => (
                    <span className="kbd" key={k}>{k}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div>
            <div className="eyebrow orange" style={{ marginBottom: 8 }}>MECHANICS</div>
            <p className="note" style={{ marginTop: 0 }}>
              <b style={{ color: '#e9f4ff' }}>KICKOFF.</b> The ball waits at centre until the countdown hits zero. Grab
              the big corner pads for 100 boost; the small pads give 12 and respawn fast.
            </p>
            <p className="note">
              <b style={{ color: '#e9f4ff' }}>FLIP.</b> Double-jump while holding a direction to flip. A front flip hits
              harder than a drive and sends the ball flying.
            </p>
            <p className="note">
              <b style={{ color: '#e9f4ff' }}>WALLS.</b> If you are fast enough you keep your grip up the curved
              walls. Boost, then steer.
            </p>
            <p className="note">
              <b style={{ color: '#e9f4ff' }}>BALL CAM.</b> C toggles between the car frame and the ball frame. Use the
              ball frame to defend and for aerials.
            </p>
            <p className="note">
              <b style={{ color: '#e9f4ff' }}>FLIP CANCEL.</b> During a front or back flip, push the stick the other way to
              stop the spin. That is the base of the half flip, the musty flick and the breezi flick.
            </p>
            <p className="note">
              <b style={{ color: '#e9f4ff' }}>BINDS.</b> Settings remaps jump, boost, drift, air roll, ball cam and reset.
              The right stick rolls the car on a gamepad.
            </p>
            <p className="note">
              <b style={{ color: '#e9f4ff' }}>BOOST.</b> Boosting past 120 km/h goes supersonic. A supersonic hit can
              demo the other car: it respawns after three seconds.
            </p>
          </div>
        </div>
        <div className="settings-foot">
          <div className="mono" style={{ alignSelf: 'center' }}>GAMEPAD: A JUMP · B BOOST · X DRIFT · Y BALL CAM · RS AIR ROLL</div>
          <button className="btn primary" onClick={onBack}>GOT IT ▸</button>
        </div>
      </div>
    </div>
  );
}
