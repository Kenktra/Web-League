import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  AllSettings,
  BallState,
  BoostPad,
  BotCarState,
  CarState,
  GarageConfig,
  InputState,
  MechanicItem,
  PackProgress,
  PlayerStats,
  ReplayEvent,
  ReplayFrame,
  ReplaySession,
  TrainingModeId,
  TrainingPack,
  TrainingSituation,
  TutorialLesson,
} from './types/game';
import {
  ARENA_HALF_L,
  ARENA_HALF_W,
  ARENA_HEIGHT,
  applyGoalExplosionBlast,
  applySituationToState,
  CAR_HALF_H,
  clamp,
  createArenaBoostPads,
  createInitialBallState,
  createInitialCarState,
  freePlayBallInFront,
  freePlayBallOnRoof,
  freePlayPassToCar,
  freePlayPlaceCarSurface,
  freePlayPopBallUp,
  freePlayShootAtGoal,
  freePlayStartAirDribble,
  predictBallTrajectory,
  stepPhysics,
  toRocketLeagueKmh,
} from './game/physics';
import {
  BallRig,
  BoostPadsRig,
  buildArenaGroup,
  buildBallDirectionArrow,
  buildBattleCarMesh,
  buildBoostPadsRig,
  buildGhostCarMesh,
  buildGoalExplosionRig,
  buildGoalTargetsGroup,
  buildSoccerBallMesh,
  CarRig,
  GoalExplosionRig,
} from './game/meshes';
import {
  ARENA_THEMES,
  FREEPLAY_DEFAULT_SITUATION,
  MODE_PRESET_SITUATIONS,
} from './data/trainingData';
import {
  DEFAULT_GARAGE,
  DEFAULT_SETTINGS,
  DEFAULT_STATS,
  loadCompletedTutorials,
  loadCustomPacks,
  loadGarage,
  loadMechanicsProgress,
  loadPackProgress,
  loadSavedReplays,
  loadSettings,
  loadStats,
  resetAllSaveData,
  saveCompletedTutorials,
  saveCustomPacks,
  saveGarage,
  saveMechanicsProgress,
  savePackProgress,
  saveReplays,
  saveSettings,
  saveStats,
} from './utils/storage';
import { soundEngine } from './utils/sound';
import { TitleScreen } from './components/TitleScreen';
import {
  GoalCelebrationTelemetry,
  LiveInputTelemetry,
  LiveTelemetry,
  PlayingHUD,
  TickerItem,
} from './components/PlayingHUD';
import { HubSectionId, TrainingHubModal } from './components/TrainingHubModal';

type GameShellState = 'title' | 'playing' | 'paused' | 'gameover';

interface GhostSample {
  time: number;
  pos: { x: number; y: number; z: number };
  quat: { x: number; y: number; z: number; w: number };
}

