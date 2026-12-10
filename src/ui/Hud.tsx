import { memo, useEffect, useState } from 'react';
import type { HudState } from '../engine/game/types';

interface HudProps {
  hud: HudState;
  countdown: { value: number | 'GO'; key: number } | null;
  goal: { team: 'blue' | 'orange'; label: string; key: number } | null;
  onPause: () => void;
}

const fmt = (s: number): string => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

function BoostRing({ value, boosting }: { value: number; boosting: boolean }) {
  const r = 56;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className={`boost-gauge ${pct < 25 ? 'low' : ''} ${boosting ? 'boost' : ''}`}>
      <div className="boost-charge" />
      <svg viewBox="0 0 132 132">
        <circle cx="66" cy="66" r={r} fill="none" stroke="rgba(140,190,220,0.14)" strokeWidth="7" />
        <circle
          cx="66"
          cy="66"
          r={r}
          fill="none"
          stroke={pct < 25 ? '#ff3b5c' : '#00e5ff'}
          strokeWidth="7"
          strokeLinecap="butt"
          strokeDasharray={`${c}`}
          strokeDashoffset={c * (1 - pct / 100)}
          style={{ filter: 'drop-shadow(0 0 8px rgba(0,229,255,0.55))', transition: 'stroke-dashoffset 90ms linear' }}
        />
        {[0, 25, 50, 75].map((tick) => (
          <line
            key={tick}
            x1="66"
            y1="4"
            x2="66"
            y2={tick % 50 === 0 ? 12 : 9}
            stroke="rgba(220,245,255,0.35)"
            strokeWidth="1.5"
            transform={`rotate(${(tick / 100) * 360} 66 66)`}
          />
        ))}
      </svg>
      <div className="read">
        <b>{Math.round(pct)}</b>
        <span>BOOST</span>
      </div>
    </div>
  );
}

