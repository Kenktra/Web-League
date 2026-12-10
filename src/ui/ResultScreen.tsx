import type { MatchResult } from '../engine/game/types';

export function ResultScreen({
  result,
  onRematch,
  onGarage,
  onMenu,
}: {
  result: MatchResult;
  onRematch: () => void;
  onGarage: () => void;
  onMenu: () => void;
}) {
  const win = result.win;
  return (
    <div className={`result ${win ? '' : 'lose'}`}>
      <div className="result-card">
        <div className="eyebrow">{win ? 'VICTORY CONFIRMED' : 'MATCH LOST'} // {result.overtime ? 'OVERTIME' : 'FULL TIME'}</div>
        <div className="result-hero">
          <h1>{win ? 'WIN' : 'LOSS'}</h1>
          <div className="result-score">
            <em>{String(result.blueScore).padStart(2, '0')}</em> — <b>{String(result.orangeScore).padStart(2, '0')}</b>
          </div>
        </div>
        <div className="rule" />
        <div className="result-stats">
          <div className="result-stat">
            <span>SHOTS</span>
            <b>{result.shots}</b>
          </div>
          <div className="result-stat">
            <span>SAVES</span>
            <b>{result.saves}</b>
          </div>
          <div className="result-stat">
            <span>TOUCHES</span>
            <b>{result.touches}</b>
          </div>
          <div className="result-stat">
            <span>TOP SPEED</span>
            <b>{result.topSpeed}<small style={{ fontSize: 12 }}> km/h</small></b>
          </div>
          <div className="result-stat">
            <span>BOOST USED</span>
            <b>{result.boostUsed}</b>
          </div>
        </div>
        <div className="result-actions">
          <button className="btn primary" onClick={onRematch}>REMATCH ▸</button>
          <button className="btn" onClick={onGarage}>GARAGE</button>
          <button className="btn ghost" onClick={onMenu}>MAIN MENU</button>
        </div>
        <div className="mono" style={{ marginTop: 14 }}>
          {win ? 'RANK POINTS +18' : 'RANK POINTS -12'} // SEASON 01
        </div>
      </div>
    </div>
  );
}

export function PauseOverlay({
  onResume,
  onRestart,
  onQuit,
}: {
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}) {
  return (
    <div className="overlay">
      <div className="panel pause-card">
        <div className="eyebrow">MATCH SUSPENDED</div>
        <h2>PAUSED</h2>
        <div className="rule" />
        <div className="pause-actions">
          <button className="btn primary" onClick={onResume}>RESUME ▸ <span className="kbd">ESC</span></button>
          <button className="btn" onClick={onRestart}>RESTART MATCH</button>
          <button className="btn ghost" onClick={onQuit}>QUIT TO MENU</button>
        </div>
        <div className="note" style={{ marginTop: 18 }}>
          Ball cam: <b>C</b> · Powerslide: <b>CTRL</b> · Air roll: <b>Q / E</b> · Reset car: <b>R</b>
        </div>
      </div>
    </div>
  );
}

export function LoadingScreen({ done }: { done: boolean }) {
  return (
    <div className={`loading ${done ? 'done' : ''}`}>
      <div className="loading-inner">
        <div className="eyebrow">TURBO CAR SOCCER</div>
        <h1>PHONK<br />LEAGUE</h1>
        <div className="bar"><i style={{ width: done ? '100%' : '62%' }} /></div>
        <div className="pct">
          <span>BUILDING ARENA</span>
          <span>{done ? '100%' : '62%'}</span>
        </div>
      </div>
    </div>
  );
}
