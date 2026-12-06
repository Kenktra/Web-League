---
name: blender-technical-pipeline
description: >-
  Blender Python (bpy/bmesh) headless automation, Geometry Nodes workflows, batch
  glTF 2.0 / FBX export, LOD generation, mesh/rig technical audits, and 3D game asset
  optimization. Use when automating Blender pipelines, inspecting GLB/glTF exports, or
  optimizing 3D assets for game engines.
---

# Blender Technical Pipeline & 3D Asset Optimization

Automate repeatable 3D asset cleanup, validation, LOD generation, and engine-ready glTF/FBX export via Blender Python (`bpy`) and standalone glTF inspection.

## When to use

- Writing Blender Python (`bpy` / `bmesh`) scripts for batch cleanup, Geometry Nodes, baking, LOD generation, or deterministic export.
- Running technical QA on 3D meshes, rigs, materials, and `.glb`/`.gltf` deliverables before engine import.
- Optimizing draw calls, triangle counts, bone counts, and texture memory for Three.js, Godot, Unity, Unreal, or Roblox.

## Environment Check First (Mandatory)

Before attempting to run Blender headless:
1. Check if `blender` is actually installed (`Get-Command blender` or check standard install paths).
2. **Never fabricate a Blender execution or export.** If `blender` is absent locally:
   - Write clean, parameterized, self-contained `bpy` scripts with exact CLI invocation instructions (`blender -b input.blend --python tools/export_glb.py -- --out assets/models/hero.glb`).
   - Validate Python syntax with `python -m py_compile`.
   - For `.gltf`/`.glb` files already on disk, run real standalone Python inspection (GLB header + JSON chunk audit).
   - Explicitly flag Blender execution as a manual step / prerequisite in the final report.

## Headless Blender (`bpy`) Script Patterns

1. **Deterministic CLI arguments:** parse args after `--` with `argparse` (`argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []`).
2. **Non-destructive cleanup before export:**
   - Never overwrite source `.blend` files unless explicitly requested; operate in memory and export to target path.
   - Apply transforms (`bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)`), recalculate outward normals if requested, validate zero non-manifold edges via `bmesh`.
   - Keep `export_def_bones=True` when exporting armatures so `CTRL-*` / `MCH-*` rig helpers are omitted from runtime meshes.
3. **Standard glTF 2.0 Export Settings (`bpy.ops.export_scene.gltf`):**
   - `export_format='GLB'` (or `'GLTF_SEPARATE'` when sharing textures across assets).
   - `export_yup=True` (for glTF / Three.js / Godot / Unity).
   - `export_apply=True` (apply modifiers cleanly for static meshes; do not collapse Armature modifier on skinned characters!).
   - `export_animations=True`, `export_nla_strips=True`, `export_def_bones=True`.
   - `export_tangents=True` only when normal maps require explicit tangent basis.
4. **Geometry Nodes Best Practices:**
   - Expose clean group inputs (seed, density, scale range, margin) with explicit units and deterministic random seeds.
   - Realize instances only when required by the export format; prefer native engine instancing for foliage/scatter in large environments.

## Technical Audit Gates (PASS / FAIL Table)

- [ ] Triangle count within `LOD0` / `LOD1` / `LOD2` budget.
- [ ] Scale normalized `(1, 1, 1)` and axes match target engine.
- [ ] Material slot count minimized (target 1–3 materials per prop/character).
- [ ] Textures power-of-two, proper color space (`sRGB` vs `Linear`), within VRAM budget.
- [ ] Skinned meshes: zero unweighted verts, `<= 4` influences/vert, only deform bones exported.
- [ ] Animation clips match exact naming contract and loop boundaries.
- [ ] Simplified collision proxy present (never raw render mesh as default collider).

## Verify

- Syntax check every `bpy` script: `python -m py_compile <script.py>`.
- If `blender` is present: execute `blender -b <file.blend> --python <audit_or_export.py>` and capture full stdout/stderr and exit code.
- For any `.glb` file: inspect binary magic (`glTF` / version 2) and JSON chunk (`nodes`, `meshes`, `materials`, `skins`, `animations`, `images`) via Python stdlib `struct` + `json`.

## Related skills

- `3d-modeling-environments` / `3d-uv-pbr-texturing` / `3d-rigging-animation` — upstream 3D craft rules.
- `threejs-gltf-loading` / `godot-3d-essentials` / `performance-optimization` — runtime loading and budgets.
- `shader-programming` — cross-engine shaders.