export const Hud = memo(function Hud({ hud, countdown, goal, onPause }: HudProps) {
  const [flash, setFlash] = useState(0);
  const [feed, setFeed] = useState<Array<{ id: number; text: string; tone: string }>>([]);
  const [board, setBoard] = useState(false);

  // Hold TAB for the full scoreboard.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setBoard(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setBoard(false);
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    if (!countdown) return;
    const t = setTimeout(() => undefined, 900);
    return () => clearTimeout(t);
  }, [countdown]);

  useEffect(() => {
    if (!goal) return;
    setFlash((n) => n + 1);
    const teamName = goal.team === 'blue' ? 'BLUE' : 'ORANGE';
    const id = Date.now();
    setFeed((f) => [{ id, text: `GOAL — ${teamName}`, tone: goal.team }, ...f].slice(0, 4));
    const t = setTimeout(() => setFeed((f) => f.filter((i) => i.id !== id)), 4200);
    return () => clearTimeout(t);
  }, [goal]);

  const speed = Math.round(hud.playerSpeed);
  const speedPct = Math.min(100, (speed / 230) * 100);
  const boost = hud.playerBoost;

  return (
    <div className="hud">
      <div className="hud-top">
        <div className="score-team blue">
          <div className="tag">BLUE</div>
          <div className="num">{String(hud.blueScore).padStart(2, '0')}</div>
        </div>
        <div className={`hud-clock ${hud.overtime ? 'overtime' : ''}`}>
          <div className="t">{fmt(hud.timeLeft)}</div>
          <div className="s">{hud.overtime ? 'GOLDEN GOAL' : hud.phase === 'goal' ? 'GOAL' : 'TIME'}</div>
        </div>
        <div className="score-team orange">
          <div className="tag">ORANGE</div>
          <div className="num">{String(hud.orangeScore).padStart(2, '0')}</div>
        </div>
      </div>

      <div className="hud-tr">
        <div className="hud-chip">
          <span className="ball" /> BALL <b>{Math.round(hud.ballSpeed)} KM/H</b>
        </div>
        <div className="hud-chip">
          CAM <b>{hud.ballCam ? 'BALL' : 'CAR'}</b>
        </div>
        <button className="hud-chip" style={{ pointerEvents: 'auto' }} onClick={onPause}>
          ESC <b>PAUSE</b>
        </button>
      </div>

      <div className="hud-left">
        <div className={`supersonic ${hud.supersonic ? 'on' : ''}`}>SUPERSONIC</div>
        <div className="speed-block">
          <div className="speed-num">{speed}</div>
          <div className="speed-unit">KM/H</div>
        </div>
        <div className="speed-bar">
          <i className={hud.supersonic ? 'hot' : ''} style={{ width: `${speedPct}%` }} />
        </div>
      </div>

      <div className="feed">
        {feed.map((f) => (
          <div key={f.id} className={`feed-item ${f.tone === 'orange' ? 'orange' : ''}`}>
            {f.text}
          </div>
        ))}
      </div>

      <div className="hud-right">
        <BoostRing value={boost} boosting={hud.playerBoosting} />
      </div>

      <div className="hint">
        <span className="kbd">W</span><span className="kbd">A</span><span className="kbd">S</span><span className="kbd">D</span>
        DRIVE
        <span className="kbd">SPACE</span> JUMP / FLIP
        <span className="kbd">SHIFT</span> BOOST
        <span className="kbd">CTRL</span> DRIFT
        <span className="kbd">C</span> BALL CAM
        <span className="kbd">TAB</span> SCOREBOARD
      </div>

      {board && (
        <div className="scoreboard">
          <div className="sb-head">
            <span>PHONK LEAGUE</span>
            <span>SCOREBOARD // HOLD TAB</span>
          </div>
          <div className="sb-row sb-labels">
            <span>TEAM</span><span>GOALS</span><span>SHOTS</span><span>SAVES</span><span>TOUCHES</span><span>TOP</span>
          </div>
          <div className="sb-row blue">
            <b>BLUE</b>
            <span>{hud.blueStats.goals}</span>
            <span>{hud.blueStats.shots}</span>
            <span>{hud.blueStats.saves}</span>
            <span>{hud.blueStats.touches}</span>
            <span>{hud.blueStats.topSpeed}</span>
          </div>
          <div className="sb-row orange">
            <b>ORANGE</b>
            <span>{hud.orangeStats.goals}</span>
            <span>{hud.orangeStats.shots}</span>
            <span>{hud.orangeStats.saves}</span>
            <span>{hud.orangeStats.touches}</span>
            <span>{hud.orangeStats.topSpeed}</span>
          </div>
          <div className="sb-foot">
            <span>{fmt(hud.timeLeft)}</span>
            <span>{hud.overtime ? 'GOLDEN GOAL' : 'REGULATION'}</span>
          </div>
        </div>
      )}

      {countdown && (
        <div className={`countdown ${countdown.value === 'GO' ? 'go' : ''}`} key={countdown.key}>
          <b>{countdown.value === 'GO' ? 'GO!' : countdown.value}</b>
        </div>
      )}

      {goal && flash > 0 && (
        <div className={`goal-banner ${goal.team === 'orange' ? 'orange' : ''}`} key={goal.key}>
          <div className="inner">
            <div className="kicker">PHONK LEAGUE // SCORE</div>
            <h2>{goal.label}</h2>
            <div className="line" />
          </div>
        </div>
      )}

      {hud.ballIndicator.visible && (
        <div
          className="ball-arrow"
          style={{
            left: `${50 + hud.ballIndicator.x * 44}%`,
            top: `${50 + hud.ballIndicator.y * 40}%`,
            transform: `translate(-50%, -50%) rotate(${Math.atan2(hud.ballIndicator.y, hud.ballIndicator.x) * (180 / Math.PI) + 45}deg)`,
          }}
        />
      )}
    </div>
  );
});
