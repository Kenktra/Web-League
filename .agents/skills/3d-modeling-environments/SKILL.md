---
name: 3d-modeling-environments
description: >-
  Engine-ready 3D modeling, sculpting/retopology, clean deformation topology, modular
  environment kits, scale/axis/pivot conventions, LODs, and simplified collision proxies.
  Use when designing or auditing 3D characters, props, vehicles, buildings, or environments.
---

# 3D Modeling, Topology & Modular Environments

Author clean, production-grade 3D meshes and modular environments that deform cleanly, snap accurately, and respect real-time engine budgets.

## When to use

- Modeling characters, creatures, props, weapons, buildings, or vehicles (low-poly or high-poly).
- Retopologizing sculpted or AI-generated meshes for real-time engines.
- Designing modular 3D environment kits, landscapes, architecture, and vegetation.
- Pair with `create-game-assets/references/three-d-pipeline.md` and `blender-technical-pipeline`.

## Core technical conventions (lock before modeling)

| Parameter | Standard Default | Notes |
| :--- | :--- | :--- |
| Scale | `1 unit = 1 meter` | Match gameplay controller height (e.g., humanoid ~1.75–1.80 m) |
| Export Axes | glTF / Three.js / Godot / Unity: `+Y up` | Blender / Unreal source: `+Z up` — normalize cleanly on export |
| Transforms | `Scale = (1, 1, 1)`, applied rotation | Unapplied/negative scales break normals, physics, and rigging |
| Pivot / Origin | Gameplay-meaningful | Ground center `(0,0,0)` for characters/props; exact corner/base for modular wall kits; hinge axis for doors |

## Modeling & Topology rules

1. **Blockout first:** validate silhouette, proportions against `concept-artist` turnarounds, and gameplay footprint before subdividing or sculpting fine details.
2. **Clean geometry gates:**
   - Zero accidental internal faces, loose vertices/edges, duplicate overlapping vertices, zero-area faces, or inverted normals.
   - Watertight/manifold geometry wherever rigging, shadows, or baking require it.
3. **Deformation topology (characters/creatures):**
   - Model in clean symmetric **A-pose** (preferred for shoulder deformation) or **T-pose**.
   - Place concentric quad edge loops around knees, elbows, shoulders, wrists, ankles, hips, mouth, and eyes.
   - Keep triangles out of high-deformation joints (place necessary tris in rigid/hidden regions).
4. **Freeze geometry milestone (blocking gate):** obtain `3d-director` sign-off on geometry/topology before releasing the mesh to `texture-material-artist` and `3d-rigger`. Never alter vertex count/topology after freeze without reopening the milestone.
5. **Collision proxies & LODs:**
   - Never use high-detail render meshes as default physics colliders; supply simplified convex hulls / boxes / capsules.
   - Define LOD silhouette targets (`LOD0` hero → `LOD1` ~50% → `LOD2` ~25%) preserving outer silhouette.

## Modular environment rules

- Lock a strict power-of-two/metric grid (e.g., `2 m` / `4 m` modules, standard wall height `3 m` or `4 m`, consistent wall thickness) aligned with `level-designer` player metrics.
- Place pivots on exact grid intersections so pieces snap with zero gaps and zero coplanar **Z-fighting**.
- Maximize material reuse (shared tileable PBR materials + trim sheets) and instancing for repeated props and foliage cards to keep draw calls low.

## Verify

- If `blender` CLI is installed: run a headless `bpy` geometry audit (triangle count, non-manifold edges, inverted normals, unapplied scale, bounding box).
- If delivering `.obj`/`.gltf`/`.glb` or `bpy` scripts without Blender installed: validate script syntax with `python -m py_compile` and verify mesh indices/bounds/NaNs via Python; state honestly that visual/binary Blender execution remains to be run where Blender is installed.

## Related skills

- `blender-technical-pipeline` — Blender Python (`bpy`), Geometry Nodes, and export automation.
- `3d-uv-pbr-texturing` — UVs, texel density, PBR materials, and baking.
- `3d-rigging-animation` — skeletons, skinning, and animation clips.
- `threejs-gltf-loading` / `godot-3d-essentials` — runtime loading and verification.
