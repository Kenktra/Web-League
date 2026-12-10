import { CAR_PRESETS } from '../data/cars';
import type { CarConfig, FinishId } from '../engine/game/types';

interface GarageProps {
  car: CarConfig;
  onChange: (config: CarConfig) => void;
  onBack: () => void;
  onLockIn: () => void;
}

const COLORS = [
  '#00e5ff',
  '#0b6cff',
  '#7c5cff',
  '#ff2bd6',
  '#ff3b5c',
  '#ff6e1a',
  '#ffb800',
  '#7dff5a',
  '#12b886',
  '#e9f4ff',
  '#8aa2b6',
  '#1b2230',
  '#05070b',
  '#34495e',
];

function Swatches({ value, onPick }: { value: string; onPick: (c: string) => void }) {
  return (
    <div className="swatches">
      {COLORS.map((c) => (
        <button
          key={c}
          className={`swatch ${value.toLowerCase() === c.toLowerCase() ? 'active' : ''}`}
          style={{ background: c }}
          aria-label={c}
          onClick={() => onPick(c)}
        />
      ))}
    </div>
  );
}

export function Garage({ car, onChange, onBack, onLockIn }: GarageProps) {
  const preset = CAR_PRESETS.find((p) => p.id === car.model) ?? CAR_PRESETS[0];
  const set = (patch: Partial<CarConfig>) => onChange({ ...car, ...patch });

  return (
    <div className="menu">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">PL</div>
          <div className="brand-text">
            GARAGE
            <small>LIVERY BAY // BUILD 01</small>
          </div>
        </div>
        <div className="topbar-right">
          <span className="chip">PAINT FINISH <b>{car.finish.toUpperCase()}</b></span>
          <span className="chip on">BOOST <b>{car.boost.toUpperCase()}</b></span>
        </div>
      </header>

      <div className="garage">
        <div className="garage-list">
          {CAR_PRESETS.map((p) => (
            <button
              key={p.id}
              className={`car-card ${car.model === p.id ? 'active' : ''}`}
              onClick={() => onChange({ ...p.config })}
            >
              <div
                className="car-swatch"
                style={{ background: `linear-gradient(120deg, ${p.config.primary}, ${p.config.secondary})`, boxShadow: `0 0 18px ${p.config.accent}55` }}
              />
              <div style={{ flex: 1 }}>
                <h4>{p.name}</h4>
                <span>{p.klass} // SPD {p.stats.speed}</span>
              </div>
              <span className="mono">{car.model === p.id ? '◆' : ''}</span>
            </button>
          ))}
          <div className="panel" style={{ marginTop: 10, padding: 14 }}>
            <div className="field-label"><span>CLASS NOTE</span><span>{preset.klass}</span></div>
            <p className="note">{preset.tagline}</p>
          </div>
        </div>

        <div className="garage-center">
          <div className="garage-plate">
            <div className="eyebrow">SELECTED CHASSIS</div>
            <h2>{preset.name}</h2>
            <p>{preset.tagline}</p>
          </div>
          <div className="garage-actions">
            <button className="btn ghost" onClick={onBack}>◂ BACK</button>
            <button className="btn primary" onClick={onLockIn}>LOCK IN ▸</button>
          </div>
        </div>

        <div className="panel paint-panel" style={{ alignSelf: 'center', maxHeight: '100%', display: 'flex', flexDirection: 'column' }}>
          <div className="panel-head">
            <div className="panel-title">LIVERY</div>
            <div className="mono">07 SLOTS</div>
          </div>
          <div className="panel-body paint-wrap">
            <div>
              <div className="field-label"><span>PRIMARY PAINT</span><span>{car.primary}</span></div>
              <Swatches value={car.primary} onPick={(primary) => set({ primary })} />
            </div>
            <div>
              <div className="field-label"><span>ACCENT / LIVERY</span><span>{car.accent}</span></div>
              <Swatches value={car.accent} onPick={(accent) => set({ accent })} />
            </div>
            <div>
              <div className="field-label"><span>SECONDARY</span><span>{car.secondary}</span></div>
              <Swatches value={car.secondary} onPick={(secondary) => set({ secondary })} />
            </div>
            <div>
              <div className="field-label"><span>BOOST FLAME</span><span>{car.boost}</span></div>
              <Swatches value={car.boost} onPick={(boost) => set({ boost })} />
            </div>
            <div>
              <div className="field-label"><span>FINISH</span><span>{car.finish}</span></div>
              <div className="seg">
                {(['gloss', 'metal', 'matte'] as FinishId[]).map((f) => (
                  <button key={f} className={car.finish === f ? 'active' : ''} onClick={() => set({ finish: f })}>
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <div style={{ flex: 1 }}>
                <div className="field-label"><span>RIMS</span></div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {['#c9d6e4', '#2b3442', '#151b23', '#d9c9a8'].map((c) => (
                    <button
                      key={c}
                      className={`swatch ${car.wheel === c ? 'active' : ''}`}
                      style={{ background: c, width: 28, height: 28, aspectRatio: 'auto' }}
                      onClick={() => set({ wheel: c })}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
