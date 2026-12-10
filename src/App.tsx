import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine, type UiEvent } from './engine/core/Engine';
import type { ArenaId, CarConfig, HudState, MatchResult, Settings } from './engine/game/types';
import { DEFAULT_BINDS } from './engine/game/types';
import { DEFAULT_ARENA, DEFAULT_CAR, ARENA_THEMES } from './data/cars';
import { MainMenu } from './ui/Menu';
import { Garage } from './ui/Garage';
import { HowToScreen, SettingsScreen } from './ui/SettingsScreen';
import { Hud } from './ui/Hud';
import { DebugPanel } from './ui/DebugPanel';
import { LoadingScreen, PauseOverlay, ResultScreen } from './ui/ResultScreen';

type Screen = 'menu' | 'garage' | 'settings' | 'howto' | 'playing' | 'paused' | 'result';

const DEFAULT_SETTINGS: Settings = {
  quality: 'high',
  bloom: true,
  shadows: true,
  motionBlur: false,
  cameraShake: 0.7,
  fov: 78,
  cameraDistance: 11,
  ballCam: true,
  invertPitch: false,
  volume: 0.7,
  sensitivity: 1,
  deadzone: 0.12,
  steerCurve: 1.2,
  airSensitivity: 1,
  binds: DEFAULT_BINDS,
  scoreLimit: 5,
  duration: 300,
};

/** Older saves do not have the input fields: merge them in. */
function normalizeSettings(saved?: Partial<Settings>): Settings {
  return { ...DEFAULT_SETTINGS, ...saved, binds: { ...DEFAULT_BINDS, ...saved?.binds } };
}

const INITIAL_HUD: HudState = {
  phase: 'countdown',
  timeLeft: 300,
  blueScore: 0,
  orangeScore: 0,
  playerBoost: 34,
  playerSpeed: 0,
  ballSpeed: 0,
  supersonic: false,
  playerBoosting: false,
  blueStats: { goals: 0, shots: 0, saves: 0, touches: 0, topSpeed: 0 },
  orangeStats: { goals: 0, shots: 0, saves: 0, touches: 0, topSpeed: 0 },
  ballCam: true,
  boost: 34,
  countdown: 0,
  overtime: false,
  lastEvent: '',
  eventKey: 0,
  carOnGround: true,
  ballIndicator: { x: 0, y: 0, visible: false },
  touchName: '',
};

const SAVE_KEY = 'phonk-league/v1';

interface SaveData {
  settings?: Partial<Settings>;
  car?: CarConfig;
  arena?: ArenaId;
  difficulty?: 'rookie' | 'pro' | 'legend';
}

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as SaveData;
  } catch {
    return {};
  }
}

