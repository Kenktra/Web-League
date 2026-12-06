---
name: 3d-uv-pbr-texturing
description: >-
  3D UV unwrapping, texel density, PBR metallic-roughness materials, high-to-low texture
  baking, channel packing (ORM), normal-map orientation (OpenGL +Y vs DirectX -Y), and
  engine color-space validation. Use for 3D UVs, textures, baking, and PBR materials.
---

# 3D UV Mapping, Texture Baking & PBR Materials

Deliver consistent, engine-compatible UV layouts and PBR material sets within strict VRAM budgets.

## When to use

- Unwrapping UVs, packing UV islands, setting texel density, or building trim sheets.
- Baking Normal, Ambient Occlusion (AO), Curvature, or ID maps from high-poly to low-poly.
- Authoring, packing, or validating PBR Metallic-Roughness texture sets for glTF, Three.js, Godot, Unity, Unreal, or Roblox.

## Non-negotiable technical conventions

### 1. Color Spaces
- **`sRGB`:** BaseColor / Albedo, Emissive.
- **`Linear / Non-Color`:** Normal, Roughness, Metallic, Ambient Occlusion, Height/Displacement, Packed ORM.
- Wrong color space on Roughness or Normal maps causes washed-out speculars and broken shading.

### 2. Normal Map Handedness (`+Y` vs `-Y`)
- **OpenGL (`+Y` / Green up):** glTF 2.0, Three.js, Godot, Unity, Blender.
- **DirectX (`-Y` / Green down):** Unreal Engine (unless flipped on import).
- Always confirm target engine before baking or exporting; invert only the green channel (`255 - G`) when converting between conventions.

### 3. PBR Value Ranges (Metallic-Roughness)
- **Albedo / BaseColor:** remove baked directional lighting/shadows (unless stylized hand-painted unlit direction explicitly requests it). Keep dielectric albedo roughly within sRGB `40–240` (avoid crushed `#000000` or clipped `#FFFFFF`).
- **Metallic:** mostly binary (`0.0` dielectric or `1.0` raw metal; intermediate values only at painted/rusted transitions).
- **Roughness:** avoid pure `0.0` mirrors unless glass/chrome; use subtle micro-variation for believable surfaces.

### 4. Channel Packing (glTF 2.0 Standard)
- Pack grayscale maps into a single `ORM` texture to save samplers and VRAM:
  - `R` = Ambient Occlusion (`occlusionTexture`)
  - `G` = Roughness (`metallicRoughnessTexture`)
  - `B` = Metallic (`metallicRoughnessTexture`)
- Python 3.12 + Pillow (verified installed locally) can reliably pack/unpack ORM channels deterministically!

## UV & Baking Rules

1. Place UV seams along hard edges, natural material boundaries, or low-visibility creases.
2. Maintain uniform **texel density** across connected pieces (give hero focal areas like faces slightly higher density only when justified).
3. Reserve **UV padding** proportional to target texture size (`>= 4 px` at 512, `>= 8 px` at 1024, `>= 16 px` at 2048) to prevent mipmap color bleeding.
4. Keep UV islands inside `[0, 1]` without unintended overlap (offset mirrored/stacked shells by `+1.0` in U during baking so rays do not collide).
5. Use power-of-two texture dimensions (`256`, `512`, `1024`, `2048`) sized to real on-screen coverage — never ship 4K maps on small background props.
6. Use clear, uniform naming: `<asset>_albedo.png`, `<asset>_normal.png`, `<asset>_orm.png`, `<asset>_emissive.png`.

## Verify

- Run a Python/Pillow check on every texture map:
  - Verify exact power-of-two resolution, file size, RGB/RGBA mode, and absence of unintended alpha on opaque maps.
  - Verify Normal maps are tangent-space blue-dominant (`mean B > 180`), and ORM channel ranges make sense.
- Inspect every map visually with `read_file`.
- If `bpy` baking scripts are produced without local Blender installed, run `python -m py_compile` and clearly mark baking execution as pending Blender availability.

## Related skills

- `3d-modeling-environments` — geometry freeze prerequisites.
- `blender-technical-pipeline` — automated baking and export scripting.
- `threejs-materials-lighting` / `shader-programming` — runtime lighting and shaders.
