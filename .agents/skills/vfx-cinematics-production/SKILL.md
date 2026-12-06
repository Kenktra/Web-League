---
name: vfx-cinematics-production
description: >-
  Real-time 2D/3D VFX production (particles, magic, impacts, environmental effects, shaders,
  overdraw/GPU budgets) and cinematic design (shot lists, camera choreography, multi-track
  synchronization timelines, gameplay handoff, and safe skip contracts). Use for VFX or
  cutscene design.
---

# Real-Time VFX & Cinematic Production

Design punchy, readable, performance-safe visual effects and tightly synchronized, soft-lock-free game cinematics.

## When to use

- Designing 2D/3D particle effects, magic/skill VFX, impacts, environmental effects, or transition shaders (`vfx-artist`).
- Planning cutscenes, shot lists, camera staging, subtitle timing, audio-visual sync, and skip handling (`cinematic-designer`).
- Pair with `pixelfx` (pixel art VFX), `shader-programming`, `game-feel`, `camera-systems`, and `audio-design`.

## VFX Production Standards (`vfx-artist`)

1. **Three-Beat Timing:** structure every gameplay VFX into:
   - **Telegraph / Anticipation** (readable silhouette/color cue matching gameplay windup),
   - **Peak / Impact** (brief high-contrast accent synchronized with hitbox + hit-stop + SFX),
   - **Dissipation / Follow-through** (fast clean decay so the screen stays clear).
2. **Visual Hierarchy & Accessibility:**
   - Never obscure character silhouettes, incoming hazards, or UI indicators (`depth`/`z-index` discipline).
   - Respect photosensitivity limits (avoid rapid full-screen flashing > 3 Hz; support `reduce-flash` / `reduce-vfx` settings).
3. **Performance & Lifecycle Budgets:**
   - Cap concurrent particles per effect and globally; pool all recurring emitters/sprites.
   - Minimize **overdraw** (avoid huge semi-transparent overlapping quads; trim transparent borders on VFX spritesheets).
   - Guarantee finite lifecycle / explicit cleanup (`destroy` / return to pool on completion and on scene shutdown).

## Cinematic Production Standards (`cinematic-designer`)

1. **Shot List & Staging:** specify shot number, start/end timestamps, framing (wide/medium/close-up), camera motion (pan/dolly/zoom/ease), spatial continuity (respect the 180° line), actors, animation clips, VFX, and audio cues.
2. **Master Synchronization Timeline:** align exact IDs for:
   - Animations (`sprite-animator` / `3d-animator`),
   - Dialogue & localization keys (`narrative-designer` — budget `~15–18 chars/sec` for readable subtitles),
   - VFX triggers (`vfx-artist`),
   - Music cues/stingers & SFX (`music-composer`, `sound-engineer`, `audio-designer`).
3. **Gameplay Handoff & Safe Skip Contract (Mandatory):**
   - Cleanly suspend player gameplay inputs and blend camera into cutscene without popping.
   - Define an explicit **`onSkip()` state-convergence contract**: skipping at any timestamp MUST move actors to their final positions, apply all narrative/quest flags, restore camera target/bounds, restore audio bus/music state, and re-enable player controls with zero soft-lock.
   - Respect safe title/subtitle areas across 16:9, ultrawide, and narrow/mobile ratios.

## Verify

- **VFX:** inspect spritesheets/previews via `read_file` + Pillow alpha/grid check; compile TS/shader code (`npx tsc --noEmit` / shader check); verify explicit emitter stop/cleanup.
- **Cinematics:** validate JSON/TS timeline schema, strictly monotonic timestamps, 100% existence (or explicit missing-dependency tracking) of referenced animation/dialogue/VFX/audio IDs, and test both full playback AND mid-scene skip state convergence.

## Related skills

- `pixelfx` — 244+ pixel-art VFX spritesheet library and refinement loop.
- `shader-programming` — cross-engine dissolve, outline, energy, water, and screen-transition shaders.
- `game-feel` — hit-stop, trauma shake, squash & stretch integration.
- `camera-systems` — smooth camera rigs, bounds, and transitions.
- `narrative-world-quests` — narrative continuity and quest triggers.