export default function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const saved = useRef<SaveData>(loadSave());
  const [settings, setSettings] = useState<Settings>(normalizeSettings(saved.current.settings));
  const [car, setCar] = useState<CarConfig>(saved.current.car ?? DEFAULT_CAR);
  const [arena, setArena] = useState<ArenaId>(saved.current.arena ?? DEFAULT_ARENA);
  const [difficulty, setDifficulty] = useState<'rookie' | 'pro' | 'legend'>(saved.current.difficulty ?? 'pro');
  const [screen, setScreen] = useState<Screen>('menu');
  const screenRef = useRef<Screen>('menu');
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [goal, setGoal] = useState<{ team: 'blue' | 'orange'; label: string; key: number } | null>(null);
  const [countdown, setCountdown] = useState<{ value: number | 'GO'; key: number } | null>(null);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'good' | 'bad'; key: number } | null>(null);
  const [debugOpen, setDebugOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const timerRef = useRef<number[]>([]);
  const lastGoalRef = useRef(0);

  screenRef.current = screen;

  const later = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timerRef.current.push(id);
    return id;
  }, []);

  const pushToast = useCallback(
    (text: string, tone: 'info' | 'good' | 'bad' = 'info') => {
      setToast({ text, tone, key: Date.now() });
      later(() => setToast((t) => (t && t.text === text ? null : t)), 1900);
    },
    [later]
  );

  const handleEvent = useCallback(
    (event: UiEvent) => {
      const engine = engineRef.current;
      switch (event.type) {
        case 'goal': {
          lastGoalRef.current = Date.now();
          setGoal({ team: event.team, label: event.label, key: lastGoalRef.current });
          later(() => setGoal((g) => (g && g.key === lastGoalRef.current ? null : g)), 3800);
          break;
        }
        case 'countdown':
          setCountdown({ value: event.value, key: Date.now() });
          break;
        case 'go':
          setCountdown({ value: 'GO', key: Date.now() });
          later(() => setCountdown(null), 1000);
          break;
        case 'overtime':
          pushToast('OVERTIME // GOLDEN GOAL', 'info');
          break;
        case 'save':
          pushToast(event.team === 'blue' ? 'SAVE' : 'BOT SAVE', event.team === 'blue' ? 'good' : 'bad');
          break;
        case 'shot':
          if (event.team === 'blue') pushToast('SHOT ON TARGET', 'info');
          break;
        case 'demo':
          pushToast(event.team === 'blue' ? 'YOU WERE DEMOED' : 'DEMOLITION!', event.team === 'blue' ? 'bad' : 'good');
          break;
        case 'end':
          setResult(event.result);
          later(() => setScreen('result'), 1200);
          break;
        default:
          break;
      }
      void engine;
    },
    [later, pushToast]
  );

  const handlerRef = useRef(handleEvent);
  handlerRef.current = handleEvent;

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;
    const engine = new GameEngine({
      container,
      settings,
      carConfig: car,
      arena,
      onHud: (h) => setHud(h),
      onEvent: (e) => handlerRef.current(e),
    });
    engineRef.current = engine;
    engine.onPauseRequest(() => togglePauseRef.current());
    engine.setView('menu');
    const t = window.setTimeout(() => setLoaded(true), 650);
    return () => {
      window.clearTimeout(t);
      timerRef.current.forEach((id) => window.clearTimeout(id));
      engine.dispose();
      engineRef.current = null;
    };
    // engine is created once; later updates flow through the setters below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.updateSettings(settings);
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ settings, car, arena, difficulty }));
    } catch {
      /* storage may be blocked */
    }
  }, [settings, car, arena, difficulty]);

  useEffect(() => {
    engineRef.current?.setCarConfig(car);
  }, [car]);

  useEffect(() => {
    engineRef.current?.applyArena(arena);
  }, [arena]);

  useEffect(() => {
    if (screen === 'garage') engineRef.current?.setView('garage');
    else if (screen === 'menu' || screen === 'settings' || screen === 'howto') engineRef.current?.setView('menu');
  }, [screen]);

  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (screenRef.current === 'playing') {
      engine.setPaused(true);
      setScreen('paused');
    } else if (screenRef.current === 'paused') {
      engine.setPaused(false);
      setScreen('playing');
    }
  }, []);
  const togglePauseRef = useRef(togglePause);
  togglePauseRef.current = togglePause;

  const startMatch = useCallback(
    (opts?: { arena?: ArenaId; difficulty?: 'rookie' | 'pro' | 'legend'; training?: boolean }) => {
      const engine = engineRef.current;
      if (!engine) return;
      const chosenArena = opts?.arena ?? arena;
      const chosenDiff = opts?.difficulty ?? difficulty;
      if (opts?.arena) setArena(opts.arena);
      if (opts?.difficulty) setDifficulty(opts.difficulty);
      timerRef.current.forEach((id) => window.clearTimeout(id));
      timerRef.current = [];
      setResult(null);
      setGoal(null);
      setCountdown(null);
      setToast(null);
      engine.enableAudio();
      engine.startMatch({
        arena: chosenArena,
        difficulty: chosenDiff,
        duration: settings.duration,
        scoreLimit: settings.scoreLimit,
        carConfig: car,
        training: opts?.training,
      });
      if (opts?.training) setDebugOpen(true);
      setScreen('playing');
    },
    [arena, difficulty, settings.duration, settings.scoreLimit, car]
  );

  const goMenu = useCallback(() => {
    engineRef.current?.leaveMatch(true);
    engineRef.current?.setPaused(false);
    setScreen('menu');
    setResult(null);
    setGoal(null);
    setCountdown(null);
  }, []);

  const goGarage = useCallback(() => {
    engineRef.current?.leaveMatch(false);
    engineRef.current?.setPaused(false);
    setResult(null);
    setScreen('garage');
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        const s = screenRef.current;
        if (s === 'garage' || s === 'settings' || s === 'howto') {
          e.preventDefault();
          setScreen('menu');
        }
      }
      if (e.code === 'F3') {
        e.preventDefault();
        setDebugOpen((v) => !v);
        return;
      }
      if (e.code === 'Enter') {
        if (screenRef.current === 'menu') {
          e.preventDefault();
          startMatch();
        } else if (screenRef.current === 'paused') {
          e.preventDefault();
          setScreen('playing');
          engineRef.current?.setPaused(false);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [startMatch]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button')) {
        const engine = engineRef.current;
        if (engine && !engine.audio.ready) engine.enableAudio();
        engine?.audio.uiClick();
      }
    };
    window.addEventListener('click', onClick);
    return () => window.removeEventListener('click', onClick);
  }, []);

  void ARENA_THEMES[arena];

  return (
    <>
      <div className="stage" ref={stageRef} />
      <div className="vignette" />
      <div className="scanlines" />

      <div className="shell">
        {screen === 'menu' && (
          <MainMenu
            car={car}
            arena={arena}
            difficulty={difficulty}
            duration={settings.duration}
            scoreLimit={settings.scoreLimit}
            onPlay={(opts) => startMatch(opts)}
            onGarage={() => setScreen('garage')}
            onSettings={() => setScreen('settings')}
            onHowTo={() => setScreen('howto')}
            onTraining={() => startMatch({ training: true })}
            onArenaPreview={(a) => setArena(a)}
          />
        )}
        {screen === 'garage' && (
          <Garage car={car} onChange={setCar} onBack={() => setScreen('menu')} onLockIn={() => setScreen('menu')} />
        )}
        {screen === 'settings' && (
          <SettingsScreen
            settings={settings}
            onChange={setSettings}
            onBack={() => setScreen('menu')}
            onDefaults={() => setSettings({ ...DEFAULT_SETTINGS })}
          />
        )}
        {screen === 'howto' && <HowToScreen binds={settings.binds} onBack={() => setScreen('menu')} />}
      </div>

      {(screen === 'playing' || screen === 'paused') && (
        <Hud hud={{ ...hud, ballCam: engineRef.current?.ballCam ?? hud.ballCam }} countdown={countdown} goal={goal} onPause={togglePause} />
      )}

      {debugOpen && (screen === 'playing' || screen === 'paused') && (
        <DebugPanel engine={engineRef.current} onClose={() => setDebugOpen(false)} />
      )}

      {toast && (
        <div className={`toast ${toast.tone}`} key={toast.key}>
          {toast.text}
        </div>
      )}

      {screen === 'paused' && (
        <PauseOverlay
          onResume={() => {
            engineRef.current?.setPaused(false);
            setScreen('playing');
          }}
          onRestart={() => {
            engineRef.current?.restartMatch();
            engineRef.current?.setPaused(false);
            setResult(null);
            setGoal(null);
            setScreen('playing');
          }}
          onQuit={goMenu}
        />
      )}

      {screen === 'result' && result && (
        <ResultScreen
          result={result}
          onRematch={() => startMatch()}
          onGarage={goGarage}
          onMenu={goMenu}
        />
      )}

      <LoadingScreen done={loaded} />
    </>
  );
}
