import { useState } from 'react';
import { ARENA_THEMES, CAR_PRESETS } from '../data/cars';
import type { ArenaId, CarConfig } from '../engine/game/types';

interface MenuProps {
  car: CarConfig;
  arena: ArenaId;
  difficulty: 'rookie' | 'pro' | 'legend';
  duration: number;
  scoreLimit: number;
  onPlay: (opts: { arena: ArenaId; difficulty: 'rookie' | 'pro' | 'legend' }) => void;
  onGarage: () => void;
  onSettings: () => void;
  onHowTo: () => void;
  onTraining: () => void;
  onArenaPreview: (arena: ArenaId) => void;
}

const ARENA_ORDER: ArenaId[] = ['docks', 'sunset', 'cryo'];

export function MainMenu({ car, arena, difficulty, duration, scoreLimit, onPlay, onGarage, onSettings, onHowTo, onTraining, onArenaPreview }: MenuProps) {
  const [setup, setSetup] = useState(false);
  const [pickArena, setPickArena] = useState<ArenaId>(arena);
  const [pickDiff, setPickDiff] = useState(difficulty);
  const preset = CAR_PRESETS.find((p) => p.id === car.model) ?? CAR_PRESETS[0];
  const theme = ARENA_THEMES[arena];

  return (
    <div className="menu">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">PL</div>
          <div className="brand-text">
            PHONK
            <small>LEAGUE // TURBO CAR SOCCER</small>
          </div>
        </div>
        <div className="topbar-right">
          <div className="chip on">SEASON <b>01</b></div>
          <div className="status">
            <span className="dot" /> SERVER LINK STABLE
          </div>
        </div>
      </header>

      <div className="menu-main">
        <div className="menu-left">
          <div className="eyebrow">NEON ARENA FOOTBALL // 1 V 1</div>
          <h1 className="hero-title">
            PHONK
            <em>LEAGUE</em>
          </h1>
          <p className="hero-sub">
            Drive. Jump. Flip. Boost. Score. A five-minute car-soccer duel in a neon bowl, against a machine that
            actually plays back.
          </p>
          <nav className="menu-nav">
            <button className="menu-item primary" onClick={() => setSetup(true)}>
              <span className="idx">01</span>
              <span className="label">PLAY</span>
              <span className="hint">START MATCH</span>
            </button>
            <button className="menu-item" onClick={onGarage}>
              <span className="idx">02</span>
              <span className="label">GARAGE</span>
              <span className="hint">{preset.name}</span>
            </button>
            <button className="menu-item" onClick={onSettings}>
              <span className="idx">03</span>
              <span className="label">SETTINGS</span>
              <span className="hint">GRAPHICS / AUDIO</span>
            </button>
            <button className="menu-item" onClick={onHowTo}>
              <span className="idx">04</span>
              <span className="label">HOW TO PLAY</span>
              <span className="hint">CONTROLS</span>
            </button>
            <button className="menu-item" onClick={onTraining}>
              <span className="idx">05</span>
              <span className="label">TRAINING</span>
              <span className="hint">PHYSICS LAB</span>
            </button>
          </nav>
        </div>

        <div className="menu-side">
          <div className="panel spec-card">
            <div className="spec-car">
              <h3>{preset.name}</h3>
              <span>{preset.klass} CLASS</span>
            </div>
            <div className="rule" />
            <div className="stat-row">
              <label>SPEED</label>
              <div className="stat-bar"><i style={{ width: `${preset.stats.speed}%` }} /></div>
              <span>{preset.stats.speed}</span>
            </div>
            <div className="stat-row">
              <label>ACCEL</label>
              <div className="stat-bar"><i style={{ width: `${preset.stats.accel}%` }} /></div>
              <span>{preset.stats.accel}</span>
            </div>
            <div className="stat-row">
              <label>HANDLE</label>
              <div className="stat-bar"><i style={{ width: `${preset.stats.handling}%` }} /></div>
              <span>{preset.stats.handling}</span>
            </div>
            <div className="spec-foot">
              <span className="chip on">{theme.name}</span>
              <span className="chip">{difficulty.toUpperCase()}</span>
              <span className="chip">{Math.round(duration / 60)}:00</span>
              {scoreLimit > 0 && <span className="chip">FIRST TO {scoreLimit}</span>}
            </div>
          </div>
        </div>
      </div>

      <footer className="ticker">
        <span>◤</span>
        <div className="ticker-track">
          <span>
            <b>ARENA</b> {theme.name}
          </span>
          <span className="sep">/</span>
          <span>
            <b>CAR</b> {preset.name}
          </span>
          <span className="sep">/</span>
          <span>
            <b>MODE</b> DUEL 1V1
          </span>
          <span className="sep">/</span>
          <span>
            <b>BOOST</b> 100 MAX
          </span>
          <span className="sep">/</span>
          <span>KEYBOARD OR GAMEPAD</span>
        </div>
        <span className="mono">© 2026 PHONK LEAGUE</span>
      </footer>

      {setup && (
        <div className="overlay" onClick={() => setSetup(false)}>
          <div className="panel settings-panel" style={{ width: 'min(760px, 94vw)' }} onClick={(e) => e.stopPropagation()}>
            <div className="panel-head">
              <div className="panel-title">MATCH SETUP</div>
              <div className="mono">1 V 1 // VS PHONK-BOT</div>
            </div>
            <div className="setup-grid">
              <div className="setup-section">
                <h4>ARENA</h4>
                <div className="arena-list">
                  {ARENA_ORDER.map((id) => {
                    const t = ARENA_THEMES[id];
                    return (
                      <button
                        key={id}
                        className={`arena-option ${pickArena === id ? 'active' : ''}`}
                        onClick={() => {
                          setPickArena(id);
                          onArenaPreview(id);
                        }}
                      >
                        <div
                          className="arena-thumb"
                          style={{ background: `linear-gradient(135deg, ${t.sky[1]}, ${t.fieldBase} 70%)`, boxShadow: `inset 0 0 18px ${t.accentA}55` }}
                        />
                        <div>
                          <h5>{t.name}</h5>
                          <p>{t.tagline}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="setup-section">
                <h4>OPPONENT</h4>
                <div className="diff-row">
                  {(['rookie', 'pro', 'legend'] as const).map((d) => (
                    <button key={d} className={pickDiff === d ? 'active' : ''} onClick={() => setPickDiff(d)}>
                      {d}
                      <small>{d === 'rookie' ? 'WARM-UP' : d === 'pro' ? 'RANKED' : 'INSANE'}</small>
                    </button>
                  ))}
                </div>
                <div className="rule" />
                <h4>RULES</h4>
                <div className="note">
                  {Math.round(duration / 60)} minute match{scoreLimit > 0 ? `, first to ${scoreLimit} wins` : ''}. Tied at
                  full time means golden-goal overtime. Boost pads respawn, collisions are real, and the bot will chase,
                  defend and flip on you.
                </div>
                <div className="spec-foot">
                  <span className="chip on">{theme.name}</span>
                  <span className="chip">{preset.name}</span>
                </div>
              </div>
            </div>
            <div className="settings-foot">
              <button className="btn ghost" onClick={() => setSetup(false)}>CANCEL</button>
              <button
                className="btn primary"
                onClick={() => {
                  setSetup(false);
                  onPlay({ arena: pickArena, difficulty: pickDiff });
                }}
              >
                KICK OFF ▸
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
