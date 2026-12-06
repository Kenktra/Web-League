---
name: narrative-world-quests
description: >-
  Cohesive world-building (geography, factions, history, cultures, glossary), interactive
  narrative design (character arcs, branching dialogues, flags/consequences), and system-verified
  quest design (objectives, conditions, rewards, anti-softlock). Use for lore, story, dialogues,
  or quests.
---

# Narrative Design, World-Building & System-Verified Quests

Build internally consistent worlds, emotionally resonant branching narratives, and quests proven feasible in the game's actual codebase.

## When to use

- Creating or auditing a World Bible (regions, biomes, factions, history, cultures, glossary) (`world-builder`).
- Designing story arcs, characters, branching dialogues, narrative flags, and choice consequences (`narrative-designer`).
- Designing main quests, side quests, events, objectives, and rewards (`quest-designer`).
- Pair with `dialogue-systems` (Ink/Yarn/JSON runner), `visual-novel`, `rpg`, `level-design`, and `save-systems`.

## 1. World-Building Standards (`world-builder`)

- **Gameplay-First Depth:** establish regions, factions, and history that visibly shape levels, art, quests, and conflict before writing distant encyclopedic lore.
- **Causal Coherence:** connect `Geography & Resources → Culture & Architecture → Economy & Factions → Present Conflicts`.
- **Single Canonical Glossary:** lock exact spelling of every place, faction, person, deity, currency, and era so `narrative-designer`, `quest-designer`, `concept-artist`, and `environment-artist` never diverge.
- **Faction Matrix:** explicitly map every faction pair (`Allied`, `Trade`, `Tense`, `Hostile`, `Secretly Linked`) and give `quest-designer` actionable hooks.

## 2. Narrative & Dialogue Standards (`narrative-designer`)

- **Character Voice Sheets:** define each key character's motivation, blind spot, speech register, knowledge state per act, and relationship graph.
- **Structured Branching:** use manageable topology (`branch-and-bottleneck`, state-driven hubs, delayed callbacks) rather than unmaintainable exponential trees.
- **Flag Registry:** maintain a central table of every narrative variable (`flag_id`, `type`, `writer_scene`, `reader_scenes`, `default`). Flag any variable written-but-never-read or read-but-never-written.
- **UI & Localization Ready:** assign stable localization keys (`dlg.<scene>.<line_id>`), respect UI line-length budgets (`game-ui-ux`), and verify zero unintentional dead-ends.

## 3. System-Verified Quest Design (`quest-designer`)

1. **Audit Real Code First (Mandatory):** inspect the project's actual quest engine, inventory, dialogue system, enemy/NPC tables, map zones, and save schema BEFORE writing objectives.
2. **Feasibility Matrix:** classify every quest requirement (`objectiveType`, `npcId`, `itemId`, `enemyId`, `zoneId`, `flagId`, `rewardId`) as either `EXISTS (<file>)` or `MISSING (requires <agent>)`. Never silently assume an unimplemented mechanic exists.
3. **Anti-Softlock Checklist:**
   - What if the player collects the item or kills the boss *before* accepting the quest? (Support retroactive completion or safe respawn.)
   - Can a quest item be sold, dropped, or consumed by mistake? (Mark non-sellable/protected.)
   - Can a key NPC die or become unreachable? (Define fallback resolution or protected status.)
   - What happens on save/load mid-objective? (Ensure every step state serializes cleanly with `save-systems`.)
   - Check prerequisite DAG for cycles (`Q1 -> Q2 -> Q1` forbidden).
4. **Reward Alignment:** verify XP, currency, and item rewards with `game-balancer` so quests never break progression curves.

## Verify

- Cross-check 100% of proper nouns against the World Bible glossary.
- Trace all dialogue branches from entry to exit confirming zero dead-ends and zero undeclared flags.
- Validate quest JSON/data schemas and cross-check every referenced ID against actual project data files; verify prerequisite graph is acyclic.

## Related skills

- `dialogue-systems` — Ink, Yarn Spinner, and JSON graph runners.
- `rpg` — stats, loot, progression, and quest mechanics.
- `level-design` — spatial reachability and soft-lock graphs.
- `save-systems` — versioned persistence of quest/narrative flags.
- `game-docs` — keeping design docs synced with real code.
