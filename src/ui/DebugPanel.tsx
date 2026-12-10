import { useEffect, useState } from 'react';
import type { GameEngine } from '../engine/core/Engine';
import { runPhysicsTests, type PhysicsTest } from '../engine/game/selftest';
import { TUNE, TUNING_META, TUNING_REF, resetTuning, saveTuning } from '../engine/game/tuning';

interface DebugSnap {
  speed: number;
  kmh: number;
  boost: number;
  mode: string;
  jumps: number;
  canFlip: boolean;
  dodge: string;
  dodgeTime: number;
  spin: number;
  wheels: boolean[];
  resetFlash: number;
  powerslide: boolean;
  ballSpeed: number;
  ballSpin: number;
  ballPos: number[];
  carPos: number[];
  touches: number;
  training: boolean;
}

const fmt = (v: number, digits = 1): string => (Number.isFinite(v) ? v.toFixed(digits) : '--');

function Row({ k, v, accent }: { k: string; v: string; accent?: string }) {
  return (
    <div className="dbg-row">
      <span className="dbg-key">{k}</span>
      <span className="dbg-val" style={accent ? { color: accent } : undefined}>
        {v}
      </span>
    </div>
  );
}

/**
 * Live physics readout (F3) plus the deterministic test bench.
 * Values come straight from the simulation state, once every 100 ms.
 */
export function DebugPanel({ engine, onClose }: { engine: GameEngine | null; onClose: () => void }) {
  const [snap, setSnap] = useState<DebugSnap | null>(null);
  const [tests, setTests] = useState<PhysicsTest[] | null>(null);
  const [tuneOpen, setTuneOpen] = useState(false);

  useEffect(() => {
    if (!engine) return;
    const tick = () => setSnap((engine.debugSnapshot() as unknown as DebugSnap | null) ?? null);
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [engine]);

  return (
    <div className="debug-panel">
      <div className="dbg-head">
        <span>PHYSICS LAB</span>
        <button className="dbg-close" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>

      {snap ? (
        <div className="dbg-body">
          <Row k="SPEED" v={`${fmt(snap.speed, 2)} m/s  //  ${snap.kmh} km/h`} accent="#00e5ff" />
          <Row k="BOOST" v={`${fmt(snap.boost, 0)}`} />
          <Row k="STATE" v={snap.mode} accent={snap.mode === 'AIR' ? '#ffb800' : '#7dffb0'} />
          <Row k="JUMPS" v={`${snap.jumps} / 2`} />
          <Row k="FLIP" v={snap.canFlip ? 'READY' : 'USED'} accent={snap.canFlip ? '#7dffb0' : '#ff6e1a'} />
          <Row k="DODGE" v={`${snap.dodge}${snap.dodgeTime > 0 ? ` (${fmt(snap.dodgeTime, 2)}s)` : ''}`} />
          <Row k="ANG VEL" v={`${fmt(snap.spin, 2)} rad/s`} />
          <Row k="POWERSLIDE" v={snap.powerslide ? 'ON' : 'OFF'} />
          <Row k="FLIP RESET" v={snap.resetFlash > 0 ? `ACTIVE ${fmt(snap.resetFlash, 2)}s` : '--'} accent="#00e5ff" />
          <div className="dbg-row">
            <span className="dbg-key">WHEELS</span>
            <span className="dbg-wheels">
              {snap.wheels.map((on, i) => (
                <i key={i} className={on ? 'on' : ''} />
              ))}
              <em>4-wheel contact</em>
            </span>
          </div>
          <Row k="BALL" v={`${fmt(snap.ballSpeed, 1)} m/s  spin ${fmt(snap.ballSpin, 1)}`} />
          <Row k="BALL POS" v={snap.ballPos.join(' / ')} />
          <Row k="CAR POS" v={snap.carPos.join(' / ')} />
          <Row k="TOUCHES" v={`${snap.touches}`} />
          {snap.training && <Row k="MODE" v="TRAINING // R = BALL" accent="#ffb800" />}
        </div>
      ) : (
        <div className="dbg-empty">NO MATCH</div>
      )}

      <div className="dbg-actions">
        <button className="dbg-btn" onClick={() => engine?.resetBallToCenter()}>
          RESET BALL
        </button>
        <button className="dbg-btn primary" onClick={() => setTests(runPhysicsTests())}>
          RUN TESTS
        </button>
      </div>
      <div className="dbg-actions">
        <button className="dbg-btn" onClick={() => setTuneOpen((v) => !v)}>
          {tuneOpen ? 'HIDE TUNING' : 'TUNING'}
        </button>
        <button className="dbg-btn" onClick={() => { resetTuning(); setTuneOpen(true); }}>
          RESET TUNE
        </button>
      </div>

      {tuneOpen && (
        <div className="dbg-tune">
          {TUNING_META.map((m) => (
            <label className="dbg-tune-row" key={m.key}>
              <span>{m.label}</span>
              <input
                type="range"
                min={m.min}
                max={m.max}
                step={m.step}
                value={TUNE[m.key]}
                onChange={(e) => {
                  TUNE[m.key] = Number(e.target.value);
                  saveTuning();
                }}
              />
              <b>{TUNE[m.key].toFixed(m.step < 0.1 ? 2 : 1)}{m.unit}</b>
              {TUNING_REF[m.key] !== undefined && <em>RL {TUNING_REF[m.key]}</em>}
            </label>
          ))}
          <div className="dbg-tune-note">LIVE // physics reads these values every step</div>
        </div>
      )}

      {tests && (
        <div className="dbg-tests">
          <div className="dbg-tests-head">
            <span>{tests.filter((t) => t.pass).length} / {tests.length} PASS</span>
            <button className="dbg-close" onClick={() => setTests(null)} aria-label="Clear">
              ×
            </button>
          </div>
          {tests.map((t) => (
            <div key={t.name} className={`dbg-test ${t.pass ? 'pass' : 'fail'}`}>
              <span>{t.name}</span>
              <em>{t.detail}</em>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
