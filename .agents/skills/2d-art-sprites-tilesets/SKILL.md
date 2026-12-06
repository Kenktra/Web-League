---
name: 2d-art-sprites-tilesets
description: >-
  Production standards for 2D art, pixel art, character concepts/turnarounds, frame-by-frame
  sprite animation, uniform spritesheets, and seamless autotiling tilesets using Aseprite MCP,
  Python/Pillow validation, and vector/raster pipelines. Use for 2D visual assets, spritesheets,
  or modular tilesets.
---

# 2D Art, Sprites, Animation & Tilesets

Produce cohesive 2D game and application art with mathematical grid accuracy, genuine alpha transparency, and engine-ready metadata.

## When to use

- Defining 2D art direction, palettes, silhouettes, and character/prop turnarounds.
- Producing 2D characters, props, icons, illustrations, UI elements, or pixel art.
- Creating animated spritesheets (idle, walk, run, attack, hit, jump, transitions).
- Designing modular tilesets, terrain transitions, and autotiling layouts (16-tile 4-bit or 47-tile blob).
- Pair with `create-game-assets` for provenance, raster QA scripts (`asset_report.py`, `build_preview_sheet.py`), and `pixelfx` for pixel VFX.

## Core workflows

### 1. Art Direction & Concept Lock
- Lock before bulk production: camera angle (top-down, 3/4, side-view, isometric), base grid/tile size (`16×16`, `32×32`, `64×64`), outline style (none, dark tinted, selective), light direction (e.g., top-left), and role-separated palettes (low-contrast terrain vs high-contrast interactive actors/hazards).
- Use hue-shifted color ramps (cooler shadows, warmer highlights) instead of flat black/white luminance shifts.

### 2. Pixel Art & Aseprite MCP Workflow
- When using MCP `aseprite-ai-artist`:
  1. Always run `preflight` first. If `ready` is `false`, stop and switch to SVG / Python Pillow / `image-generator` (via `art-director`) — never fake Aseprite calls or edit open `.aseprite` files directly on disk.
  2. Batch operations (`draw`), inspect with `look` (`preview` + `ascii`), and run `validate` before `export`.

### 3. Spritesheets & Animation Rules
- **Constant cell geometry:** lock `frameWidth × frameHeight` to fit maximum pose reach (including extended weapons) before drawing frames. `sheetWidth % frameWidth == 0` and `sheetHeight % frameHeight == 0`.
- **Fixed anchor / baseline:** keep character feet or pivot anchored at the exact same `(anchorX, anchorY)` inside every cell across all animations (`idle`, `walk`, `run`, `attack`, `hit`, `jump`).
- **Zero cell bleed:** keep at least 1 px transparent margin inside cell boundaries when possible so no limb clips or bleeds into neighbor frames.
- **Timing & readability:** design key poses (anticipation → action/impact → follow-through/recovery) with expressive frame durations rather than mechanical flat cadence; record exact `eventFrames` (hit impact, footsteps).
- **Pixel-art scaling:** always use integer scaling + `NEAREST` resampling; never apply bilinear/LANCZOS blur to pixel art.

### 4. Tilesets & Autotiling Rules
- Design repeatable fill tiles first and test in a **3×3 mosaic** to eliminate visible seams or distracting repeating patterns.
- Choose the target autotiling layout up front: 4-bit bitmask (16 tiles: N/E/S/W) or 8-bit blob (47 tiles including inner/outer corners), matching Tiled `.tsx`, Phaser Tilemap, Godot `TileMapLayer`, or Unity `RuleTile`.
- Add 1–2 px edge extrusion (padding repeated from edge pixels) whenever the target renderer uses WebGL/linear filtering to prevent sub-pixel texture bleeding seams.
- Never reorder tile IDs in an existing tileset used by live maps without explicit approval.

## Verify (Python 3.12 + Pillow — verified installed)

Run a real Pillow inspection script on every delivered raster asset:
1. Check `mode == "RGBA"`, exact `(width, height)`, divisibility by `(frameWidth, frameHeight)` or `(tileWidth, tileHeight)`.
2. Verify real transparent pixels exist (`alpha == 0`) — reject fake painted checkerboards or opaque background boxes.
3. For spritesheets: verify bounding box per cell (no unintended empty frames, consistent baseline Y, zero edge clipping).
4. For tilesets: assemble a test mosaic PNG (corners + edges + fills + transitions) and inspect visually with `read_file`.
5. Run `~/.gemini/config/skills/create-game-assets/scripts/asset_report.py` when applicable.

## Related skills

- `create-game-assets` — art direction briefs, raster pipeline, provenance, Pillow QA scripts.
- `pixelfx` — procedural pixel-art VFX spritesheets.
- `asset-management` — inventory, naming, duplicates, and reference auditing.
- `godot-tilemap` / `unity-tilemap-2d` / `phaser-core` — engine-specific import rules.
