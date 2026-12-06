---
name: phaser-4-api
description: >-
  Official Phaser 4.2.1 module reference router (progressive disclosure) covering Phaser 4 APIs
  beyond core scene lifecycle and Arcade Physics: v4 new features (RenderNodes, SpriteGPULayer,
  TilemapGPULayer, Lighting, TintModes), v3-to-v4 migration, Filters & Post-FX, Tilemaps,
  Matter.js physics, Animations, Tweens, Particles, Cameras, Input/Gamepad, Audio/SoundManager,
  Loader/Assets, ScaleManager, RenderTexture/DynamicTexture, Sprites/Images, Text/BitmapText,
  Graphics/Shapes, Groups/Containers/Layers, GameObject components, Events, DataManager, Timers,
  Curves/Paths, Geometry/Math, and Actions. Use ONLY on Phaser 4 projects when working on these
  subsystems. Not for core setup/scenes (`phaser-core`), Arcade Physics (`phaser-arcade-physics`),
  or PixiJS (`pixijs-rendering`).
license: MIT
---

# Phaser 4.2.1 Official API Reference (Progressive Disclosure)

Modular router packaging the **25 non-redundant official Phaser 4.2.1 skills** from Phaser Studio
Inc. (`phaser` v4.2.1 "Giedi", MIT license). Read **only** the 1–3 reference files matching your
current Phaser 4 subtask — never bulk-load this directory.

## Scope & Anti-Duplication Rules

- **Use ONLY for Phaser 4 projects** (`package.json` depends on `phaser` 4.x or Phaser 3→4 migration).
- **Never load for PixiJS** (`pixijs-rendering`) or non-Phaser engines.
- **Core scenes & game config** stay owned by `phaser-core` (`scenes` and `game-setup-and-config`
  were intentionally omitted to prevent duplication).
- **Arcade Physics** stays owned by `phaser-arcade-physics` (`physics-arcade` was intentionally
  omitted to prevent duplication).
- **Cross-engine concepts** pair cleanly with `typescript-best-practices`, `game-performance`,
  `game-testing`, `game-ui-ux`, `audio-design`, `shader-programming`, and `game-feel`.

## Workflow

1. Check the project's pinned `phaser` version in `package.json` (this reference targets **4.2.1**).
2. Identify the exact subsystem(s) needed in the router table below.
3. Open **only** the matching `references/<topic>.md` file(s) with `read_file` before writing API code.
4. Open the companion `*-reference.md` file only when you need exhaustive property/method tables.
5. Verify with `npx tsc --noEmit` and `npm run build` (plus Playwright smoke check from `phaser-core`).

## Reference Router

### Phaser 4 Architecture, Migration & Visual Effects

| Topic | Read when working on... | Reference |
| :--- | :--- | :--- |
| **v4 New Features** | `RenderNode` (replacing Pipelines), `SpriteGPULayer`, `TilemapGPULayer`, `Lighting` component, `CaptureFrame`, `Gradient`, `Noise`, `RenderSteps`, new `TintModes` | [v4-new-features](references/v4-new-features.md) · [deep ref](references/v4-new-features-reference.md) |
| **v3 → v4 Migration** | Porting Phaser 3 code, breaking changes, removed APIs (`preFX`/`postFX`, `BitmapMask`, `Pipeline`, `Geom.Point`), checklist | [v3-to-v4-migration](references/v3-to-v4-migration.md) |
| **Filters & Post-FX** | `enableFilters()`, `filters.internal` / `.external`, bloom, blur, glow, color matrix, displacement, masks, custom shaders | [filters-and-postfx](references/filters-and-postfx.md) |
| **Particles** | `ParticleEmitter`, emission/death zones, gravity wells, burst vs flow, emitter ops, following game objects | [particles](references/particles.md) · [deep ref](references/particles-reference.md) |
| **Render & Dynamic Textures** | `RenderTexture`, `DynamicTexture`, `Stamp`, off-screen rendering, snapshots, procedural textures, minimaps | [render-textures](references/render-textures.md) |

### World, Physics, Cameras & Display

