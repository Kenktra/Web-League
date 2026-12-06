# Production Pipelines (Actifs pour ce projet)

> Sélectionner uniquement les pipelines et étapes pertinents pour ce projet (référence complète : `~/.gemini/config/skills/multi-agent-coordination/references/production-pipelines.md`).

## Pipelines activés
- [ ] **Pipeline Logiciel / Web / Desktop** (`software-director`)
- [ ] **Pipeline Jeu Vidéo** (`game-director`)
- [ ] **Pipeline Assets 2D** (`art-director`)
- [ ] **Pipeline Assets 3D** (`3d-director`)
- [ ] **Pipeline Audio / VFX / Cinématiques**

## Étapes actives et étapes volontairement ignorées
| Pipeline | Étapes activées | Étapes sautées (avec justification) | Jalons bloquants |
| :--- | :--- | :--- | :--- |
| `<ex. 3D>` | `3d-modeler -> texture-material-artist -> technical-artist -> asset-manager -> qa-tester` | `3d-rigger`, `3d-animator` (prop statique non animé) | `Gel Géométrique` |

## Politique de parallélisme et branches
- **Mode d'exécution :** `invoke_subagent` (fichiers disjoints) | `run_workflow` (`parallel` / `pipeline`) | `swarm` (`workspace: "share"` / `"branch"`)
- **Règle d'intégration :** toute livraison multi-agents passe par `integration-specialist` puis `qa-tester` avant validation par `prompt-engineer`.
