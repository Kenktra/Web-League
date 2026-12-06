---
name: game-performance
description: >
  Performance optimization for TypeScript and Phaser web games: 60 FPS frame budgets (16.67 ms),
  WebGL texture atlases and draw-call batching, Phaser Group object pooling, zero-allocation
  update loops, texture/listener leak cleanup, and browser profiling. Use when FPS drops,
  stuttering/GC pauses occur, or memory grows across Phaser scenes. Pairs with
  `performance-optimization` (cross-engine method) and `memory-leak-debugging` (heap snapshots).
---

# Game Performance (TypeScript + Phaser)

Keep Phaser + TypeScript games smooth at 60 FPS (16.67 ms total frame budget) across desktop and
mobile browsers by measuring first, eliminating draw-call breaks, pooling short-lived objects,
and keeping `update()` allocation-free.

> Read `performance-optimization` for the universal CPU-vs-GPU triage method, and
> `memory-leak-debugging` when diagnosing growing JS heap usage with Chrome DevTools.

## When to use

- FPS drops, periodic micro-stutters (GC pauses), or slow scene transitions in Phaser.
- High draw call counts, excessive sprite/particle creation, or large unbatched textures.
- Memory growing after restarting a scene or playing multiple rounds.

**Not this skill:** cross-engine Godot/Unity/Unreal profilers (`performance-optimization`), raw
DevTools heap snapshot workflow (`memory-leak-debugging`), or physics step stability
(`physics-tuning`).

## Core workflow

1. **Measure before changing code.** Open browser DevTools Performance / Rendering or instrument
   `scene.game.loop.actualFps`, frame delta, and draw stats in a production build (`npm run build`
   + `vite preview`).
2. **Check the three Phaser hotspots first:**
   - **Draw-call breaks:** sprites using separate single-image textures, interleaved `Text` objects,
     masks, or blend modes.
   - **Per-frame allocations (GC spikes):** `new Array`, `.map`/`.filter`, object literals,
     closures, or `Phaser.Math.Vector2` allocations inside `update(time, delta)`.
   - **Leaked listeners & unremoved objects:** event listeners on `this.registry.events`,
     `this.game.events`, `window`, or `Socket` that outlive `Scene.shutdown`.
3. **Apply the highest-impact fix** (atlas + batching, object pool, cache `Text`/graphics,
   dispose listeners).
4. **Re-measure** the same worst-case scenario in a production build and report before/after FPS,
   frame time, object count, or heap size.

## Patterns

### 1. Object Pooling with `Phaser.GameObjects.Group`

```ts
// Pre-allocate projectiles/particles once in create(); never new/destroy in combat loops.
this.bullets = this.physics.add.group({
  classType: Phaser.Physics.Arcade.Image,
  maxSize: 64,
  runChildUpdate: false,
});

// Pre-warm textures/objects at scene start to avoid first-shot stutter.
for (let i = 0; i < 16; i++) {
  const b = this.bullets.get(0, 0, 'atlas', 'bullet') as Phaser.Physics.Arcade.Image | null;
  if (b) b.disableBody(true, true);
}
```

Recycle with `disableBody(true, true)` (or `setActive(false).setVisible(false)` for non-physics
objects) and reactivate with `enableBody(true, x, y, true, true)`.

### 2. Zero-allocation `update(time, delta)`

```ts
// Allocate scratch vectors once on the class/module, never inside update().
private readonly _tmpDir = new Phaser.Math.Vector2();

update(_time: number, delta: number): void {
  const dt = delta * 0.001;
  this._tmpDir.set(this.targetX - this.player.x, this.targetY - this.player.y);
  if (this._tmpDir.lengthSq() > 1) {
    this._tmpDir.normalize();
    this.player.x += this._tmpDir.x * this.speed * dt;
    this.player.y += this._tmpDir.y * this.speed * dt;
  }
}
```

### 3. Batching & Texture Atlases in WebGL

- Pack related sprites, tiles, and UI icons into **one texture atlas** (`this.load.atlas(...)`)
  so Phaser's WebGL Multi-Texture / Sprite Batch draws hundreds of sprites in minimal draw calls.
- Avoid interleaving `Phaser.GameObjects.Text` between batched sprites: each `Text` object owns
  its own canvas texture and forces a batch flush. Put HUD text in a dedicated parallel HUD scene
  or use **BitmapText** (`this.load.bitmapFont`) for dynamic in-world numbers (damage pops).
- Keep `Phaser.GameObjects.Graphics` static when possible: redrawing complex paths every frame
  is expensive; bake static vector shapes once with `graphics.generateTexture('key', w, h)` and
  draw sprites instead.

### 4. Scene Shutdown & Memory Hygiene

- Always register cleanup in `create()`:
  ```ts
  this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    this.registry.events.off('changedata-score', this.onScoreChanged, this);
    this.input.keyboard?.removeAllListeners();
  });
  ```
- Beware `scene.add.text(..., ...)` updates every frame: `setText()` re-uploads a Canvas texture
  to WebGL on every change. Only call `setText()` when the formatted string actually changed!
- On high-DPI screens (`devicePixelRatio > 2`), cap canvas resolution scaling if fill-rate drops
  mobile FPS.

## Gotchas

- **Calling `text.setText(...)` every frame** even when the score/timer didn't change → forces
  Canvas-to-WebGL texture re-upload every frame. Guard with `if (next !== this.lastLabel)`.
- **Creating `Phaser.GameObjects.Graphics` shapes inside `update()`** without `clear()` → grows
  command buffers unboundedly until the tab freezes.
- **Unthrottled `destroy()` + `add.sprite()` in bullet-hell / particle bursts** → causes visible
  GC stutter every few seconds. Pool with `Group` (`maxSize`).
- **Hundreds of individual PNG textures** instead of atlases + `BitmapText` → stalls WebGL batching.
- **Measuring in Vite dev mode with DevTools CPU throttling or React StrictMode double-mount** →
  always verify performance on `npm run build` + `vite preview`.

## Verify

1. Run `npm run build` and launch `vite preview` (or production server).
2. Measure worst-case scene FPS / frame time (p95 <= 16.67 ms for 60 FPS) and check that heap
   memory does not grow monotonically across 5+ scene restarts.
3. Verify zero console errors and stable visual output.

## Related skills

- `performance-optimization`: cross-engine CPU vs GPU triage and budgets.
- `memory-leak-debugging`: Chrome DevTools MCP heap snapshot analysis.
- `phaser-core`, `phaser-arcade-physics`: Phaser scene lifecycle and physics pooling.
- `typescript-best-practices`: clean listener disposal and typed pools.
