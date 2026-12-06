---
name: 3d-rigging-animation
description: >-
  3D rigging and character/object animation pipeline: clean bone hierarchies, naming symmetry,
  IK/FK controllers, normalized skinning (<=4 influences/vertex), deformation range-of-motion
  tests, animation clips, loop integrity, root motion vs in-place, and NLA/glTF export. Use
  when rigging or animating 3D characters, creatures, or mechanical assets.
---

# 3D Rigging, Skinning & Animation Pipeline

Build predictable, engine-compatible skeletons and responsive 3D animation clips without breaking deformations or animation blending.

## When to use

- Designing armatures, bone hierarchies, sockets, IK/FK controllers, and weight painting (`3d-rigger`).
- Authoring locomotion, combat, reaction, object, or cinematic 3D animation clips (`3d-animator`).
- Validating rig/animation compatibility for glTF 2.0, Three.js, Unity, Godot, Unreal, or Roblox.

## Mandatory Production Gate (Non-Negotiable)

1. **Geometry Freeze BEFORE Rigging:** `3d-rigger` starts only after `3d-modeler` + `3d-director` freeze the neutral-pose mesh (A-pose/T-pose, applied scale `1,1,1`, clean joint edge loops).
2. **Rig Freeze BEFORE Animation:** `3d-animator` starts production clips **only after** `3d-rigger` + `3d-director` validate the bone hierarchy, controller ergonomics, and deformation range-of-motion test. Never animate on an unstable rig!

## Rigging Standards (`3d-rigger`)

- **Hierarchy & Naming:**
  - Single root bone (`root` at `(0,0,0)` on the floor for root-motion / grounding) → `pelvis`/`hips` → `spine_*` → `neck` → `head`; symmetric limbs with strict suffixes (`.L`/`.R` in Blender, or target engine convention).
  - Separate **deform bones** (`DEF-*`, `use_deform = True`, exported to engine) from **control/mechanism bones** (`CTRL-*`, `MCH-*`, `IK-*`, non-deform, stripped at export).
  - Add explicit **attachment sockets** (`socket_hand_R`, `socket_back`, `socket_head`) for weapons, equipment, and VFX.
- **Bone Roll & Orientation:** keep consistent local axes across chains (e.g., primary bend around local `+X`) to avoid gimbal flips and broken mirroring.
- **Skinning / Weights:**
  - Every vertex must have total weight normalized to `1.0` (zero unweighted vertices).
  - Enforce **maximum 4 bone influences per vertex** for real-time glTF/WebGL/Unity/Godot/mobile skinning.
- **Deformation Check (Calisthenics / ROM test):** verify extreme elbow, knee, shoulder overhead raise, squat, torso twist, and jaw/head turns before freezing the rig.

## Animation Standards (`3d-animator`)

- **Clip Naming:** `<entity>_<action>` (e.g., `knight_idle`, `knight_walk`, `knight_run`, `knight_attack_01`, `knight_hit`, `knight_death`).
- **Framerate & Timing:** lock consistent FPS (`30` or `60` FPS); align attack windup / active / recovery frames with gameplay windows (`gameplay-developer` / `game-feel-specialist`).
- **Looping:** first and last keyframe poses must match identically for looping cycles, exported without duplicating the final overlapping frame (prevents micro-stutter on loop wrap).
- **Locomotion Mode:** strictly enforce either **in-place** (engine drives translation) or **root motion** (root bone carries horizontal travel) as specified by `game-director` — never mix implicitly.
- **Event Markers:** deliver a table of exact event frames (`footstep_L`, `footstep_R`, `hitbox_on`, `hitbox_off`, `vfx_spawn`, `sfx_swing`) alongside clips.
- **NLA / Multi-Clip Export:** bake constraints/IK cleanly onto `DEF-*` bones during export (via `technical-artist`) and push each clip to a named NLA track for glTF 2.0 multi-clip export.

## Verify

- With Blender available: run a `bpy` validation script checking zero unweighted vertices, max <= 4 influences, normalized weights, `Scale=(1,1,1)` on mesh & armature, clean NLA clip names, and matching start/end poses on loops.
- For exported `.gltf`/`.glb`: verify `skins`, `JOINTS_0`/`WEIGHTS_0`, and `animations` arrays via Python inspection.
- Without local Blender installed: run `python -m py_compile` on `bpy` scripts, validate timing/event JSON tables, and report interactive deformation/playback checks as pending Blender execution.

## Related skills

- `3d-modeling-environments` — joint topology and neutral pose rules.
- `blender-technical-pipeline` — `bpy` baking and glTF/FBX export automation.
- `threejs-gltf-loading` / `unity-animation` / `godot-animation` — engine playback and cross-fades.
