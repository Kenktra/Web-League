---
name: asset-management
description: >-
  Cross-domain asset governance (2D, 3D, audio, VFX, fonts): centralized inventory, folder
  taxonomy (assets_src vs assets), naming conventions, versioning, SHA256 duplicate detection,
  codebase reference auditing before deletion/renaming, and provenance/license tracking. Use
  when organizing, auditing, versioning, or cataloging project assets.
---

# Cross-Domain Asset Management

Keep every 2D, 3D, audio, VFX, and UI asset inventoried, cleanly organized, properly licensed, and protected from accidental deletion or broken references.

## When to use

- Initializing or updating `.agents/coordination/asset-inventory.md` or `asset-manifest.json`.
- Auditing naming conventions, folder organization, file sizes/formats, duplicates, or provenance/licenses.
- Checking references across the entire codebase before moving, renaming, replacing, or deleting any asset.

## Standard Directory Taxonomy

Separate editable source files from runtime deliverables (adapt to existing project conventions — never reorganize an established layout without authorization):

```text
assets_src/                   # Editable DCC sources (.aseprite, .blend, .psd, .wav masters, .mid)
  2d/ | 3d/ | audio/ | vfx/
assets/                       # Runtime deliverables loaded by the engine or app
  sprites/ | tiles/ | ui/ | illustrations/ | backgrounds/
  models/ | textures/
  vfx/
  audio/sfx/ | audio/music/ | audio/ui/ | audio/ambience/
  fonts/
```

## Naming & Versioning Rules

- Lowercase `kebab-case` (or existing repository convention), ASCII only, zero spaces, zero accents.
- Semantic pattern: `<category>_<subject>_<variant-or-map>.<ext>` (e.g., `hero-knight_walk-sheet.png`, `stone-wall_albedo.png`, `stone-wall_orm.png`, `sfx_sword-hit-01.wav`).
- Track versions cleanly via Git history and the `Version` column in `asset-inventory.md` — never accumulate `final_v2_ok_NEW.png`.

## Mandatory Audit & Safety Workflow

1. **Disk Inventory Scan (Python 3.12 stdlib + Pillow):** walk asset directories collecting path, category, extension, size in bytes, SHA256 hash, image `(width, height, mode)` for rasters, and WAV properties for audio.
2. **Duplicate Detection:**
   - Exact binary duplicates: identical SHA256 hashes across different paths.
   - Semantic duplicates: multiple conflicting variants of the same subject/role.
3. **Reference Audit (Before ANY Move/Rename/Delete):**
   - Search the entire repository (source code, JSON/YAML/TOML, HTML/CSS, scene files `.tscn`/`.unity`/`.rbxl`, shaders, tests, manifests, docs) for both the full relative path AND the asset basename/key.
   - Flag **broken references** (referenced in code, missing on disk) immediately to `integration-specialist` and the coordinator.
   - Flag **potentially unused / orphan assets** (on disk, zero static references) in a dedicated review table — watch out for dynamically constructed paths (`f"sprite_{id}.png"`).
4. **NEVER Delete or Overwrite Without Authorization:**
   - **Absolute rule:** never delete an asset simply because static grep found zero matches; verify dynamic loading patterns AND obtain explicit user/coordinator approval first.
   - **Never overwrite** an existing referenced asset without verifying consumers and obtaining coordinator/user approval.
5. **Provenance & License Tracking:** every asset entry records Source/Creator (`authored`, `aseprite`, `blender`, `procedural`, `ai-generated`, `third-party`), License (`Original`, `CC0`, `CC-BY-4.0`, etc.), and Attribution/Disclosure notes when required (e.g., Steam AI disclosure rules in `create-game-assets/references/provenance.md`).

## Verify

- Confirm 1-to-1 match between files on disk and `.agents/coordination/asset-inventory.md`.
- Validate any edited JSON manifest (`python -m json.tool <manifest.json>`).
- Report exact scan counts: total assets, total size, duplicates found, broken references, missing licenses, and candidates awaiting user decision.

## Related skills

- `create-game-assets` (`references/provenance.md`, `scripts/asset_report.py`) — raster QA & license records.
- `multi-agent-coordination` (`templates/coordination/asset-inventory.md`) — canonical inventory template.
