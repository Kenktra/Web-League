import {
  AllSettings,
  GarageConfig,
  PackProgress,
  PlayerStats,
  ReplaySession,
  TrainingPack,
} from '../types/game';

const STORAGE_KEYS = {
  SETTINGS: 'rocket_web_settings_v1',
  GARAGE: 'rocket_web_garage_v2',
  STATS: 'rocket_web_stats_v1',
  CUSTOM_PACKS: 'rocket_web_custom_packs_v1',
  PACK_PROGRESS: 'rocket_web_pack_progress_v1',
  MECHANICS_PROGRESS: 'rocket_web_mechanics_progress_v1',
  TUTORIALS_COMPLETED: 'rocket_web_tutorials_v1',
  SAVED_REPLAYS: 'rocket_web_replays_v1',
};

export const DEFAULT_SETTINGS: AllSettings = {
  gameplay: {
    steeringSensitivity: 1.35,
    aerialSensitivity: 1.4,
    rotationSensitivity: 1.4,
    controllerDeadzone: 0.1,
    dodgeDeadzone: 0.45,
    cameraShake: true,
    vibration: true,
    unlimitedBoostInFreePlay: true,
    showBallTrajectory: false,
    showHitboxWireframe: false,
    gameSpeed: 1.0,
    ballBounciness: 1.0,
    gravityMultiplier: 1.0,
  },
  camera: {
    fov: 104,
    distance: 9.8,
    height: 3.3,
    angle: -4.0,
    stiffness: 0.65,
    swivelSpeed: 5.0,
    transitionSpeed: 1.2,
    defaultBallCam: true,
    ballCamToggleMode: 'toggle',
  },
  controls: {
    throttleForward: 'KeyW',
    throttleReverse: 'KeyS',
    steerLeft: 'KeyA',
    steerRight: 'KeyD',
    pitchUp: 'KeyS',
    pitchDown: 'KeyW',
    jump: 'Space',
    boost: 'ShiftLeft',
    powerslide: 'KeyC',
    airRoll: 'ControlLeft',
    airRollLeft: 'KeyQ',
    airRollRight: 'KeyE',
    ballCam: 'Tab',
    resetShot: 'KeyR',
  },
};

export const DEFAULT_GARAGE: GarageConfig = {
  bodyModel: 'vanguard',
  primaryColor: '#1d4ed8',
  accentColor: '#1e40af',
  paintFinish: 'metallic',
  wheelModel: 'apex_rim',
  wheelColor: '#1e293b',
  boostColor: '#f59e0b',
  trailColor: '#38bdf8',
  decal: 'none',
  arenaTheme: 'classic',
};

export const DEFAULT_STATS: PlayerStats = {
  totalTrainingSeconds: 0,
  sessionsCount: 1,
  totalAttempts: 0,
  totalShots: 0,
  goalsScored: 0,
  ballTouches: 0,
  aerialTouches: 0,
  wallHits: 0,
  dribbleSeconds: 0,
  cleanRecoveries: 0,
  flipResets: 0,
  totalBoostUsed: 0,
  boostPadsCollected: 0,
  fastestGoalKmh: 0,
  longestAirDribbleSec: 0,
  highestAerialMeters: 0,
  timeByMode: {
    freeplay: 0,
    mechanics: 0,
    shots: 0,
    aerial: 0,
    wall: 0,
    recovery: 0,
    dribbling: 0,
    boost: 0,
    tutorials: 0,
    custom_pack: 0,
  },
  dailyHistory: [
    {
      date: new Date().toISOString().slice(0, 10),
      trainingMinutes: 0,
      goals: 0,
      shots: 0,
      accuracy: 0,
    },
  ],
};

function safeGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

function safeGetArray<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function loadSettings(): AllSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      gameplay: { ...DEFAULT_SETTINGS.gameplay, ...parsed.gameplay },
      camera: { ...DEFAULT_SETTINGS.camera, ...parsed.camera },
      controls: { ...DEFAULT_SETTINGS.controls, ...parsed.controls },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AllSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function loadGarage(): GarageConfig {
  return safeGet(STORAGE_KEYS.GARAGE, DEFAULT_GARAGE);
}

export function saveGarage(garage: GarageConfig): void {
  try {
    localStorage.setItem(STORAGE_KEYS.GARAGE, JSON.stringify(garage));
  } catch {
    // ignore
  }
}