| Topic | Read when working on... | Reference |
| :--- | :--- | :--- |
| **Tilemaps** | Tiled JSON/CSV maps, `TilemapLayer`, `TilemapGPULayer`, tile collisions, dynamic tiles, properties, culling | [tilemaps](references/tilemaps.md) |
| **Matter.js Physics** | Rigid bodies, compound shapes, constraints/joints, sensors, collision filtering, pointer spring, Matter tilemaps | [physics-matter](references/physics-matter.md) |
| **Cameras** | `CameraManager`, follow/lerp/bounds, shake/fade/flash/pan/zoomTo/rotateTo, viewports, multi-camera, minimaps | [cameras](references/cameras.md) · [deep ref](references/cameras-reference.md) |
| **Sprites & Images** | Factory methods, texture/frame selection, transform, tint, flip, origin, depth | [sprites-and-images](references/sprites-and-images.md) · [deep ref](references/sprites-and-images-reference.md) |
| **Animations** | `AnimationManager`, `AnimationState`, spritesheets/atlases, `play`/`chain`, frame callbacks, animation events | [animations](references/animations.md) |
| **Tweens** | `TweenManager`, `TweenChain`, easing, stagger, yoyo, repeat, number tweens, callbacks | [tweens](references/tweens.md) |
| **Text & BitmapText** | Canvas `Text`, `TextStyle`, word wrap, static/dynamic `BitmapText`, retro fonts, padding | [text-and-bitmaptext](references/text-and-bitmaptext.md) |
| **Graphics & Shapes** | `Graphics` primitives, strokes/fills/gradients, `generateTexture`, Shape objects (Arc, Polygon, Star, Grid, IsoBox) | [graphics-and-shapes](references/graphics-and-shapes.md) |
| **Groups, Containers & Layers** | `Group` pooling (`getFirstDead`), `Container` nested transforms, `Layer` render grouping | [groups-and-containers](references/groups-and-containers.md) |
| **GameObject Components** | Shared mixins: `Alpha`, `BlendMode`, `Depth`, `Flip`, `GetBounds`, `Lighting`, `Mask`, `Origin`, `ScrollFactor`, `Tint`, `RenderNodes`, `Filters` | [game-object-components](references/game-object-components.md) · [deep ref](references/game-object-components-reference.md) |

### Input, Audio, Assets, Scale & Core Systems

| Topic | Read when working on... | Reference |
| :--- | :--- | :--- |
| **Input (Keyboard/Pointer/Gamepad)** | `this.input`, cursor keys, `KeyCombo`, pointers, multi-touch, drag & drop, hit areas, gamepad | [input-keyboard-mouse-touch](references/input-keyboard-mouse-touch.md) · [deep ref](references/input-keyboard-mouse-touch-reference.md) |
| **Audio & Sound** | `this.sound` (`SoundManager`), Web Audio / HTML5 Audio, audio sprites, markers, spatial audio, browser unlock | [audio-and-sound](references/audio-and-sound.md) |
| **Loading Assets** | `this.load` (`LoaderPlugin`), images, atlases, multi-atlas, audio, JSON, tilemaps, bitmap fonts, progress bars, pack files | [loading-assets](references/loading-assets.md) · [deep ref](references/loading-assets-reference.md) |
| **Scale & Responsive** | `ScaleManager`, scale modes (`FIT`, `RESIZE`, `EXPAND`, `ENVELOP`), auto-center, fullscreen, resize events | [scale-and-responsive](references/scale-and-responsive.md) |
| **Events System** | `EventEmitter`, built-in Scene/Game/Input/Loader/Physics/Tween event constants, listener lifecycle | [events-system](references/events-system.md) |
| **DataManager** | Reactive key-value storage per GameObject (`setData`), per Scene (`this.data`), and global (`this.registry`) | [data-manager](references/data-manager.md) |
| **Time & Timers** | `Clock`, `TimerEvent`, `delayedCall`, looping timers, `Timeline` event sequencing, `timeScale` | [time-and-timers](references/time-and-timers.md) |
| **Curves & Paths** | Splines, Cubic/Quadratic Bezier, Ellipses, `Path`, `PathFollower` | [curves-and-paths](references/curves-and-paths.md) |
| **Geometry & Math** | `Geom` shapes & intersections, `Vector2`/`Vector3`/`Matrix4`, angles, interpolation, RNG, snapping | [geometry-and-math](references/geometry-and-math.md) |
| **Actions & Utilities** | `Phaser.Actions` batch placement/alignment/grid layouts, `Phaser.Utils` Array/Objects/String helpers | [actions-and-utilities](references/actions-and-utilities.md) |

## Source & Version Notes

- Source: Official Phaser v4.2.1 ("Giedi") bundled skills (`phaserjs/phaser` v4.2.1, MIT License).
- 3 modules already owned by existing installed skills were excluded (`scenes`, `game-setup-and-config` → `phaser-core`; `physics-arcade` → `phaser-arcade-physics`).
