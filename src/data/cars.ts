import type { ArenaId, ArenaTheme, CarConfig, CarModelId } from '../engine/game/types';

export interface CarPreset {
  id: CarModelId;
  name: string;
  klass: string;
  tagline: string;
  stats: { speed: number; accel: number; handling: number };
  config: CarConfig;
}

export const CAR_PRESETS: CarPreset[] = [
  {
    id: 'vortex',
    name: 'VORTEX GT',
    klass: 'HYPER',
    tagline: 'Low, wide, surgically fast. The league benchmark.',
    stats: { speed: 84, accel: 78, handling: 88 },
    config: {
      model: 'vortex',
      primary: '#0b6cff',
      secondary: '#071b33',
      accent: '#00e5ff',
      wheel: '#c9d6e4',
      boost: '#00e5ff',
      finish: 'gloss',
    },
  },
  {
    id: 'specter',
    name: 'SPECTER',
    klass: 'STEALTH',
    tagline: 'Angular composite shell. Built to disappear, then strike.',
    stats: { speed: 92, accel: 90, handling: 74 },
    config: {
      model: 'specter',
      primary: '#1b2230',
      secondary: '#0a0d13',
      accent: '#ff2bd6',
      wheel: '#2b3442',
      boost: '#ff2bd6',
      finish: 'metal',
    },
  },
  {
    id: 'titan',
    name: 'TITAN R',
    klass: 'MUSCLE',
    tagline: 'Heavy steel, huge torque, zero apology.',
    stats: { speed: 78, accel: 86, handling: 80 },
    config: {
      model: 'titan',
      primary: '#ff6e1a',
      secondary: '#241008',
      accent: '#ffb800',
      wheel: '#d9c9a8',
      boost: '#ff8a24',
      finish: 'gloss',
    },
  },
  {
    id: 'nova',
    name: 'NOVA X',
    klass: 'PROTOTYPE',
    tagline: 'Laboratory chassis. Silent until the boost ignites.',
    stats: { speed: 96, accel: 82, handling: 84 },
    config: {
      model: 'nova',
      primary: '#e9f4ff',
      secondary: '#0d1620',
      accent: '#7dff5a',
      wheel: '#151b23',
      boost: '#7dff5a',
      finish: 'matte',
    },
  },
];

export const ARENA_THEMES: Record<ArenaId, ArenaTheme> = {
  docks: {
    id: 'docks',
    name: 'NEON DOCKS',
    tagline: 'Container yard, midnight, rain on the asphalt.',
    sky: ['#040a14', '#0b2a3a'],
    fog: '#06121c',
    fieldBase: '#0a1a24',
    accentA: '#00e5ff',
    accentB: '#ff6e1a',
    line: '#c9f3ff',
    wallBase: '#081018',
    wallAccent: '#00e5ff',
    standBase: '#050a10',
    sun: '#bfe9ff',
    ambient: '#0a2c3c',
    fogDensity: 0.0055,
    sunIntensity: 2.1,
    style: 'neon',
  },
  sunset: {
    id: 'sunset',
    name: 'SUNSET FREEWAY',
    tagline: 'Golden hour on an elevated ring road.',
    sky: ['#1a0722', '#ff5a2a'],
    fog: '#2a0f20',
    fieldBase: '#221020',
    accentA: '#ff2f8f',
    accentB: '#ffb800',
    line: '#ffe8d0',
    wallBase: '#160a18',
    wallAccent: '#ff2f8f',
    standBase: '#0f0613',
    sun: '#ffb27a',
    ambient: '#3a1630',
    fogDensity: 0.0044,
    sunIntensity: 2.4,
    style: 'sunset',
  },
  cryo: {
    id: 'cryo',
    name: 'CRYO DOME',
    tagline: 'Sub-zero arena under a frozen sky.',
    sky: ['#021018', '#0a4a5c'],
    fog: '#04121a',
    fieldBase: '#0b2028',
    accentA: '#7ef9ff',
    accentB: '#9a7dff',
    line: '#eaffff',
    wallBase: '#07131a',
    wallAccent: '#7ef9ff',
    standBase: '#041017',
    sun: '#d8ffff',
    ambient: '#0b3340',
    fogDensity: 0.006,
    sunIntensity: 2.0,
    style: 'cryo',
  },
};

export const DEFAULT_CAR: CarConfig = CAR_PRESETS[0].config;
export const DEFAULT_ARENA: ArenaId = 'docks';