export function loadStats(): PlayerStats {
  const s = safeGet(STORAGE_KEYS.STATS, DEFAULT_STATS);
  return {
    ...DEFAULT_STATS,
    ...s,
    timeByMode: { ...DEFAULT_STATS.timeByMode, ...(s.timeByMode || {}) },
    dailyHistory: Array.isArray(s.dailyHistory) && s.dailyHistory.length > 0 ? s.dailyHistory : DEFAULT_STATS.dailyHistory,
  };
}

export function saveStats(stats: PlayerStats): void {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const history = [...stats.dailyHistory];
    const todayEntry = history.find((h) => h.date === today);
    const acc = stats.totalShots > 0 ? Math.round((stats.goalsScored / stats.totalShots) * 100) : 0;
    if (todayEntry) {
      todayEntry.trainingMinutes = Math.round((stats.totalTrainingSeconds / 60) * 10) / 10;
      todayEntry.goals = stats.goalsScored;
      todayEntry.shots = stats.totalShots;
      todayEntry.accuracy = acc;
    } else {
      history.push({
        date: today,
        trainingMinutes: Math.round((stats.totalTrainingSeconds / 60) * 10) / 10,
        goals: stats.goalsScored,
        shots: stats.totalShots,
        accuracy: acc,
      });
    }
    const updated = { ...stats, dailyHistory: history.slice(-14) };
    localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(updated));
  } catch {
    // ignore
  }
}

export function loadCustomPacks(): TrainingPack[] {
  return safeGetArray<TrainingPack>(STORAGE_KEYS.CUSTOM_PACKS, []);
}

export function saveCustomPacks(packs: TrainingPack[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CUSTOM_PACKS, JSON.stringify(packs));
  } catch {
    // ignore
  }
}

export function loadPackProgress(): Record<string, PackProgress> {
  return safeGet<Record<string, PackProgress>>(STORAGE_KEYS.PACK_PROGRESS, {});
}

export function savePackProgress(progress: Record<string, PackProgress>): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PACK_PROGRESS, JSON.stringify(progress));
  } catch {
    // ignore
  }
}

export function loadMechanicsProgress(): Record<string, number> {
  return safeGet<Record<string, number>>(STORAGE_KEYS.MECHANICS_PROGRESS, {});
}

export function saveMechanicsProgress(progress: Record<string, number>): void {
  try {
    localStorage.setItem(STORAGE_KEYS.MECHANICS_PROGRESS, JSON.stringify(progress));
  } catch {
    // ignore
  }
}

export function loadCompletedTutorials(): string[] {
  return safeGetArray<string>(STORAGE_KEYS.TUTORIALS_COMPLETED, []);
}

export function saveCompletedTutorials(ids: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.TUTORIALS_COMPLETED, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function loadSavedReplays(): ReplaySession[] {
  return safeGetArray<ReplaySession>(STORAGE_KEYS.SAVED_REPLAYS, []);
}

export function saveReplays(replays: ReplaySession[]): void {
  try {
    // Cap stored replays to latest 8 to stay well within localStorage quota
    localStorage.setItem(STORAGE_KEYS.SAVED_REPLAYS, JSON.stringify(replays.slice(0, 8)));
  } catch {
    // ignore
  }
}

export function exportAllSaveData(): string {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: loadSettings(),
    garage: loadGarage(),
    stats: loadStats(),
    customPacks: loadCustomPacks(),
    packProgress: loadPackProgress(),
    mechanicsProgress: loadMechanicsProgress(),
    completedTutorials: loadCompletedTutorials(),
  };
  return JSON.stringify(payload, null, 2);
}

export function importAllSaveData(jsonString: string): boolean {
  try {
    const data = JSON.parse(jsonString);
    if (!data || typeof data !== 'object') return false;
    if (data.settings) saveSettings(data.settings);
    if (data.garage) saveGarage(data.garage);
    if (data.stats) saveStats(data.stats);
    if (Array.isArray(data.customPacks)) saveCustomPacks(data.customPacks);
    if (data.packProgress) savePackProgress(data.packProgress);
    if (data.mechanicsProgress) saveMechanicsProgress(data.mechanicsProgress);
    if (Array.isArray(data.completedTutorials)) saveCompletedTutorials(data.completedTutorials);
    return true;
  } catch {
    return false;
  }
}

export function resetAllSaveData(): void {
  try {
    Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}
