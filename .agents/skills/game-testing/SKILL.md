---
name: game-testing
description: >
  Testing strategy and verification checks for TypeScript and Phaser games: unit tests for pure
  simulation rules, collision/save/determinism invariants, tsc typechecking, and headless browser
  smoke/E2E verification with Playwright. Use when writing game tests, verifying a gameplay
  feature, debugging test failures, or producing a QA bug report. Not for raw Playwright CLI
  command syntax (`playwright-cli`) or component story galleries (`playwright-component-testing`).
---

# Game Testing (TypeScript + Phaser)

Prove that game mechanics, state transitions, saves, and rendering actually work by testing the
pure simulation fast in Node/Vitest and verifying the live Phaser runtime in a real browser.

## When to use

- Designing or writing tests for gameplay rules, combat math, collisions, saves, or progression.
- Running QA verification gates before declaring a feature complete.
- Structuring a reproducible bug report after a failure.

**Not this skill:** `playwright-cli` command reference (`playwright-cli`), React/Vue component
isolation galleries (`playwright-component-testing`), trace ZIP CLI (`playwright-trace`), or
Godot headless tests (`godot-gdscript-headless-testing`).

## Core workflow

1. **Discover the project's test setup first.** Inspect `package.json` scripts (`test`,
   `typecheck`, `build`), `vitest.config.*` / `playwright.config.*`, and existing test files.
2. **Test the 3 layers in order (fast to slow):**
   - **Layer 1 — Static & build gate:** `npx tsc --noEmit` and `npm run build` (must exit 0).
   - **Layer 2 — Headless simulation & invariant tests (Vitest / `node --test`):** test pure
     TypeScript rules without Phaser/browser overhead.
   - **Layer 3 — Live browser smoke & E2E verification (Playwright):** launch the built/dev app,
     assert zero `pageerror` and zero `console.error`, verify Phaser boot/active scenes, test real
     user inputs, and inspect screenshots.
3. **Never mock away what the test claims to prove.** If a test mocks physics or storage, state
   the exact scope and limits in the report.
4. **Never report a test as passing unless you ran it after the final edit** and observed every
   reported case pass without skipped/weakened assertions.

## Essential test suites to cover

| System | Invariants to test |
| :--- | :--- |
| **Gameplay / Combat** | Damage bounds, cooldown expiry, death/victory transitions, illegal action rejection |
| **Determinism / RNG** | Same seed + same input sequence = identical state snapshot/hash |
| **Collisions / Spatial** | Hitbox overlap/separation boundary cases, out-of-bounds clamping, projectile pooling |
| **Saves / Progression** | Save-then-load round-trip equality, corrupt/truncated fallback, older version migration, equip/unequip stat restoration |
| **UI / Flow** | Menu stack open/back, focus preservation, disabled buttons on illegal state, zero console errors across scene transitions |

## Patterns

### 1. Determinism & state invariant test (Vitest / Node)

```ts
import { describe, it, expect } from 'vitest';

describe('simulation determinism', () => {
  it('replays identically from the same seed and action sequence', () => {
    const actions = [
      { type: 'move', dx: 1, dy: 0 },
      { type: 'attack', targetId: 'enemy-1' },
    ] as const;

    const run = (seed: number) => {
      let state = createInitialState(seed);
      for (const action of actions) state = stepState(state, action);
      return state;
    };

    expect(run(42)).toEqual(run(42));
  });
});
```

### 2. Phaser headless browser smoke verification

When `playwright` is installed in the project (or via `playwright-cli`), verify that the real
Phaser canvas boots, scenes become active, and no runtime errors occur:

1. Start the dev/preview server and wait for its local URL.
2. Fail on any `pageerror` or `console` message of type `'error'`.
3. Assert `<canvas>` has non-zero `width` and `height` and expected scene keys are running
   (e.g. `window.game.scene.getScenes(true).map(s => s.sys.settings.key)` when exposed in dev).
4. Capture a screenshot and inspect it visually — DOM checks alone miss a black or frozen WebGL
   canvas.

### 3. Standard QA Bug Report Format

```markdown
## Bug Report: <short title>
- **Severity:** Blocker | Major | Minor
- **Area:** <scene / system / file path>
- **Command / Steps to reproduce:**
  1. ...
- **Expected:** ...
- **Observed:** ... (exact error message / assertion diff / console output)
- **Suspected root cause:** <file:line and explanation>
```

## Gotchas

- **Importing Phaser scenes in Vitest without jsdom/canvas mocks** → crashes with
  `HTMLCanvasElement` or WebGL errors. Keep simulation rules in Phaser-free TS modules for Layer 2
  and test Phaser scenes in Layer 3 (real browser).
- **Reporting "tests pass" when only a filtered subset ran** → always state the exact command run
  and whether it was full suite or filtered.
- **Silent errors inside Phaser `update()` or `preload()`** → asset 404s or shader errors show
  up in browser `console.error`, not Node exit codes. Always check browser console errors in E2E.
- **Flaky `waitForTimeout` in E2E** → wait on explicit DOM/state conditions (`expect(...).toBeVisible()`,
  `waitForFunction(...)`) instead of arbitrary sleeps.

## Verify

1. `npx tsc --noEmit` exits 0.
2. `npm test` (or `npx vitest run`) passes all suites with 0 skipped/failing tests introduced.
3. For UI/Phaser changes, run `npm run build` and smoke-test in a headless browser (`playwright-cli`
   or project Playwright suite) confirming 0 console/page errors.

## Related skills

- `typescript-best-practices`: keeping domain logic cleanly separable and testable.
- `phaser-core`: `smoke.mjs` pattern and Phaser scene lifecycle checks.
- `playwright-cli`, `playwright-component-testing`, `playwright-trace`: browser test tooling.
- `save-systems`: save round-trip and migration testing.