export default function App() {
  // Check ?autostart=1 query param
  const initialAutostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [gameState, setGameState] = useState<GameShellState>(
    initialAutostart ? 'playing' : 'title'
  );
  const [hubSection, setHubSection] = useState<HubSectionId>('freeplay');

  // Persistent Player Profile & Settings
  const [settings, setSettings] = useState<AllSettings>(() => loadSettings());
  const [garage, setGarage] = useState<GarageConfig>(() => loadGarage());
  const [stats, setStats] = useState<PlayerStats>(() => loadStats());
  const [customPacks, setCustomPacks] = useState<TrainingPack[]>(() => loadCustomPacks());
  const [packProgress, setPackProgress] = useState<Record<string, PackProgress>>(() =>
    loadPackProgress()
  );
  const [mechanicsProgress, setMechanicsProgress] = useState<Record<string, number>>(() =>
    loadMechanicsProgress()
  );
  const [completedTutorials, setCompletedTutorials] = useState<string[]>(() =>
    loadCompletedTutorials()
  );
  const [savedReplays, setSavedReplays] = useState<ReplaySession[]>(() =>
    loadSavedReplays()
  );

  // Active Training Context
  const [activeMode, setActiveMode] = useState<TrainingModeId>('freeplay');
  const [activePack, setActivePack] = useState<TrainingPack | null>(null);
  const [activeMechanic, setActiveMechanic] = useState<MechanicItem | null>(null);
  const [activeTutorial, setActiveTutorial] = useState<TutorialLesson | null>(null);
  const [tutorialStepIdx, setTutorialStepIdx] = useState<number>(0);
  const [situationsList, setSituationsList] = useState<TrainingSituation[]>([
    FREEPLAY_DEFAULT_SITUATION,
  ]);
  const [situationIdx, setSituationIdx] = useState<number>(0);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [goalCelebration, setGoalCelebration] =
    useState<GoalCelebrationTelemetry | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [unlimitedBoost, setUnlimitedBoost] = useState<boolean>(true);
  const [targetsEnabled, setTargetsEnabled] = useState<boolean>(true);
  const [ghostEnabled, setGhostEnabled] = useState<boolean>(true);
  const [botState, setBotState] = useState<BotCarState>({
    active: false,
    mode: 'goalie',
    position: { x: 0, y: CAR_HALF_H, z: 56 },
    velocity: { x: 0, y: 0, z: 0 },
    yaw: Math.PI,
  });

  // End-of-Pack Summary Snapshot (`gameover` modal)
  const [packSummary, setPackSummary] = useState<{
    title: string;
    goals: number;
    attempts: number;
    clearTimeSec: number;
    peakShotKmh: number;
  } | null>(null);

  const [tickerFeed, setTickerFeed] = useState<TickerItem[]>([]);
  const tickerIdRef = useRef<number>(1);
  const pushTicker = useCallback(
    (label: string, accent: TickerItem['accent'] = 'sky') => {
      const id = tickerIdRef.current++;
      setTickerFeed((prev) => [{ id, label, accent }, ...prev].slice(0, 4));
      window.setTimeout(() => {
        setTickerFeed((prev) => prev.filter((item) => item.id !== id));
      }, 3400);
    },
    []
  );

  // Throttled HUD Telemetry state (updated at <= 10Hz from rAF loop)
  const [telemetry, setTelemetry] = useState<LiveTelemetry>({
    speedKmh: 0,
    ballSpeedKmh: 0,
    boost: 100,
    isSupersonic: false,
    ballCam: true,
    freeCamOffsetActive: false,
    onGround: true,
    surfaceType: 'floor',
    canDodge: true,
    hasFlipReset: false,
    dribbleTime: 0,
    isDribbling: false,
    lastTouchSpeed: 0,
    lastTouchType: 'none',
    lastLandingQuality: 'none',
    lastLandingScore: 100,
    shotTimer: 0,
    timeRemaining: null,
    streak: 0,
    blueScore: 0,
    orangeScore: 0,
    sessionGoals: 0,
    sessionShots: 0,
    liveInputs: {
      throttle: 0,
      steer: 0,
      pitch: 0,
      jump: false,
      boost: false,
      powerslide: false,
      airRoll: false,
    },
  });

  // Mutable Simulation Refs (decoupled from React render cycles!)
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const gameStateRef = useRef<GameShellState>(initialAutostart ? 'playing' : 'title');
  const settingsRef = useRef<AllSettings>(settings);
  const garageRef = useRef<GarageConfig>(garage);
  const statsRef = useRef<PlayerStats>(stats);
  const activeModeRef = useRef<TrainingModeId>(activeMode);
  const activePackRef = useRef<TrainingPack | null>(activePack);
  const activeMechanicRef = useRef<MechanicItem | null>(activeMechanic);
  const activeTutorialRef = useRef<TutorialLesson | null>(activeTutorial);
  const tutorialStepIdxRef = useRef<number>(tutorialStepIdx);
  const situationsListRef = useRef<TrainingSituation[]>(situationsList);
  const situationIdxRef = useRef<number>(situationIdx);
  const unlimitedBoostRef = useRef<boolean>(unlimitedBoost);
  const targetsEnabledRef = useRef<boolean>(targetsEnabled);
  const ghostEnabledRef = useRef<boolean>(ghostEnabled);
  const botRef = useRef<BotCarState>(botState);

  const carRef = useRef<CarState>(createInitialCarState());
  const ballRef = useRef<BallState>(createInitialBallState());
  const padsRef = useRef<BoostPad[]>(createArenaBoostPads());
  const ballCamRef = useRef<boolean>(settings.camera.defaultBallCam);

  // Free Cam 360° Orbit Offset Refs (used when ballCamRef.current === false)
  const freeCamYawOffsetRef = useRef<number>(0);
  const freeCamPitchOffsetRef = useRef<number>(0);
  const isMouseOrbitingRef = useRef<boolean>(false);
  const lastMousePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const shotTimerRef = useRef<number>(0);
  const goalPauseTimerRef = useRef<number>(0);
  const goalExplosionProgressRef = useRef<number>(0);
  const hitstopTimerRef = useRef<number>(0);
  const traumaRef = useRef<number>(0);
  const streakRef = useRef<number>(0);
  const blueScoreRef = useRef<number>(0);
  const orangeScoreRef = useRef<number>(0);
  const sessionGoalsRef = useRef<number>(0);
  const sessionShotsRef = useRef<number>(0);
  const liveInputsRef = useRef<LiveInputTelemetry>({
    throttle: 0,
    steer: 0,
    pitch: 0,
    jump: false,
    boost: false,
    powerslide: false,
    airRoll: false,
  });

  // Ghost Car Recording & Playback Buffers
  const currentGhostRunRef = useRef<GhostSample[]>([]);
  const savedGhostRunRef = useRef<GhostSample[]>([]);

  // Rolling Replay Buffer (last 600 frames @ 20Hz = 30s)
  const replayFramesRef = useRef<ReplayFrame[]>([]);
  const replayEventsRef = useRef<ReplayEvent[]>([]);
  const replayPreviewOverrideRef = useRef<{
    active: boolean;
    frame: ReplayFrame | null;
    camMode: 'ball' | 'car' | 'free';
  }>({ active: false, frame: null, camMode: 'ball' });

  // Input Tracking Refs
  const keysHeldRef = useRef<Set<string>>(new Set());
  const keysJustPressedRef = useRef<Set<string>>(new Set());
  const mouseBoostHeldRef = useRef<boolean>(false);
  const mouseJumpJustPressedRef = useRef<boolean>(false);
  const mouseJumpHeldRef = useRef<boolean>(false);

  // Three.js Scene Refs for live Garage / Theme updates
  const sceneObjectsRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    arenaGroup: THREE.Group;
    carRig: CarRig;
    botRig: CarRig;
    ghostCarMesh: THREE.Group;
    goalTargetsGroup: THREE.Group;
    ballArrowMesh: THREE.Group;
    goalExplosionRig: GoalExplosionRig;
    ballRig: BallRig;
    padsRig: BoostPadsRig;
    trajectoryLine: THREE.Line;
    sunLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    maxAnisotropy: number;
  } | null>(null);

  // Keep `document.body.dataset.state` synced with `gameState`
  useEffect(() => {
    gameStateRef.current = gameState;
    document.body.dataset.state = gameState;
    if (gameState === 'playing') {
      replayPreviewOverrideRef.current.active = false;
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    }
  }, [gameState]);

  useEffect(() => {
    settingsRef.current = settings;
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  const showBanner = useCallback((msg: string, durationMs = 2200) => {
    setBannerMessage(msg);
    window.setTimeout(() => {
      setBannerMessage((prev) => (prev === msg ? null : prev));
    }, durationMs);
  }, []);

  // Load a specific TrainingSituation into the physics engine immediately
  const loadSituationIntoArena = useCallback((sit: TrainingSituation) => {
    // Save current attempt into Ghost Car playback buffer if it lasted at least 0.6s
    if (currentGhostRunRef.current.length > 8) {
      savedGhostRunRef.current = [...currentGhostRunRef.current];
    }
    currentGhostRunRef.current = [];

    applySituationToState(carRef.current, ballRef.current, padsRef.current, sit);
    if (botRef.current.active) {
      const isStriker = botRef.current.mode === 'striker';
      const resetBot: BotCarState = {
        ...botRef.current,
        position: { x: 0, y: CAR_HALF_H, z: isStriker ? 46 : 55 },
        velocity: { x: 0, y: 0, z: 0 },
        yaw: Math.PI,
      };
      botRef.current = resetBot;
      setBotState(resetBot);
    }
    shotTimerRef.current = 0;
    goalPauseTimerRef.current = 0;
    setGoalCelebration(null);
    replayFramesRef.current = [];
    replayEventsRef.current = [];
    setUnlimitedBoost(
      sit.unlimitedBoost ||
        (activeModeRef.current === 'freeplay' &&
          settingsRef.current.gameplay.unlimitedBoostInFreePlay)
    );
    unlimitedBoostRef.current =
      sit.unlimitedBoost ||
      (activeModeRef.current === 'freeplay' &&
        settingsRef.current.gameplay.unlimitedBoostInFreePlay);
  }, []);

  // Rebuild Car Mesh & Arena Theme whenever GarageConfig changes
  useEffect(() => {
    garageRef.current = garage;
    saveGarage(garage);
    const objs = sceneObjectsRef.current;
    if (!objs) return;

    // 1. Update Car Mesh
    const oldPos = objs.carRig.root.position.clone();
    const oldQuat = objs.carRig.root.quaternion.clone();
    objs.scene.remove(objs.carRig.root);
    const newCarRig = buildBattleCarMesh(garage);
    newCarRig.root.position.copy(oldPos);
    newCarRig.root.quaternion.copy(oldQuat);
    objs.scene.add(newCarRig.root);
    objs.carRig = newCarRig;

    // 2. Update Ghost Car Mesh
    objs.scene.remove(objs.ghostCarMesh);
    const newGhost = buildGhostCarMesh();
    newGhost.visible = false;
    objs.scene.add(newGhost);
    objs.ghostCarMesh = newGhost;

    // 3. Update Arena Theme
    const theme =
      ARENA_THEMES.find((t) => t.id === garage.arenaTheme) || ARENA_THEMES[0];
    objs.scene.background = new THREE.Color(theme.skyColor);
    objs.scene.fog = new THREE.FogExp2(theme.fogColor, 0.0038);
    objs.sunLight.color.set(theme.sunColor);
    objs.sunLight.intensity = theme.sunIntensity;
    objs.hemiLight.intensity = theme.ambientIntensity;

    objs.scene.remove(objs.arenaGroup);
    const newArena = buildArenaGroup(theme, objs.maxAnisotropy);
    objs.scene.add(newArena);
    objs.arenaGroup = newArena;
  }, [garage]);

  // Mode, Pack, Mechanic, and Tutorial Launchers
  const handleStartMode = useCallback(
    (mode: TrainingModeId, sitIdx = 0) => {
      const list = MODE_PRESET_SITUATIONS[mode] || [FREEPLAY_DEFAULT_SITUATION];
      const clampedIdx = clamp(sitIdx, 0, list.length - 1);
      setActiveMode(mode);
      activeModeRef.current = mode;
      setActivePack(null);
      activePackRef.current = null;
      setActiveMechanic(null);
      activeMechanicRef.current = null;
      setActiveTutorial(null);
      activeTutorialRef.current = null;
      setSituationsList(list);
      situationsListRef.current = list;
      setSituationIdx(clampedIdx);
      situationIdxRef.current = clampedIdx;
      savedGhostRunRef.current = [];
      currentGhostRunRef.current = [];
      loadSituationIntoArena(list[clampedIdx]);
      keysHeldRef.current.clear();
      keysJustPressedRef.current.clear();
      setGameState('playing');
    },
    [loadSituationIntoArena]
  );

  // Launch 1v1 Match vs PHONK-BOT (Striker AI Duel)
  const handleStart1v1Match = useCallback(() => {
    const nextBot: BotCarState = {
      active: true,
      mode: 'striker',
      position: { x: 0, y: CAR_HALF_H, z: 46 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: Math.PI,
    };
    botRef.current = nextBot;
    setBotState(nextBot);
    blueScoreRef.current = 0;
    orangeScoreRef.current = 0;
    handleStartMode('freeplay', 0);
    showBanner('1V1 DUEL VS PHONK-BOT ACTIVÉ !', 2200);
  }, [handleStartMode, showBanner]);

  const handleStartMechanic = useCallback(
    (mech: MechanicItem) => {
      setActiveMode('mechanics');
      activeModeRef.current = 'mechanics';
      setActiveMechanic(mech);
      activeMechanicRef.current = mech;
      setActivePack(null);
      activePackRef.current = null;
      setActiveTutorial(null);
      activeTutorialRef.current = null;
      const list = [mech.situation];
      setSituationsList(list);
      situationsListRef.current = list;
      setSituationIdx(0);
      situationIdxRef.current = 0;
      savedGhostRunRef.current = [];
      currentGhostRunRef.current = [];
      loadSituationIntoArena(mech.situation);
      keysHeldRef.current.clear();
      keysJustPressedRef.current.clear();
      setGameState('playing');
      showBanner(`MECHANIC: ${mech.name.toUpperCase()}`, 2400);
    },
    [loadSituationIntoArena, showBanner]
  );

  const handleStartTutorial = useCallback(
    (tut: TutorialLesson, stepIdx = 0) => {
      const clampedStep = clamp(stepIdx, 0, tut.steps.length - 1);
      setActiveMode('tutorials');
      activeModeRef.current = 'tutorials';
      setActiveTutorial(tut);
      activeTutorialRef.current = tut;
      setTutorialStepIdx(clampedStep);
      tutorialStepIdxRef.current = clampedStep;
      setActivePack(null);
      activePackRef.current = null;
      setActiveMechanic(null);
      activeMechanicRef.current = null;
      const list = tut.steps.map((s) => s.situation);
      setSituationsList(list);
      situationsListRef.current = list;
      setSituationIdx(clampedStep);
      situationIdxRef.current = clampedStep;
      savedGhostRunRef.current = [];
      currentGhostRunRef.current = [];
      loadSituationIntoArena(tut.steps[clampedStep].situation);
      keysHeldRef.current.clear();
      keysJustPressedRef.current.clear();
      setGameState('playing');
      showBanner(tut.steps[clampedStep].title, 2500);
    },
    [loadSituationIntoArena, showBanner]
  );

  const handleLaunchPack = useCallback(
    (pack: TrainingPack, startIdx = 0) => {
      const clampedIdx = clamp(startIdx, 0, pack.situations.length - 1);
      setActiveMode('custom_pack');
      activeModeRef.current = 'custom_pack';
      setActivePack(pack);
      activePackRef.current = pack;
      setActiveMechanic(null);
      activeMechanicRef.current = null;
      setActiveTutorial(null);
      activeTutorialRef.current = null;
      setSituationsList(pack.situations);
      situationsListRef.current = pack.situations;
      setSituationIdx(clampedIdx);
      situationIdxRef.current = clampedIdx;
      savedGhostRunRef.current = [];
      currentGhostRunRef.current = [];
      loadSituationIntoArena(pack.situations[clampedIdx]);

      // Update pack progress attempt counter
      setPackProgress((prev) => {
        const existing = prev[pack.id] || {
          packId: pack.id,
          attempts: 0,
          completions: 0,
          completedSituationIds: [],
          bestTimeSeconds: null,
          lastPlayedAt: new Date().toISOString(),
          isFavorite: false,
        };
        const updated = {
          ...prev,
          [pack.id]: {
            ...existing,
            attempts: existing.attempts + 1,
            lastPlayedAt: new Date().toISOString(),
          },
        };
        savePackProgress(updated);
        return updated;
      });

      keysHeldRef.current.clear();
      keysJustPressedRef.current.clear();
      setGameState('playing');
    },
    [loadSituationIntoArena]
  );

  const handleResetSituation = useCallback(() => {
    const list = situationsListRef.current;
    const idx = situationIdxRef.current;
    const sit = list[idx] || FREEPLAY_DEFAULT_SITUATION;
    loadSituationIntoArena(sit);
    setStats((prev) => {
      const next = { ...prev, totalAttempts: prev.totalAttempts + 1 };
      saveStats(next);
      return next;
    });
  }, [loadSituationIntoArena]);

  const handlePrevSituation = useCallback(() => {
    const list = situationsListRef.current;
    if (list.length <= 1) return;
    const nextIdx = (situationIdxRef.current - 1 + list.length) % list.length;
    setSituationIdx(nextIdx);
    situationIdxRef.current = nextIdx;
    if (activeModeRef.current === 'tutorials') {
      setTutorialStepIdx(nextIdx);
      tutorialStepIdxRef.current = nextIdx;
    }
    savedGhostRunRef.current = [];
    currentGhostRunRef.current = [];
    loadSituationIntoArena(list[nextIdx]);
  }, [loadSituationIntoArena]);

  const handleNextSituation = useCallback(() => {
    const list = situationsListRef.current;
    if (list.length <= 1) {
      handleResetSituation();
      return;
    }
    const nextIdx = (situationIdxRef.current + 1) % list.length;
    setSituationIdx(nextIdx);
    situationIdxRef.current = nextIdx;
    if (activeModeRef.current === 'tutorials') {
      setTutorialStepIdx(nextIdx);
      tutorialStepIdxRef.current = nextIdx;
    }
    savedGhostRunRef.current = [];
    currentGhostRunRef.current = [];
    loadSituationIntoArena(list[nextIdx]);
  }, [handleResetSituation, loadSituationIntoArena]);

  // Quick Free Play Action Handler (Dock buttons & Hotkeys 1..9, G, U, T)
  const handleQuickAction = useCallback(
    (action: string) => {
      const car = carRef.current;
      const ball = ballRef.current;
      if (action === 'ball_front') {
        freePlayBallInFront(car, ball, 9.5);
        showBanner('BALLON DEVANT LA VOITURE [G]', 1200);
      } else if (action === 'ball_roof') {
        freePlayBallOnRoof(car, ball);
        showBanner('BALL PLACED ON ROOF', 1200);
      } else if (action === 'pass_ball') {
        freePlayPassToCar(car, ball);
        showBanner('INCOMING PASS LAUNCHED', 1200);
      } else if (action === 'pop_ball') {
        freePlayPopBallUp(ball, 17.5);
        showBanner('BALL POPPED UPWARD', 1200);
      } else if (action === 'defend_shot') {
        freePlayShootAtGoal(ball, true);
        showBanner('SHOT LAUNCHED AT GOAL', 1200);
      } else if (action === 'car_wall_left') {
        freePlayPlaceCarSurface(car, ball, 'wall_left');
        showBanner('WALL SETUP ACTIVE', 1200);
      } else if (action === 'car_ceiling') {
        freePlayPlaceCarSurface(car, ball, 'ceiling');
        showBanner('CEILING SETUP ACTIVE', 1200);
      } else if (action === 'toggle_targets') {
        setTargetsEnabled((prev) => {
          const next = !prev;
          targetsEnabledRef.current = next;
          showBanner(
            next
              ? 'CIBLES LUCARNES ACTIVÉES (TOP-CORNER TARGETS ON)'
              : 'CIBLES LUCARNES DÉSACTIVÉES',
            1400
          );
          return next;
        });
      } else if (action === 'toggle_ghost') {
        setGhostEnabled((prev) => {
          const next = !prev;
          ghostEnabledRef.current = next;
          showBanner(
            next
              ? 'VOITURE FANTÔME ACTIVÉE (GHOST REPLAY ON)'
              : 'VOITURE FANTÔME DÉSACTIVÉE',
            1400
          );
          return next;
        });
      } else if (action === 'cycle_game_speed') {
        setSettings((prev) => {
          const cur = prev.gameplay.gameSpeed;
          const nextSpeed = cur === 1 ? 0.5 : cur === 0.5 ? 0.25 : 1;
          showBanner(`VITESSE DU JEU : ${nextSpeed}x`, 1200);
          return {
            ...prev,
            gameplay: {
              ...prev.gameplay,
              gameSpeed: nextSpeed,
            },
          };
        });
      } else if (action === 'toggle_bot') {
        setBotState((prev) => {
          const nextMode =
            !prev.active
              ? 'striker'
              : prev.mode === 'striker'
              ? 'goalie'
              : prev.mode === 'goalie'
              ? 'shadow'
              : 'off';
          const next: BotCarState = {
            ...prev,
            active: nextMode !== 'off',
            mode: nextMode === 'off' ? 'striker' : nextMode,
            position: { x: 0, y: CAR_HALF_H, z: nextMode === 'striker' ? 46 : 55 },
            velocity: { x: 0, y: 0, z: 0 },
            yaw: Math.PI,
          };
          botRef.current = next;
          showBanner(
            nextMode === 'striker'
              ? '1V1 PHONK-BOT (STRIKER) ACTIVÉ'
              : nextMode === 'goalie'
              ? 'BOT GARDIEN (GOALIE) ACTIVÉ'
              : nextMode === 'shadow'
              ? 'BOT SHADOW DEFENSE ACTIVÉ'
              : 'BOT DÉSACTIVÉ',
            1400
          );
          return next;
        });
      } else if (action === 'toggle_unlimited_boost') {
        setUnlimitedBoost((prev) => {
          const next = !prev;
          unlimitedBoostRef.current = next;
          showBanner(next ? 'BOOST ILLIMITÉ ACTIVÉ [U]' : 'BOOST STANDARD (100 MAX) [U]', 1200);
          return next;
        });
      } else if (action === 'air_dribble') {
        freePlayStartAirDribble(car, ball);
        showBanner('AIR DRIBBLE & FLIP RESET SETUP [X]', 1400);
      } else if (action === 'toggle_night') {
        setGarage((prev) => {
          const nextTheme = prev.arenaTheme === 'futuristic' ? 'classic' : 'futuristic';
          showBanner(
            nextTheme === 'classic'
              ? 'UTOPIA COLOSSEUM — MODE NUIT [N]'
              : 'UTOPIA COLOSSEUM — MODE JOUR [N]',
            1400
          );
          return { ...prev, arenaTheme: nextTheme };
        });
      }
    },
    [showBanner]
  );

  // Global Keyboard & Mouse Input Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Ignore shortcuts if typing in an input or textarea
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (gameStateRef.current === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartMode('freeplay', 0);
        }
        return;
      }

      if (gameStateRef.current === 'gameover') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleResetSituation();
          setGameState('playing');
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        setGameState((prev) => (prev === 'playing' ? 'paused' : 'playing'));
        return;
      }

      if (gameStateRef.current !== 'playing') return;

      if (e.code === 'Tab') {
        e.preventDefault();
      }

      if (!keysHeldRef.current.has(e.code)) {
        keysJustPressedRef.current.add(e.code);
      }
      keysHeldRef.current.add(e.code);

      // Quick Hotkeys in Playing mode (Rocket Web + Phonk League shortcuts)
      if (e.code === 'KeyM') {
        const muted = soundEngine.toggleMute();
        setIsMuted(muted);
      } else if (e.code === 'KeyV') {
        setHubSection('replays');
        setGameState('paused');
      } else if (e.code === 'KeyY') {
        freeCamYawOffsetRef.current = 0;
        freeCamPitchOffsetRef.current = 0;
        showBanner('CAMÉRA LIBRE RECENTRÉE', 1100);
      } else if (e.code === 'KeyT') {
        handleQuickAction('cycle_game_speed');
      } else if (e.code === 'Digit1' || e.code === 'KeyG') {
        handleQuickAction('ball_front');
      } else if (e.code === 'KeyU') {
        handleQuickAction('toggle_unlimited_boost');
      } else if (e.code === 'Digit2') {
        handleQuickAction('ball_roof');
      } else if (e.code === 'Digit3') {
        handleQuickAction('pass_ball');
      } else if (e.code === 'Digit4') {
        handleQuickAction('pop_ball');
      } else if (e.code === 'Digit5') {
        handleQuickAction('defend_shot');
      } else if (e.code === 'Digit6') {
        handleQuickAction('car_wall_left');
      } else if (e.code === 'Digit7') {
        handleQuickAction('car_ceiling');
      } else if (e.code === 'Digit8') {
        handleQuickAction('toggle_targets');
      } else if (e.code === 'Digit9') {
        handleQuickAction('toggle_ghost');
      } else if (e.code === 'KeyN') {
        handleQuickAction('toggle_night');
      } else if (e.code === 'KeyX') {
        handleQuickAction('air_dribble');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
    };

    const clearInputs = () => {
      keysHeldRef.current.clear();
      keysJustPressedRef.current.clear();
      mouseBoostHeldRef.current = false;
      mouseJumpHeldRef.current = false;
      mouseJumpJustPressedRef.current = false;
      isMouseOrbitingRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
    };
  }, [handleQuickAction, handleResetSituation, handleStartMode, showBanner]);

  // Mount Three.js WebGLRenderer & Scene ONCE
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    // 1. Software-WebGL Guard per Three.js Skill Directive
    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    // 2. Scene, Studio Environment Map & Warm/Cool Lighting Rig
    const scene = new THREE.Scene();
    const initialTheme =
      ARENA_THEMES.find((t) => t.id === garageRef.current.arenaTheme) ||
      ARENA_THEMES[0];
    scene.background = new THREE.Color(initialTheme.skyColor);
    scene.fog = new THREE.FogExp2(initialTheme.fogColor, 0.0038);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(
      0x93c5fd,
      0x1e293b,
      initialTheme.ambientIntensity
    );
    hemiLight.position.set(0, 45, 0);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(
      initialTheme.sunColor,
      initialTheme.sunIntensity
    );
    sunLight.position.set(35, 58, -25);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    const d = 58;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 140;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const camera = new THREE.PerspectiveCamera(
      settingsRef.current.camera.fov,
      (container.clientWidth || window.innerWidth) /
        (container.clientHeight || window.innerHeight),
      0.2,
      320
    );

    // 3. Build Arena, Player Car, Bot Car, Ghost Car, Goal Targets, Ball, Boost Pads & Trajectory Arc
    const arenaGroup = buildArenaGroup(initialTheme, maxAnisotropy);
    scene.add(arenaGroup);

    const carRig = buildBattleCarMesh(garageRef.current);
    scene.add(carRig.root);

    const botRig = buildBattleCarMesh({
      ...DEFAULT_GARAGE,
      bodyModel: 'vanguard',
      primaryColor: '#f43f5e',
      accentColor: '#fbbf24',
    });
    botRig.root.visible = false;
    scene.add(botRig.root);

    const ghostCarMesh = buildGhostCarMesh();
    ghostCarMesh.visible = false;
    scene.add(ghostCarMesh);

    const goalTargetsGroup = buildGoalTargetsGroup();
    goalTargetsGroup.visible = targetsEnabledRef.current;
    scene.add(goalTargetsGroup);

    const ballArrowMesh = buildBallDirectionArrow();
    scene.add(ballArrowMesh);

    const goalExplosionRig = buildGoalExplosionRig();
    scene.add(goalExplosionRig.group);

    const ballRig = buildSoccerBallMesh(maxAnisotropy);
    scene.add(ballRig.root);
    scene.add(ballRig.groundIndicator);

    const padsRig = buildBoostPadsRig(padsRef.current);
    scene.add(padsRig.group);

    // 3D Ball Trajectory Line (45 vertices pre-allocated)
    const MAX_TRAJ_PTS = 45;
    const trajPositions = new Float32Array(MAX_TRAJ_PTS * 3);
    const trajGeo = new THREE.BufferGeometry();
    trajGeo.setAttribute('position', new THREE.BufferAttribute(trajPositions, 3));
    const trajMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
    });
    const trajectoryLine = new THREE.Line(trajGeo, trajMat);
    trajectoryLine.frustumCulled = false;
    scene.add(trajectoryLine);

    // 4. Zero-GC Pooled Particle System (InstancedMesh, 48 particles)
    const PARTICLE_COUNT = 48;
    const particleGeo = new THREE.SphereGeometry(0.28, 6, 6);
    const particleMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const particleMesh = new THREE.InstancedMesh(
      particleGeo,
      particleMat,
      PARTICLE_COUNT
    );
    particleMesh.frustumCulled = false;
    scene.add(particleMesh);

    const particlePool = Array.from({ length: PARTICLE_COUNT }, () => ({
      active: false,
      x: 0,
      y: -100,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.45,
      scale: 1,
    }));
    let particleCursor = 0;
    const _dummyMat4 = new THREE.Matrix4();
    const _dummyPos = new THREE.Vector3();
    const _dummyQuat = new THREE.Quaternion();
    const _dummyScale = new THREE.Vector3();

    const spawnParticles = (
      pos: { x: number; y: number; z: number },
      count: number,
      speedSpread: number
    ) => {
      for (let i = 0; i < count; i++) {
        const p = particlePool[particleCursor];
        particleCursor = (particleCursor + 1) % PARTICLE_COUNT;
        p.active = true;
        p.x = pos.x;
        p.y = pos.y;
        p.z = pos.z;
        p.vx = (Math.random() - 0.5) * speedSpread;
        p.vy = Math.random() * speedSpread * 0.7 + 1.5;
        p.vz = (Math.random() - 0.5) * speedSpread;
        p.maxLife = 0.35 + Math.random() * 0.25;
        p.life = p.maxLife;
        p.scale = 0.7 + Math.random() * 0.9;
      }
    };

    sceneObjectsRef.current = {
      scene,
      camera,
      arenaGroup,
      carRig,
      botRig,
      ghostCarMesh,
      goalTargetsGroup,
      ballArrowMesh,
      goalExplosionRig,
      ballRig,
      padsRig,
      trajectoryLine,
      sunLight,
      hemiLight,
      maxAnisotropy,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pre-allocated camera damping vectors
    const smoothCamPos = new THREE.Vector3(0, 6, -44);
    const smoothCamLook = new THREE.Vector3(0, 2, 0);
    const _desiredCamPos = new THREE.Vector3();
    const _desiredCamLook = new THREE.Vector3();

    let frameId = 0;
    let lastPerfTime = performance.now();
    let elapsedSimTime = 0;
    let lastHudUpdate = 0;
    let lastReplaySample = 0;
    let lastGhostSample = 0;
    let lastStatsSave = 0;
    let prevGpJump = false;
    let prevGpBallCam = false;

    // Software-WebGL Paced Frame Helper
    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      const now = performance.now();
      const rawDt = Math.min((now - lastPerfTime) / 1000, 0.05);
      lastPerfTime = now;
      elapsedSimTime += rawDt;

      const currentObjs = sceneObjectsRef.current!;
      const car = carRef.current;
      const ball = ballRef.current;
      const pads = padsRef.current;
      const cfg = settingsRef.current;

      // Update camera FOV if user adjusted it
      const targetFov =
        cfg.camera.fov + (car.isSupersonic && gameStateRef.current === 'playing' ? 5 : 0);
      if (Math.abs(camera.fov - targetFov) > 0.2) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 8, rawDt);
        camera.updateProjectionMatrix();
      }

      // Check if user is scrubbing a replay frame in the Replay Analyzer
      if (
        gameStateRef.current === 'paused' &&
        replayPreviewOverrideRef.current.active &&
        replayPreviewOverrideRef.current.frame
      ) {
        const rf = replayPreviewOverrideRef.current.frame;
        currentObjs.carRig.root.position.set(rf.carPos.x, rf.carPos.y, rf.carPos.z);
        currentObjs.carRig.root.quaternion.set(
          rf.carQuat.x,
          rf.carQuat.y,
          rf.carQuat.z,
          rf.carQuat.w
        );
        currentObjs.ballRig.root.position.set(rf.ballPos.x, rf.ballPos.y, rf.ballPos.z);
        currentObjs.ballRig.groundIndicator.position.set(rf.ballPos.x, 0.03, rf.ballPos.z);

        const cMode = replayPreviewOverrideRef.current.camMode;
        if (cMode === 'free') {
          camera.position.set(0, 48, -68);
          camera.lookAt(0, 0, 0);
        } else if (cMode === 'car') {
          camera.position.set(rf.carPos.x, rf.carPos.y + 4.5, rf.carPos.z - 11);
          camera.lookAt(rf.carPos.x, rf.carPos.y + 1, rf.carPos.z + 10);
        } else {
          camera.position.set(rf.carPos.x, rf.carPos.y + 4.2, rf.carPos.z - 10);
          camera.lookAt(rf.ballPos.x, rf.ballPos.y, rf.ballPos.z);
        }
        renderer.render(scene, camera);
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
        return;
      }

      // 1. If on Title Screen or Paused (Garage preview): Heroic Rocket League 3/4 Showcase Camera
      if (gameStateRef.current === 'title' || gameStateRef.current === 'paused') {
        const angle = 0.65 + Math.sin(elapsedSimTime * 0.25) * 0.45;
        const radius = gameStateRef.current === 'paused' ? 7.2 : 8.8;
        camera.position.set(
          car.position.x + Math.sin(angle) * radius,
          car.position.y + 2.4 + Math.sin(elapsedSimTime * 0.6) * 0.2,
          car.position.z - Math.cos(angle) * radius
        );
        // Offset lookAt slightly left of car so car sits proudly in the right-center showcase area!
        camera.lookAt(car.position.x - 2.2, car.position.y + 0.8, car.position.z + 4.0);
      } else if (gameStateRef.current === 'playing') {
        // 2. Active Playing Simulation
        const binds = cfg.controls;
        const held = keysHeldRef.current;
        const just = keysJustPressedRef.current;

        // Free Cam Keyboard Orbit Control (I / J / K / L keys rotate Free Cam 360°)
        if (!ballCamRef.current) {
          const orbitSpeed = 2.2 * rawDt;
          if (held.has('KeyJ')) freeCamYawOffsetRef.current += orbitSpeed;
          if (held.has('KeyL')) freeCamYawOffsetRef.current -= orbitSpeed;
          if (held.has('KeyI'))
            freeCamPitchOffsetRef.current = clamp(
              freeCamPitchOffsetRef.current + orbitSpeed * 0.7,
              -0.5,
              0.85
            );
          if (held.has('KeyK'))
            freeCamPitchOffsetRef.current = clamp(
              freeCamPitchOffsetRef.current - orbitSpeed * 0.7,
              -0.5,
              0.85
            );
        }

        // Poll Gamepad if connected
        let gpThrottle = 0;
        let gpSteer = 0;
        let gpPitch = 0;
        let gpJump = false;
        let gpJumpJustPressed = false;
        let gpBallCamJustPressed = false;
        let gpBoost = false;
        let gpPowerslide = false;
        let gpAirRollL = false;
        let gpAirRollR = false;

        if (navigator.getGamepads) {
          const padsList = navigator.getGamepads();
          const gp = padsList?.[0];
          if (gp) {
            const dz = cfg.gameplay.controllerDeadzone;
            const applyDz = (v: number) => (Math.abs(v) < dz ? 0 : v);
            gpSteer = applyDz(gp.axes[0] || 0);
            gpPitch = applyDz(gp.axes[1] || 0);
            // Right stick free-cam look-around
            if (!ballCamRef.current) {
              const rx = applyDz(gp.axes[2] || 0);
              const ry = applyDz(gp.axes[3] || 0);
              freeCamYawOffsetRef.current -= rx * 2.4 * rawDt;
              freeCamPitchOffsetRef.current = clamp(
                freeCamPitchOffsetRef.current - ry * 1.6 * rawDt,
                -0.5,
                0.85
              );
            }
            const r2 = gp.buttons[7]?.value || 0;
            const l2 = gp.buttons[6]?.value || 0;
            gpThrottle = r2 - l2;
            gpJump = Boolean(gp.buttons[0]?.pressed);
            gpJumpJustPressed = gpJump && !prevGpJump;
            prevGpJump = gpJump;
            const gpBallCam = Boolean(gp.buttons[3]?.pressed);
            gpBallCamJustPressed = gpBallCam && !prevGpBallCam;
            prevGpBallCam = gpBallCam;
            gpBoost = Boolean(gp.buttons[1]?.pressed);
            gpPowerslide = Boolean(gp.buttons[2]?.pressed || gp.buttons[4]?.pressed);
            gpAirRollL = Boolean(gp.buttons[4]?.pressed);
            gpAirRollR = Boolean(gp.buttons[5]?.pressed);
          } else {
            prevGpJump = false;
            prevGpBallCam = false;
          }
        }

        const kbThrottle =
          (held.has(binds.throttleForward) || held.has('ArrowUp') ? 1 : 0) -
          (held.has(binds.throttleReverse) || held.has('ArrowDown') ? 1 : 0);
        const kbSteer =
          (held.has(binds.steerRight) || held.has('ArrowRight') ? 1 : 0) -
          (held.has(binds.steerLeft) || held.has('ArrowLeft') ? 1 : 0);
        const kbPitch =
          (held.has(binds.pitchUp) || held.has('ArrowDown') ? 1 : 0) -
          (held.has(binds.pitchDown) || held.has('ArrowUp') ? 1 : 0);

        const input: InputState = {
          throttle: clamp(kbThrottle + gpThrottle, -1, 1),
          steer: clamp(kbSteer + gpSteer, -1, 1),
          pitch: clamp(kbPitch + gpPitch, -1, 1),
          yaw: clamp(kbSteer + gpSteer, -1, 1),
          roll: 0,
          jumpHeld:
            held.has(binds.jump) || mouseJumpHeldRef.current || gpJump,
          jumpJustPressed:
            just.has(binds.jump) || mouseJumpJustPressedRef.current || gpJumpJustPressed,
          boostHeld:
            held.has(binds.boost) ||
            held.has('ShiftRight') ||
            held.has('KeyB') ||
            mouseBoostHeldRef.current ||
            gpBoost,
          powerslideHeld: held.has(binds.powerslide) || gpPowerslide,
          airRollHeld:
            held.has(binds.airRoll) ||
            (!car.onGround && (held.has(binds.powerslide) || gpPowerslide)),
          airRollLeftHeld: held.has(binds.airRollLeft) || gpAirRollL,
          airRollRightHeld: held.has(binds.airRollRight) || gpAirRollR,
          ballCamJustPressed:
            just.has(binds.ballCam) ||
            just.has('KeyC') ||
            just.has('KeyF') ||
            gpBallCamJustPressed,
          resetJustPressed: just.has(binds.resetShot),
        };

        // Store live inputs for HUD Input Telemetry Visualizer
        liveInputsRef.current = {
          throttle: input.throttle,
          steer: input.steer,
          pitch: input.pitch,
          jump: input.jumpHeld,
          boost: input.boostHeld,
          powerslide: input.powerslideHeld,
          airRoll:
            input.airRollHeld || input.airRollLeftHeld || input.airRollRightHeld,
        };

        keysJustPressedRef.current.clear();
        mouseJumpJustPressedRef.current = false;

        if (input.ballCamJustPressed) {
          ballCamRef.current = !ballCamRef.current;
        }

        if (input.resetJustPressed) {
          handleResetSituation();
        }

        // Handle post-goal Rocket League Slow-Mo Celebration & 3D Shockwave Blast!
        if (goalPauseTimerRef.current > 0) {
          goalPauseTimerRef.current -= rawDt;
          goalExplosionProgressRef.current = Math.min(
            1,
            goalExplosionProgressRef.current + rawDt * 1.15
          );
          // Step car physics in dramatic 0.35x slow-motion so the car visibly flies away from the Goal Explosion!
          stepPhysics(
            car,
            ball,
            pads,
            botRef.current,
            {
              throttle: 0,
              steer: 0,
              pitch: 0,
              yaw: 0,
              roll: 0,
              jumpHeld: false,
              jumpJustPressed: false,
              boostHeld: false,
              powerslideHeld: false,
              airRollHeld: false,
              airRollLeftHeld: false,
              airRollRightHeld: false,
              ballCamJustPressed: false,
              resetJustPressed: false,
            },
            { ...cfg.gameplay, gameSpeed: 0.35 },
            rawDt,
            elapsedSimTime,
            unlimitedBoostRef.current
          );
          if (goalPauseTimerRef.current <= 0) {
            setGoalCelebration(null);
            currentObjs.goalExplosionRig.group.visible = false;
            // Advance to next situation or reset
            const list = situationsListRef.current;
            if (
              activeModeRef.current === 'custom_pack' &&
              situationIdxRef.current >= list.length - 1
            ) {
              setPackSummary({
                title: activePackRef.current?.title || 'Training Pack Complete',
                goals: sessionGoalsRef.current,
                attempts: Math.max(sessionGoalsRef.current, statsRef.current.totalAttempts),
                clearTimeSec: Math.round(shotTimerRef.current * 10) / 10,
                peakShotKmh: Math.max(95, ball.lastTouchSpeed),
              });
              setGameState('gameover');
            } else {
              handleNextSituation();
            }
          }
        } else if (hitstopTimerRef.current > 0) {
          hitstopTimerRef.current -= rawDt;
        } else {
          // Step Physics Engine (2 substeps for rock-solid OBB precision)
          shotTimerRef.current += rawDt;
          const currentSit =
            situationsListRef.current[situationIdxRef.current] ||
            FREEPLAY_DEFAULT_SITUATION;

          // Check Situation Time Limit expiration
          if (
            currentSit.timeLimit > 0 &&
            shotTimerRef.current >= currentSit.timeLimit &&
            activeModeRef.current !== 'freeplay'
          ) {
            showBanner('TIME EXPIRED — TRY AGAIN [R]', 1600);
            handleResetSituation();
          }

          const subDt = rawDt * 0.5;
          const ev1 = stepPhysics(
            car,
            ball,
            pads,
            botRef.current,
            input,
            cfg.gameplay,
            subDt,
            elapsedSimTime,
            unlimitedBoostRef.current
          );
          const ev2 = stepPhysics(
            car,
            ball,
            pads,
            botRef.current,
            { ...input, jumpJustPressed: false },
            cfg.gameplay,
            subDt,
            elapsedSimTime + subDt,
            unlimitedBoostRef.current
          );
          const allEvents = [...ev1, ...ev2];

          // Spawn boost trail particles when boosting
          if (car.isBoosting) {
            spawnParticles(
              {
                x: car.position.x - car.forward.x * 1.7,
                y: car.position.y - car.forward.y * 1.7,
                z: car.position.z - car.forward.z * 1.7,
              },
              1,
              3.5
            );
          }

          // Sample Ghost Car trajectory at 25Hz
          if (elapsedSimTime - lastGhostSample >= 0.04) {
            lastGhostSample = elapsedSimTime;
            if (currentGhostRunRef.current.length < 750) {
              currentGhostRunRef.current.push({
                time: shotTimerRef.current,
                pos: { ...car.position },
                quat: { ...car.quaternion },
              });
            }
          }

          // Process Physics Events (Audio, Juice, Hitstop, Stats, Tutorials & Objectives)
          for (const ev of allEvents) {
            if (ev.type === 'jump') {
              soundEngine.playJump(ev.detail === 'Double Jump');
            } else if (ev.type === 'dodge') {
              soundEngine.playDodge();
              spawnParticles(car.position, 5, 5);
            } else if (ev.type === 'wavedash') {
              soundEngine.playDodge();
              spawnParticles(car.position, 10, 8);
              pushTicker('★ WAVEDASH BOOST!', 'emerald');
              showBanner('★ WAVEDASH!', 1100);
            } else if (ev.type === 'half_flip') {
              soundEngine.playDodge();
              pushTicker(ev.detail || '★ HALF-FLIP!', 'sky');
            } else if (ev.type === 'stall') {
              soundEngine.playJump(false);
              spawnParticles(car.position, 8, 6);
              pushTicker('★ STALL!', 'fuchsia');
            } else if (ev.type === 'ball_bounce') {
              soundEngine.playBallBounce();
            } else if (ev.type === 'boost_pickup') {
              soundEngine.playBoostPickup(ev.detail?.includes('100'));
              setStats((prev) => ({
                ...prev,
                boostPadsCollected: prev.boostPadsCollected + 1,
              }));
            } else if (ev.type === 'target_hit') {
              soundEngine.playFlipResetChime();
              spawnParticles(ball.position, 22, 14);
              pushTicker('★ LUCARNE TOUCHÉE ! TOP CORNER', 'amber');
              showBanner(ev.detail || '★ LUCARNE TOUCHÉE / TOP CORNER TARGET! ★', 1800);
            } else if (ev.type === 'flip_reset') {
              soundEngine.playFlipResetChime();
              pushTicker('★ FLIP RESET !', 'fuchsia');
              showBanner('★ MID-AIR FLIP RESET EARNED! ★', 1800);
              spawnParticles(ball.position, 14, 9);
              replayEventsRef.current.push({
                time: shotTimerRef.current,
                type: 'flip_reset',
                label: 'FLIP RESET',
                position: { ...ball.position },
                speedKmh: ev.speedKmh || 0,
              });
              setStats((prev) => ({
                ...prev,
                flipResets: prev.flipResets + 1,
              }));
            } else if (ev.type === 'recovery_land') {
              if (
                ev.landingQuality === 'perfect' ||
                ev.landingQuality === 'clean'
              ) {
                pushTicker(`RECOVERY ${ev.landingQuality.toUpperCase()}`, 'emerald');
                setStats((prev) => ({
                  ...prev,
                  cleanRecoveries: prev.cleanRecoveries + 1,
                }));
                if (currentSit.goalObjective === 'recovery_land') {
                  showBanner(`✓ ${ev.detail}`, 1800);
                }
              }
            } else if (
              ev.type === 'ball_touch' ||
              ev.type === 'power_shot' ||
              ev.type === 'aerial_touch' ||
              ev.type === 'wall_hit' ||
              ev.type === 'flick'
            ) {
              const kmh = ev.speedKmh || 60;
              soundEngine.playBallHit(kmh);
              spawnParticles(ball.position, kmh > 90 ? 16 : 7, kmh > 90 ? 11 : 6);

              if (ev.type === 'power_shot') pushTicker(`POWER SHOT · ${kmh} KM/H`, 'amber');
              else if (ev.type === 'aerial_touch') pushTicker(`AERIAL HIT · ${kmh} KM/H`, 'sky');
              else if (ev.type === 'wall_hit') pushTicker(`WALL HIT · ${kmh} KM/H`, 'sky');
              else if (ev.type === 'flick') pushTicker(`ROOF FLICK · ${kmh} KM/H`, 'emerald');

              if (kmh >= 90) {
                hitstopTimerRef.current = 0.038;
                if (cfg.gameplay.cameraShake)
                  traumaRef.current = Math.min(1, traumaRef.current + 0.45);
              }

              if (ev.detail) {
                showBanner(ev.detail, 1400);
              }

              replayEventsRef.current.push({
                time: shotTimerRef.current,
                type:
                  ev.type === 'power_shot'
                    ? 'power_shot'
                    : ev.type === 'aerial_touch'
                    ? 'aerial_hit'
                    : ev.type === 'wall_hit'
                    ? 'wall_hit'
                    : 'touch',
                label: ev.detail || `Touch (${kmh} km/h)`,
                position: { ...ball.position },
                speedKmh: kmh,
              });

              sessionShotsRef.current += 1;
              setStats((prev) => ({
                ...prev,
                ballTouches: prev.ballTouches + 1,
                totalShots: prev.totalShots + (ball.position.z > 0 ? 1 : 0),
                aerialTouches:
                  prev.aerialTouches + (ev.type === 'aerial_touch' ? 1 : 0),
                wallHits: prev.wallHits + (ev.type === 'wall_hit' ? 1 : 0),
                highestAerialMeters: Math.max(
                  prev.highestAerialMeters,
                  ev.type === 'aerial_touch' ? ball.position.y : 0
                ),
              }));
            } else if (ev.type === 'goal_orange' || ev.type === 'goal_blue') {
              const kmh = Math.max(1, ev.speedKmh || toRocketLeagueKmh(ball.speed) || 68);
              const distM = ev.distanceMeters || 18;
              const shotLabel = ev.shotTypeLabel || 'CLEAN STRIKE';
              const prevBest = statsRef.current.fastestGoalKmh || 0;
              const isNewRecord = kmh > prevBest;
              const newBest = Math.max(prevBest, kmh);
              const scoringTeam: 'blue' | 'orange' =
                ev.type === 'goal_orange' ? 'blue' : 'orange';

              if (scoringTeam === 'blue') blueScoreRef.current += 1;
              else orangeScoreRef.current += 1;

              soundEngine.playGoalExplosion();
              spawnParticles(ball.position, 34, 22);
              // Rocket League authentic Goal Explosion Shockwave Blast on the Car!
              applyGoalExplosionBlast(car, ball.position);
              goalExplosionProgressRef.current = 0.01;
              currentObjs.goalExplosionRig.group.position.set(
                ball.position.x,
                ball.position.y,
                ball.position.z
              );
              currentObjs.goalExplosionRig.group.visible = true;
              (currentObjs.goalExplosionRig.coreSphere.material as THREE.MeshBasicMaterial).color.set(
                scoringTeam === 'blue' ? 0x38bdf8 : 0xf59e0b
              );

              hitstopTimerRef.current = 0.055;
              if (cfg.gameplay.cameraShake) traumaRef.current = 0.92;
              goalPauseTimerRef.current = 2.35;
              streakRef.current += 1;
              sessionGoalsRef.current += 1;

              pushTicker(`BUT ! ${kmh} KM/H · ${shotLabel}`, scoringTeam === 'blue' ? 'sky' : 'amber');

              // Activate dedicated Rocket League Goal Scored Ball KM/H Speed Counter Overlay!
              setGoalCelebration({
                speedKmh: kmh,
                distanceMeters: distM,
                shotTypeLabel: shotLabel,
                isNewRecord,
                fastestGoalKmh: newBest,
                scoringTeam,
              });

              replayEventsRef.current.push({
                time: shotTimerRef.current,
                type: 'goal',
                label: `GOAL (${kmh} km/h)`,
                position: { ...ball.position },
                speedKmh: kmh,
              });

              // Update Stats
              setStats((prev) => {
                const next: PlayerStats = {
                  ...prev,
                  goalsScored: prev.goalsScored + 1,
                  totalShots: Math.max(prev.goalsScored + 1, prev.totalShots),
                  fastestGoalKmh: Math.max(prev.fastestGoalKmh, kmh),
                };
                saveStats(next);
                return next;
              });

              // Update Mechanic Mastery if practicing a mechanic
              if (activeMechanicRef.current) {
                const mId = activeMechanicRef.current.id;
                setMechanicsProgress((prev) => {
                  const next = { ...prev, [mId]: (prev[mId] || 0) + 1 };
                  saveMechanicsProgress(next);
                  return next;
                });
              }

              // Update Pack Progress if playing a Training Pack
              if (activePackRef.current) {
                const pId = activePackRef.current.id;
                const sId = currentSit.id;
                const clearSec = shotTimerRef.current;
                setPackProgress((prev) => {
                  const existing = prev[pId] || {
                    packId: pId,
                    attempts: 1,
                    completions: 0,
                    completedSituationIds: [],
                    bestTimeSeconds: null,
                    lastPlayedAt: new Date().toISOString(),
                    isFavorite: false,
                  };
                  const sIds = existing.completedSituationIds.includes(sId)
                    ? existing.completedSituationIds
                    : [...existing.completedSituationIds, sId];
                  const bestTime =
                    existing.bestTimeSeconds === null
                      ? clearSec
                      : Math.min(existing.bestTimeSeconds, clearSec);
                  const updated = {
                    ...prev,
                    [pId]: {
                      ...existing,
                      completions: existing.completions + 1,
                      completedSituationIds: sIds,
                      bestTimeSeconds: bestTime,
                    },
                  };
                  savePackProgress(updated);
                  return updated;
                });
              }
            }
          }

          // Check Guided Tutorial Live Step Completion!
          if (activeModeRef.current === 'tutorials' && activeTutorialRef.current) {
            const tut = activeTutorialRef.current;
            const step = tut.steps[tutorialStepIdxRef.current];
            if (step) {
              let passed = false;
              if (step.checkType === 'reach_speed' && car.speed >= step.targetThreshold) {
                passed = true;
              } else if (
                step.checkType === 'powerslide_turn' &&
                car.isPowersliding &&
                car.speed > 12 &&
                Math.abs(input.steer) > 0.4
              ) {
                passed = true;
              } else if (step.checkType === 'jump_double' && car.isFlipping) {
                passed = true;
              } else if (
                step.checkType === 'score_goal' &&
                allEvents.some((e) => e.type === 'goal_orange')
              ) {
                passed = true;
              } else if (
                step.checkType === 'aerial_hit' &&
                allEvents.some((e) => e.type === 'aerial_touch')
              ) {
                passed = true;
              } else if (
                step.checkType === 'dribble_carry' &&
                car.dribbleTime >= step.targetThreshold
              ) {
                passed = true;
              } else if (
                step.checkType === 'wall_touch' &&
                allEvents.some((e) => e.type === 'wall_hit')
              ) {
                passed = true;
              } else if (
                step.checkType === 'clean_recovery' &&
                allEvents.some(
                  (e) =>
                    e.type === 'recovery_land' &&
                    (e.landingQuality === 'perfect' || e.landingQuality === 'clean')
                )
              ) {
                passed = true;
              }

              if (passed && goalPauseTimerRef.current <= 0) {
                soundEngine.playFlipResetChime();
                setCompletedTutorials((prev) => {
                  if (prev.includes(step.id)) return prev;
                  const next = [...prev, step.id];
                  saveCompletedTutorials(next);
                  return next;
                });
                const nextStep = tutorialStepIdxRef.current + 1;
                if (nextStep < tut.steps.length) {
                  showBanner(`✓ ${step.title.toUpperCase()} COMPLETE!`, 1800);
                  setTutorialStepIdx(nextStep);
                  tutorialStepIdxRef.current = nextStep;
                  setSituationIdx(nextStep);
                  situationIdxRef.current = nextStep;
                  loadSituationIntoArena(tut.steps[nextStep].situation);
                } else {
                  showBanner(`★ TUTORIAL LESSON COMPLETED! ★`, 2400);
                }
              }
            }
          }

          // Sample Rolling Replay Buffer at 20Hz
          if (elapsedSimTime - lastReplaySample >= 0.05) {
            lastReplaySample = elapsedSimTime;
            replayFramesRef.current.push({
              time: Math.round(shotTimerRef.current * 100) / 100,
              carPos: { ...car.position },
              carQuat: { ...car.quaternion },
              carSpeed: car.speed,
              carBoost: car.boost,
              carBoosting: car.isBoosting,
              ballPos: { ...ball.position },
              ballVel: { ...ball.velocity },
              ballSpeed: ball.speed,
            });
            if (replayFramesRef.current.length > 500) {
              replayFramesRef.current.shift();
            }
          }

          // Accumulate player training time & stats
          statsRef.current.totalTrainingSeconds += rawDt;
          statsRef.current.timeByMode[activeModeRef.current] =
            (statsRef.current.timeByMode[activeModeRef.current] || 0) + rawDt;
          if (car.isBoosting) {
            statsRef.current.totalBoostUsed += 33.3 * rawDt;
          }
          if (car.isDribbling) {
            statsRef.current.dribbleSeconds += rawDt;
            statsRef.current.longestAirDribbleSec = Math.max(
              statsRef.current.longestAirDribbleSec,
              car.dribbleTime
            );
          }
          if (elapsedSimTime - lastStatsSave >= 3.0) {
            lastStatsSave = elapsedSimTime;
            setStats({ ...statsRef.current });
            saveStats(statsRef.current);
          }
        }

        // 3. Dual Camera System: Caméra Ballon (Ball Cam) vs Caméra Libre (Free Cam with 360° Orbit & Phonk League Velocity Follow)
        const camCfg = cfg.camera;
        const speedNorm = clamp(car.speed / 23.0, 0, 1.4);
        const dynamicDistOffset =
          speedNorm * (1 - camCfg.stiffness * 0.82) * 1.45 +
          (car.isSupersonic ? 0.65 : 0);
        const dist = camCfg.distance + dynamicDistOffset;
        const height = camCfg.height;

        if (ballCamRef.current) {
          // CAMÉRA BALLON: Tracks Ball relative to Car with smooth overhead retraction
          const dx = ball.position.x - car.position.x;
          const dy = ball.position.y - car.position.y;
          const dz = ball.position.z - car.position.z;
          const horizDist = Math.sqrt(dx * dx + dz * dz);

          let dirX = 0;
          let dirZ = 1;
          if (horizDist > 0.8) {
            dirX = dx / horizDist;
            dirZ = dz / horizDist;
          } else {
            dirX = car.forward.x;
            dirZ = car.forward.z;
          }

          const overheadFactor = clamp(dy / Math.max(4, horizDist), 0, 1.2);
          _desiredCamPos.set(
            car.position.x - dirX * (dist + overheadFactor * 1.8),
            Math.max(1.4, car.position.y + height - overheadFactor * 0.9),
            car.position.z - dirZ * (dist + overheadFactor * 1.8)
          );
          _desiredCamLook.set(
            ball.position.x * 0.76 + car.position.x * 0.24,
            Math.min(ARENA_HEIGHT - 2, ball.position.y * 0.7 + car.position.y * 0.3 + 0.55),
            ball.position.z * 0.76 + car.position.z * 0.24
          );
        } else {
          // CAMÉRA LIBRE: Velocity-aligned Car Cam when driving (Phonk League feel) + full 360° user orbit yaw & pitch offsets
          const horizVelMag = Math.hypot(car.velocity.x, car.velocity.z);
          const forwardDotVel =
            car.forward.x * car.velocity.x + car.forward.z * car.velocity.z;
          const useVelHeading =
            horizVelMag > 2.5 &&
            forwardDotVel > -1.0 &&
            Math.abs(freeCamYawOffsetRef.current) < 0.05;
          const baseYaw = useVelHeading
            ? Math.atan2(
                car.forward.x * 0.55 + (car.velocity.x / horizVelMag) * 0.45,
                car.forward.z * 0.55 + (car.velocity.z / horizVelMag) * 0.45
              )
            : Math.atan2(car.forward.x, car.forward.z);
          const totalYaw = baseYaw + freeCamYawOffsetRef.current;
          const pitchOff = freeCamPitchOffsetRef.current;

          const nx = Math.sin(totalYaw);
          const nz = Math.cos(totalYaw);

          _desiredCamPos.set(
            car.position.x - nx * dist * Math.cos(pitchOff * 0.6),
            Math.max(1.4, car.position.y + height + Math.sin(pitchOff) * dist * 0.65),
            car.position.z - nz * dist * Math.cos(pitchOff * 0.6)
          );
          _desiredCamLook.set(
            car.position.x + nx * 11,
            car.position.y + 1.2 + Math.sin((camCfg.angle * Math.PI) / 180 - pitchOff * 0.45) * 6,
            car.position.z + nz * 11
          );
        }

        // Clamp camera inside Arena bounds so walls never block the view
        _desiredCamPos.x = clamp(_desiredCamPos.x, -ARENA_HALF_W + 1.8, ARENA_HALF_W - 1.8);
        _desiredCamPos.y = clamp(_desiredCamPos.y, 1.2, ARENA_HEIGHT - 1.5);
        _desiredCamPos.z = clamp(_desiredCamPos.z, -ARENA_HALF_L + 1.8, ARENA_HALF_L - 1.8);

        const posLambda = 8 + camCfg.stiffness * 14 * camCfg.transitionSpeed;
        const lookLambda = 12 + camCfg.swivelSpeed * 2.2;
        const posAlpha = 1 - Math.exp(-posLambda * rawDt);
        const lookAlpha = 1 - Math.exp(-lookLambda * rawDt);

        smoothCamPos.lerp(_desiredCamPos, posAlpha);
        smoothCamLook.lerp(_desiredCamLook, lookAlpha);

        camera.position.copy(smoothCamPos);
        if (traumaRef.current > 0.01) {
          const shake = traumaRef.current * traumaRef.current * 0.45;
          camera.position.x += (Math.random() - 0.5) * shake;
          camera.position.y += (Math.random() - 0.5) * shake;
          traumaRef.current = Math.max(0, traumaRef.current - rawDt * 2.4);
        }
        camera.lookAt(smoothCamLook);
      }

      // 4. Sync 3D Meshes with Physics State
      currentObjs.carRig.root.position.set(car.position.x, car.position.y, car.position.z);
      currentObjs.carRig.root.quaternion.set(
        car.quaternion.x,
        car.quaternion.y,
        car.quaternion.z,
        car.quaternion.w
      );
      currentObjs.carRig.hitboxWireframe.visible = cfg.gameplay.showHitboxWireframe;

      // Animate Dual Plasma Boost Flames
      currentObjs.carRig.boostFlameLeft.visible = car.isBoosting;
      currentObjs.carRig.boostFlameRight.visible = car.isBoosting;
      if (car.isBoosting) {
        const flicker = 0.85 + Math.random() * 0.4;
        currentObjs.carRig.boostFlameLeft.scale.set(1, 1, flicker);
        currentObjs.carRig.boostFlameRight.scale.set(1, 1, flicker);
      }

      // Animate Authentic Rocket League Supersonic Rear Wheel Trails
      const showSupersonicTrails = car.isSupersonic && car.onGround;
      currentObjs.carRig.supersonicTrailLeft.visible = showSupersonicTrails;
      currentObjs.carRig.supersonicTrailRight.visible = showSupersonicTrails;
      if (showSupersonicTrails) {
        const pulse = 0.9 + Math.random() * 0.35;
        currentObjs.carRig.supersonicTrailLeft.scale.set(1, 1, pulse);
        currentObjs.carRig.supersonicTrailRight.scale.set(1, 1, pulse);
      }

      // Animate Floating 3D Ball Direction Arrow above Car Roof in Free Cam (just like Rocket League!)
      if (!ballCamRef.current && gameStateRef.current === 'playing') {
        currentObjs.ballArrowMesh.visible = true;
        currentObjs.ballArrowMesh.position.set(
          car.position.x,
          car.position.y + 1.85,
          car.position.z
        );
        currentObjs.ballArrowMesh.lookAt(ball.position.x, ball.position.y, ball.position.z);
      } else {
        currentObjs.ballArrowMesh.visible = false;
      }

      // Animate 3D Goal Explosion Shockwave Sphere & Ring
      if (currentObjs.goalExplosionRig.group.visible) {
        const p = goalExplosionProgressRef.current;
        const sphereScale = 0.6 + p * 8.5;
        currentObjs.goalExplosionRig.coreSphere.scale.setScalar(sphereScale);
        (currentObjs.goalExplosionRig.coreSphere.material as THREE.MeshBasicMaterial).opacity =
          Math.max(0, (1 - p) * 0.65);

        const ringScale = 0.8 + p * 12.0;
        currentObjs.goalExplosionRig.shockRing.scale.setScalar(ringScale);
        currentObjs.goalExplosionRig.shockRing.lookAt(camera.position);
        (currentObjs.goalExplosionRig.shockRing.material as THREE.MeshBasicMaterial).opacity =
          Math.max(0, (1 - p) * 0.9);
      }

      // Animate Wheels (Spin + Front Steering)
      currentObjs.carRig.wheels.forEach((w, idx) => {
        w.rotation.x = car.wheelRotation;
        w.rotation.y = idx < 2 ? car.steerAngle : 0;
      });

      // Keep car contact shadow projected onto floor
      currentObjs.carRig.contactShadow.visible = car.position.y < 6.0;

      // Sync Holographic Ghost Car Mesh (Replays previous attempt)
      const ghostSamples = savedGhostRunRef.current;
      if (
        ghostEnabledRef.current &&
        gameStateRef.current === 'playing' &&
        ghostSamples.length > 2 &&
        shotTimerRef.current <= ghostSamples[ghostSamples.length - 1].time
      ) {
        // Find sample matching shotTimerRef.current
        const idx = Math.min(
          ghostSamples.length - 1,
          Math.floor(shotTimerRef.current / 0.04)
        );
        const gs = ghostSamples[idx];
        if (gs) {
          currentObjs.ghostCarMesh.visible = true;
          currentObjs.ghostCarMesh.position.set(gs.pos.x, gs.pos.y, gs.pos.z);
          currentObjs.ghostCarMesh.quaternion.set(
            gs.quat.x,
            gs.quat.y,
            gs.quat.z,
            gs.quat.w
          );
        } else {
          currentObjs.ghostCarMesh.visible = false;
        }
      } else {
        currentObjs.ghostCarMesh.visible = false;
      }

      // Sync Top-Corner Precision Goal Targets
      currentObjs.goalTargetsGroup.visible = targetsEnabledRef.current;
      if (targetsEnabledRef.current) {
        const pulse = 1 + Math.sin(elapsedSimTime * 4.5) * 0.06;
        currentObjs.goalTargetsGroup.children.forEach((c) => {
          c.scale.set(pulse, pulse, 1);
        });
      }

      // Sync Bot Defender Mesh
      if (botRef.current.active) {
        currentObjs.botRig.root.visible = true;
        currentObjs.botRig.root.position.set(
          botRef.current.position.x,
          botRef.current.position.y,
          botRef.current.position.z
        );
        currentObjs.botRig.root.rotation.set(0, botRef.current.yaw, 0);
      } else {
        currentObjs.botRig.root.visible = false;
      }

      // Sync Quantum-Core Ball Mesh, Equatorial Energy Ring & Ground Indicator
      currentObjs.ballRig.root.position.set(
        ball.position.x,
        ball.position.y,
        ball.position.z
      );
      currentObjs.ballRig.mesh.rotation.x += ball.angularVelocity.x * rawDt;
      currentObjs.ballRig.mesh.rotation.y += ball.angularVelocity.y * rawDt;
      currentObjs.ballRig.mesh.rotation.z += ball.angularVelocity.z * rawDt;
      currentObjs.ballRig.equatorRing.rotation.z += (1.5 + ball.speed * 0.15) * rawDt;

      currentObjs.ballRig.groundIndicator.position.set(
        ball.position.x,
        0.03,
        ball.position.z
      );
      const ringScale = clamp(1.3 - (ball.position.y / ARENA_HEIGHT) * 0.65, 0.5, 1.3);
      currentObjs.ballRig.outerRing.scale.set(ringScale, ringScale, 1);

      // Sync Holographic Crystal Boost Pads (spinning + active visibility)
      pads.forEach((pad) => {
        const rig = currentObjs.padsRig.padMeshes.get(pad.id);
        if (rig) {
          rig.orb.visible = pad.active;
          if (pad.active) {
            rig.orb.rotation.y = elapsedSimTime * (pad.isBig ? 2.4 : 1.6);
            if (pad.isBig) {
              rig.orb.position.y = 0.08 + Math.sin(elapsedSimTime * 3 + pad.id) * 0.12;
            }
          }
        }
      });

      // Sync 3D Ball Trajectory Line
      currentObjs.trajectoryLine.visible =
        cfg.gameplay.showBallTrajectory && ball.speed > 1.5;
      if (currentObjs.trajectoryLine.visible) {
        const pts = predictBallTrajectory(ball, cfg.gameplay, MAX_TRAJ_PTS, 0.045);
        const attr = currentObjs.trajectoryLine.geometry.getAttribute(
          'position'
        ) as THREE.BufferAttribute;
        for (let i = 0; i < MAX_TRAJ_PTS; i++) {
          const p = pts[i] || pts[pts.length - 1] || ball.position;
          attr.setXYZ(i, p.x, p.y, p.z);
        }
        attr.needsUpdate = true;
      }

      // Update Zero-GC Particle Pool
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particlePool[i];
        if (p.active) {
          p.life -= rawDt;
          if (p.life <= 0) {
            p.active = false;
            _dummyPos.set(0, -100, 0);
            _dummyScale.setScalar(0.001);
          } else {
            p.x += p.vx * rawDt;
            p.y += p.vy * rawDt;
            p.z += p.vz * rawDt;
            _dummyPos.set(p.x, p.y, p.z);
            const s = (p.life / p.maxLife) * p.scale;
            _dummyScale.setScalar(s);
          }
        } else {
          _dummyPos.set(0, -100, 0);
          _dummyScale.setScalar(0.001);
        }
        _dummyMat4.compose(_dummyPos, _dummyQuat, _dummyScale);
        particleMesh.setMatrixAt(i, _dummyMat4);
      }
      particleMesh.instanceMatrix.needsUpdate = true;

      // Throttle React HUD Telemetry State Updates to ~10Hz
      if (now - lastHudUpdate >= 100) {
        lastHudUpdate = now;
        const currentSit =
          situationsListRef.current[situationIdxRef.current] ||
          FREEPLAY_DEFAULT_SITUATION;
        setTelemetry({
          speedKmh: toRocketLeagueKmh(car.speed),
          ballSpeedKmh: toRocketLeagueKmh(ball.speed),
          boost: car.boost,
          isSupersonic: car.isSupersonic,
          ballCam: ballCamRef.current,
          freeCamOffsetActive:
            Math.abs(freeCamYawOffsetRef.current) > 0.05 ||
            Math.abs(freeCamPitchOffsetRef.current) > 0.05,
          onGround: car.onGround,
          surfaceType: car.surfaceType,
          canDodge: car.canDodge || car.hasFlipReset,
          hasFlipReset: car.hasFlipReset,
          dribbleTime: car.dribbleTime,
          isDribbling: car.isDribbling,
          lastTouchSpeed: ball.lastTouchSpeed,
          lastTouchType: ball.lastTouchType,
          lastLandingQuality: car.lastLandingQuality,
          lastLandingScore: car.lastLandingScore,
          shotTimer: shotTimerRef.current,
          timeRemaining:
            currentSit.timeLimit > 0
              ? Math.max(0, currentSit.timeLimit - shotTimerRef.current)
              : null,
          streak: streakRef.current,
          blueScore: blueScoreRef.current,
          orangeScore: orangeScoreRef.current,
          sessionGoals: sessionGoalsRef.current,
          sessionShots: sessionShotsRef.current,
          liveInputs: { ...liveInputsRef.current },
        });
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    frameId = requestAnimationFrame(tick);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.dispose();
    };
  }, [handleNextSituation, handleResetSituation, loadSituationIntoArena, pushTicker, showBanner]);

  const currentSituation =
    situationsList[situationIdx] || FREEPLAY_DEFAULT_SITUATION;

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950 select-none">
      {/* Dedicated Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        data-testid="arena-canvas-container"
        onMouseDown={(e) => {
          if (gameStateRef.current !== 'playing') return;
          if (!ballCamRef.current) {
            // In Free Cam mode, dragging with Left/Middle mouse orbits the Free Camera 360°
            isMouseOrbitingRef.current = true;
            lastMousePosRef.current = { x: e.clientX, y: e.clientY };
          }
          if (e.button === 0 && ballCamRef.current) {
            mouseJumpJustPressedRef.current = true;
            mouseJumpHeldRef.current = true;
          } else if (e.button === 2) {
            mouseBoostHeldRef.current = true;
          }
        }}
        onMouseMove={(e) => {
          if (isMouseOrbitingRef.current && !ballCamRef.current) {
            const dx = e.clientX - lastMousePosRef.current.x;
            const dy = e.clientY - lastMousePosRef.current.y;
            lastMousePosRef.current = { x: e.clientX, y: e.clientY };
            freeCamYawOffsetRef.current -= dx * 0.007;
            freeCamPitchOffsetRef.current = clamp(
              freeCamPitchOffsetRef.current + dy * 0.005,
              -0.5,
              0.85
            );
          }
        }}
        onMouseUp={(e) => {
          isMouseOrbitingRef.current = false;
          if (e.button === 0) mouseJumpHeldRef.current = false;
          if (e.button === 2) mouseBoostHeldRef.current = false;
        }}
        onContextMenu={(e) => e.preventDefault()}
        className="w-full h-full"
      />

      {/* 1. TITLE SCREEN STATE */}
      {gameState === 'title' && (
        <TitleScreen
          onStartGame={(mode = 'freeplay') => {
            // Standard Free Play disables bot unless user explicitly launches 1v1
            const offBot: BotCarState = {
              ...botRef.current,
              active: false,
            };
            botRef.current = offBot;
            setBotState(offBot);
            handleStartMode(mode, 0);
          }}
          onStart1v1Match={handleStart1v1Match}
          onOpenHub={(tab) => {
            if (tab === 'garage') setHubSection('garage');
            else if (tab === 'settings') setHubSection('settings');
            else setHubSection('freeplay');
            setGameState('paused');
          }}
        />
      )}

      {/* 2. ACTIVE PLAYING HUD STATE */}
      {gameState === 'playing' && (
        <PlayingHUD
          telemetry={telemetry}
          goalCelebration={goalCelebration}
          tickerFeed={tickerFeed}
          activeMode={activeMode}
          activePack={activePack}
          activeSituation={currentSituation}
          situationIndex={situationIdx}
          totalSituations={situationsList.length}
          activeTutorial={activeTutorial}
          tutorialStepIndex={tutorialStepIdx}
          bannerMessage={bannerMessage}
          isMuted={isMuted}
          unlimitedBoost={unlimitedBoost}
          isNightMode={garage.arenaTheme !== 'futuristic'}
          targetsEnabled={targetsEnabled}
          ghostEnabled={ghostEnabled}
          gameSpeed={settings.gameplay.gameSpeed}
          gameplaySettings={settings.gameplay}
          onUpdateGameplaySetting={(key, value) => {
            setSettings((prev) => ({
              ...prev,
              gameplay: {
                ...prev.gameplay,
                [key]: value,
              },
            }));
          }}
          botState={botState}
          onQuickAction={handleQuickAction}
          onSetCameraMode={(useBallCam) => {
            ballCamRef.current = useBallCam;
            setTelemetry((prev) => ({ ...prev, ballCam: useBallCam }));
            showBanner(
              useBallCam
                ? 'CAMÉRA BALLON ACTIVÉE (BALL CAM)'
                : 'CAMÉRA LIBRE ACTIVÉE (FREE CAM — ORBIT: IJKL / SOURIS)',
              1400
            );
          }}
          onResetFreeCamView={() => {
            freeCamYawOffsetRef.current = 0;
            freeCamPitchOffsetRef.current = 0;
            showBanner('CAMÉRA LIBRE RECENTRÉE', 1100);
          }}
          onToggleMute={() => {
            const m = soundEngine.toggleMute();
            setIsMuted(m);
          }}
          onOpenHub={(tab) => {
            if (tab === 'replays') setHubSection('replays');
            else
              setHubSection(
                activeMode === 'custom_pack'
                  ? 'packs'
                  : activeMode === 'mechanics'
                  ? 'mechanics'
                  : activeMode
              );
            setGameState('paused');
          }}
          onOpenReplay={() => {
            setHubSection('replays');
            setGameState('paused');
          }}
          onPrevSituation={handlePrevSituation}
          onNextSituation={handleNextSituation}
          onResetSituation={handleResetSituation}
        />
      )}

      {/* 3. PAUSED / TRAINING HUB MODAL STATE */}
      {gameState === 'paused' && (
        <TrainingHubModal
          initialSection={hubSection}
          activeMode={activeMode}
          settings={settings}
          garage={garage}
          stats={stats}
          customPacks={customPacks}
          packProgress={packProgress}
          mechanicsProgress={mechanicsProgress}
          completedTutorials={completedTutorials}
          liveReplayFrames={replayFramesRef.current}
          liveReplayEvents={replayEventsRef.current}
          savedReplays={savedReplays}
          onResume={() => setGameState('playing')}
          onReturnToTitle={() => setGameState('title')}
          onStartMode={handleStartMode}
          onStartMechanic={handleStartMechanic}
          onStartTutorial={handleStartTutorial}
          onLaunchPack={handleLaunchPack}
          onToggleFavoritePack={(packId) => {
            setPackProgress((prev) => {
              const existing = prev[packId] || {
                packId,
                attempts: 0,
                completions: 0,
                completedSituationIds: [],
                bestTimeSeconds: null,
                lastPlayedAt: new Date().toISOString(),
                isFavorite: false,
              };
              const next = {
                ...prev,
                [packId]: { ...existing, isFavorite: !existing.isFavorite },
              };
              savePackProgress(next);
              return next;
            });
          }}
          onSaveCustomPack={(pack) => {
            setCustomPacks((prev) => {
              const idx = prev.findIndex((p) => p.id === pack.id);
              const next =
                idx >= 0
                  ? prev.map((p, i) => (i === idx ? pack : p))
                  : [pack, ...prev];
              saveCustomPacks(next);
              return next;
            });
          }}
          onDeleteCustomPack={(packId) => {
            setCustomPacks((prev) => {
              const next = prev.filter((p) => p.id !== packId);
              saveCustomPacks(next);
              return next;
            });
          }}
          onChangeGarage={setGarage}
          onChangeSettings={setSettings}
          onSaveCurrentReplay={(title) => {
            const newReplay: ReplaySession = {
              id: `rep-${Date.now()}`,
              title: title || 'Training Replay',
              mode: activeMode,
              recordedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
              duration:
                replayFramesRef.current[replayFramesRef.current.length - 1]?.time || 0,
              frames: [...replayFramesRef.current],
              events: [...replayEventsRef.current],
            };
            setSavedReplays((prev) => {
              const next = [newReplay, ...prev].slice(0, 8);
              saveReplays(next);
              return next;
            });
            showBanner('REPLAY CLIP SAVED!', 1600);
          }}
          onDeleteReplay={(id) => {
            setSavedReplays((prev) => {
              const next = prev.filter((r) => r.id !== id);
              saveReplays(next);
              return next;
            });
          }}
          onPreviewReplayFrame={(frame, camMode) => {
            replayPreviewOverrideRef.current = {
              active: true,
              frame,
              camMode,
            };
          }}
          onResetAllData={() => {
            resetAllSaveData();
            setSettings(DEFAULT_SETTINGS);
            setGarage(DEFAULT_GARAGE);
            setStats(DEFAULT_STATS);
            setCustomPacks([]);
            setPackProgress({});
            setMechanicsProgress({});
            setCompletedTutorials([]);
            setSavedReplays([]);
          }}
        />
      )}

      {/* 4. PACK COMPLETE / VICTORY SUMMARY MODAL (`gameover` state) */}
      {gameState === 'gameover' && packSummary && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-6 bg-slate-950/85">
          <div className="w-full max-w-md p-6 rounded-2xl bg-slate-900 border border-amber-500/60 shadow-2xl text-center flex flex-col gap-5">
            <div>
              <span className="text-xs font-mono uppercase tracking-widest text-amber-400">
                TRAINING SESSION COMPLETE
              </span>
              <h2 className="text-3xl font-display font-extrabold italic uppercase text-slate-100 mt-1">
                {packSummary.title}
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-[10px] font-mono text-slate-400 uppercase">
                  GOALS SCORED
                </div>
                <div className="text-2xl font-display font-bold text-emerald-400 tabular-nums mt-0.5">
                  {packSummary.goals}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-[10px] font-mono text-slate-400 uppercase">
                  CLEAR TIME
                </div>
                <div className="text-2xl font-display font-bold text-amber-400 tabular-nums mt-0.5">
                  {packSummary.clearTimeSec}s
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-[10px] font-mono text-slate-400 uppercase">
                  PEAK SHOT
                </div>
                <div className="text-2xl font-display font-bold text-sky-400 tabular-nums mt-0.5">
                  {packSummary.peakShotKmh} km/h
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={() => {
                  setSituationIdx(0);
                  situationIdxRef.current = 0;
                  loadSituationIntoArena(situationsList[0]);
                  setGameState('playing');
                }}
                className="px-6 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-lg uppercase tracking-wider cursor-pointer"
              >
                Play Pack Again [Enter]
              </button>
              <button
                type="button"
                onClick={() => {
                  setHubSection('packs');
                  setGameState('paused');
                }}
                className="px-5 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-display font-bold text-base uppercase tracking-wider cursor-pointer"
              >
                Browse Packs
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
