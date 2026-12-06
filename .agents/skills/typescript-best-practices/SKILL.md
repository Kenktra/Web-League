---
name: typescript-best-practices
description: >
  TypeScript architecture and strict typing patterns for Phaser games: decoupling pure simulation
  from Phaser scenes, discriminated unions for states/events/cards, strict tsconfig settings, safe
  event buses and resource cleanup. Use when structuring a TypeScript game, fixing type errors,
  typing Phaser registries/events, or decoupling logic for headless tests. Not for Phaser scene
  lifecycle or renderer APIs (`phaser-core`).
---

# TypeScript Best Practices for Games (Phaser)

Write game code that compiles under strict TypeScript, runs its rules without a browser, and
never leaks listeners or stale state across scene restarts.

## When to use

- Designing module boundaries in a TypeScript + Phaser codebase.
- Typing game states, actions, combat/card effects, inventories, save schemas, or typed event buses.
- Eliminating `any`, unsafe casts, circular imports, or Phaser coupling inside domain logic.

**Not this skill:** Phaser scene lifecycle, loader, cameras, and v3-to-v4 migration
(`phaser-core`); Arcade Physics APIs (`phaser-arcade-physics`); test runner workflows
(`game-testing`).

## Core workflow

1. **Inspect `tsconfig.json` and `package.json` first.** Check `"strict"`, `"noUncheckedIndexedAccess"`,
   `"moduleResolution"`, and the pinned `phaser` major version. Keep existing project conventions;
   tighten new modules even if legacy code is looser.
2. **Split Pure Simulation from Phaser Presentation.**
   - `shared/` or `domain/` / `rules/`: pure TypeScript types, state transitions, math, RNG,
     validation. **Zero `import Phaser`**, zero DOM/browser globals.
   - `scenes/` / `render/` / `ui/`: Phaser scenes, sprites, tweens, input adapters, audio
     triggers that read simulation state and emit typed commands back.
3. **Model state and actions with discriminated unions.** Exhaustive `switch` with `never`
   catches unhandled states or card/skill effects at compile time.
4. **Type every boundary.** Keys for textures, audio, scenes, registry values, and event payloads
   belong in shared constants or typed maps — never magic strings scattered across scenes.
5. **Clean up every subscription on scene `shutdown`/`destroy`.** Store listener references or
   bind `once('shutdown', ...)` so scene restarts never stack duplicate callbacks.
6. **Verify** with `npx tsc --noEmit` (or `npm run typecheck`) and unit tests on the pure layer.

## Patterns

### 1. Discriminated unions with exhaustiveness check

```ts
export type GamePhase =
  | { kind: 'lobby'; roomCode: string }
  | { kind: 'playing'; turn: number; activePlayerId: string }
  | { kind: 'gameover'; winnerId: string | null };

export function assertNever(value: never): never {
  throw new Error(`Unhandled variant: ${JSON.stringify(value)}`);
}

export function phaseLabel(phase: GamePhase): string {
  switch (phase.kind) {
    case 'lobby':
      return `Lobby ${phase.roomCode}`;
    case 'playing':
      return `Turn ${phase.turn}`;
    case 'gameover':
      return phase.winnerId ? `Winner: ${phase.winnerId}` : 'Draw';
    default:
      return assertNever(phase);
  }
}
```

### 2. Typed Event Bus (decoupled from `Phaser.Events.EventEmitter`)

```ts
export type GameEventMap = {
  'hp:changed': { entityId: string; current: number; max: number };
  'item:picked': { itemId: string; count: number };
  'phase:changed': { phase: GamePhase };
};

export class TypedBus<Events extends Record<string, unknown>> {
  private listeners = new Map<keyof Events, Set<(payload: never) => void>>();

  on<K extends keyof Events>(event: K, fn: (payload: Events[K]) => void): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as (payload: never) => void);
    return () => {
      set?.delete(fn as (payload: never) => void);
    };
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) (fn as (p: Events[K]) => void)(payload);
  }
}
```

Returning an unsubscribe function lets a Phaser scene collect disposers in an array and invoke
every disposer in `this.events.once(Phaser.Scenes.Events.SHUTDOWN, ...)`.

### 3. Safe indexing and runtime boundary validation

```ts
// With noUncheckedIndexedAccess: true, map/record lookups return T | undefined.
export function getRequired<K extends string, V>(
  table: Record<K, V>,
  key: K,
  context: string,
): V {
  const value = table[key];
  if (value === undefined) {
    throw new Error(`Missing key "${key}" in ${context}`);
  }
  return value;
}
```

Always validate external inputs (JSON saves, network payloads, `localStorage`, URL params) with
explicit type guards before trusting them as typed objects — TypeScript types are erased at
runtime.

### 4. Typing Phaser scene data & asset keys

```ts
export const SCENE_KEYS = {
  BOOT: 'boot',
  MENU: 'menu',
  PLAY: 'play',
  HUD: 'hud',
} as const;

export type SceneKey = (typeof SCENE_KEYS)[keyof typeof SCENE_KEYS];

export interface PlaySceneInitData {
  levelId: string;
  seed: number;
}
```

## Gotchas

- **`any` or `as unknown as T` at event/registry boundaries** → hides breaking refactors when a
  payload changes. Wrap `scene.registry` or `EventEmitter` behind typed helpers.
- **`import Phaser` inside game rules/math modules** → pulls `window`/`document`/`Canvas` into
  Node tests and crashes Vitest/`node --test`. Keep simulation modules Phaser-free.
- **Circular imports between scenes, entities, and managers** → causes `undefined` class/const
  at runtime in ESM. Put shared interfaces and event maps in leaf `types.ts` files.
- **Forgetting `noUncheckedIndexedAccess` checks** → `arr[i]` or `dict[id]` assumed defined
  crashes when an enemy or slot is missing. Handle `undefined` explicitly.
- **Non-deterministic `Object.keys` / `Set` iteration or `Math.random()` in core logic** →
  breaks replays and multiplayer sync. Inject a seeded RNG and sort keys where order matters.
- **Stale Phaser listener closures on scene restart** → `this.registry.events.on(...)` or
  `window.addEventListener(...)` survives scene shutdown and points to destroyed sprites. Track
  and dispose every subscription on `SHUTDOWN`.

## Verify

1. Run `npx tsc --noEmit` (or the project's `typecheck` script); zero TypeScript errors.
2. Search pure simulation folders (`shared/`, `domain/`, `rules/`) for `phaser` or `window`
   imports; there should be none.
3. Run the unit test suite (`npm test` / `npx vitest run` / `node --test`) to confirm pure
   simulation compiles and executes without a DOM.

## Related skills

- `phaser-core`: Phaser 3/4 Scene lifecycle, loader, registry, and rendering APIs.
- `game-testing`: unit, invariant, and headless Playwright tests for TypeScript + Phaser games.
- `game-performance`: zero-allocation TypeScript patterns inside Phaser `update()` loops.
