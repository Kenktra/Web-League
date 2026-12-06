# Workflow 0 — Gestion intelligente et optimisation des ressources

Ce guide complète `prompt-engineer` en **chargement progressif** (ne le lis que lorsque la tâche implique plusieurs domaines, plusieurs Skills, des MCP ou un arbitrage de délégation ; pour une question triviale, applique directement les 5 étapes de `prompt-engineer.md`).

---

## 1. Hiérarchie des priorités (non négociable)

1. **Qualité et exactitude du résultat** *(ne jamais sacrifier la justesse pour économiser quelques tokens).*
2. **Respect des instructions du projet** *(Bloc A intact + `.agents/project-context/decisions-and-rules.md`).*
3. **Sécurité et intégrité des fichiers** *(zéro suppression, zéro régression, zéro contournement).*
4. **Optimisation de la consommation de tokens** *(chargement sélectif, lecture ciblée, réutilisation du contexte).*
5. **Optimisation du temps d'exécution** *(éviter les délégations inutiles et les parallélismes superflus).*

---

## 2. Capacités et limites réelles d'Antigravity (honnêteté obligatoire)

- **Chargement sélectif réel (coût 0 token si non consulté) :**
  - Les **Skills** utilisent le *progressive disclosure* : le corps d'un `SKILL.md` n'entre dans le contexte qu'au moment où tu appelles `read_file` dessus.
  - Les **MCP** configurés dans `mcp_config.json` sont en mode **lazy** : les schémas JSON d'outils (`~/.gemini/antigravity/mcp/<serveur>/<outil>.json`) n'entrent dans le contexte que lorsque tu les lis explicitement.
  - Les **sous-agents** ne consomment aucun token ni temps tant que `invoke_subagent` ou `run_workflow` n'est pas appelé.
- **Limites réelles d'Antigravity :**
  - Antigravity **ne permet pas** de désactiver ou décharger dynamiquement à chaud un serveur MCP, un plugin ou un agent en plein milieu d'une conversation (ces listes sont montées au démarrage de session).
  - Un fichier déjà lu via `read_file` reste dans l'historique jusqu'à compaction (`/compact`). Lire uniquement les plages utiles (`StartLine`/`EndLine`) évite la surcharge du contexte.
  - **Règle d'honnêteté :** ne jamais prétendre qu'un agent, un Skill ou un MCP a été « désactivé » lorsqu'il est simplement **non sollicité / ignoré pour cette tâche**. Ne jamais supprimer ni désactiver définitivement une ressource dans `config.json` ou `mcp_config.json` sans autorisation explicite de l'utilisateur.

---

## 3. Matrice de sélection intelligente des Agents (51 personnalisés + 4 natifs)

### Échelle de mobilisation proportionnée

| Niveau de complexité | Exemples | Stratégie optimale (coût minimal, qualité maximale) |
| :--- | :--- | :--- |
| **Niveau 0 — Simple / Ciblé** | Question directe, lecture/explication d'un fichier, petit fix 1 fichier, mini script isolé, ajustement doc | **Exécution directe par l'Agent principal** (0 sous-agent lancé ; évite le surcoût de démarrage et de sérialisation d'un sous-agent). |
| **Niveau 1 — Spécialisé ciblé** | Audit sécurité lecture seule, revue de code ciblée, debug complexe isolé, campagne QA, commande Tauri isolée, endpoint .NET isolé, diagnostic Docker | **1 seul spécialiste pertinent** (`security-auditor`, `code-reviewer`, `debugging-specialist`, `qa-tester`, `dotnet-backend-specialist`, `tauri-desktop-engineer`, `infrastructure-engineer`, `image-generator`, `research`, `browser`). |
| **Niveau 2 — Projet mono-domaine structuré** | Fonctionnalité jeu vidéo complète, module Game Launcher Web/Desktop/.NET/Infra, pack d'assets 2D/spritesheet, pipeline d'asset 3D | **1 seul directeur du domaine** (`game-director`, `software-director`, `art-director` ou `3d-director`) qui ne mobilise que les spécialistes requis. |
| **Niveau 3 — Projet complexe multi-domaines** | Jeu 3D + launcher web/desktop + API .NET + DA + audio ; refonte transversale multi-équipes | **`project-router`** (orientation & contrats) → **directeur principal + directeurs collaborateurs strictement nécessaires** → `integration-specialist` → `qa-tester` → contrôle final `prompt-engineer`. |

### Taxonomie rapide des agents disponibles (zéro doublon)

- **Orientation & Orchestration (`mainAgent: true`) :** `prompt-engineer` (analyse/14 sections/conformité), `project-router` (routage inter-directeurs), `game-director` (jeux vidéo), `software-director` (web/logiciel/API/desktop/BDD/infra/DevOps/sécu), `art-director` (DA & production 2D), `3d-director` (production 3D).
- **Jeu Vidéo & Narration (15 sous `game-director` + 3 transverses) :** `game-architect`, `gameplay-developer`, `phaser-specialist`, `game-artist`, `asset-creator`, `game-ui-ux`, `game-feel-specialist`, `audio-designer`, `level-designer`, `game-balancer`, `game-systems-developer`, `game-designer`, `narrative-designer`, `world-builder`, `quest-designer` *(+ accès transverse à `qa-tester`, `performance-engineer`, `documentation-manager`)*.
- **Programmation, Desktop & Infrastructure (10 sous `software-director`) :** `software-architect`, `frontend-developer` *(Web React/Vite/Tailwind/Motion/Zustand)*, `tauri-desktop-engineer` *(Tauri 2 + Rust + IPC/FS/processus/packaging multi-OS)*, `backend-developer` *(Node.js/TS)*, `dotnet-backend-specialist` *(C# / ASP.NET Core / Identity / SignalR / EF Core / S3 / xUnit)*, `database-specialist` *(modélisation/SQL/index)*, `devops-engineer` *(Git/scripts de build)*, `infrastructure-engineer` *(Docker/Compose, PostgreSQL ops/backups, S3, CI/CD GitHub Actions, monitoring)*, `security-auditor` *(RO)*, `debugging-specialist`.
- **Création 2D (4 sous `art-director`) :** `concept-artist`, `2d-artist`, `sprite-animator`, `tileset-designer`.
- **Création 3D (6 sous `3d-director`) :** `3d-modeler`, `environment-artist`, `3d-rigger`, `3d-animator`, `texture-material-artist`, `technical-artist`.
- **Audio & VFX (4 sollicitables par `game`/`art`/`3d-director`) :** `vfx-artist`, `music-composer`, `sound-engineer`, `cinematic-designer`.
- **Transversaux (6 agents uniques sans copie) :** `code-reviewer` *(RO)*, `integration-specialist`, `asset-manager`, `qa-tester`, `performance-engineer`, `documentation-manager`.
- **Natifs Antigravity (4) :** `research` (exploration lecture seule), `browser` (UI web live), `image-generator` (création/édition d'images), `self`.

### Règles anti-gaspillage Agents
- Ne sollicite **jamais** deux agents sur une même responsabilité :
  - `backend-developer` (Node.js) **OU** `dotnet-backend-specialist` (C#/.NET) selon la stack backend — jamais les deux sur le même service.
  - `frontend-developer` (UI Web React) **vs** `tauri-desktop-engineer` (`src-tauri/` Rust & pont IPC Desktop) sur périmètres de fichiers disjoints.
  - `devops-engineer` (Git/scripts locaux) **vs** `infrastructure-engineer` (Docker Compose, PostgreSQL ops/backups, S3, GitHub Actions multi-stacks, monitoring) sans chevauchement de fichiers.
  - Ne lance pas `game-artist` ET `art-director` sur le même mini-brief ; ne lance pas `frontend-developer` ET `game-ui-ux` sur un même écran sans frontière nette.
- Réutilise systématiquement les rapports et faits déjà obtenus dans la conversation ou dans `.agents/reports/` ; **ne relance un agent que si le code, les entrées ou le périmètre ont réellement changé**.
- N'utilise le parallélisme que lorsque les sous-tâches sont réellement indépendantes, non triviales et portent sur des fichiers strictement disjoints.

---

## 4. Matrice de sélection des Skills par catégorie & anti-doublons (86 Skills globales + 9 Skills plugins actives)

Principe : **1 à 3 Skills maximum par sous-tâche**, lus directement via `read_file("~/.gemini/config/skills/<nom>/SKILL.md")` (insensible aux exclusions de budget de contexte de `<skills>`). Ne relis jamais un Skill déjà chargé et connu dans le contexte courant.

| Catégorie | Skills disponibles (sélectionner uniquement le strict nécessaire) | Règle anti-doublon |
| :--- | :--- | :--- |
| **Gouvernance & Coordination** | `prompt-engineer`, `multi-agent-coordination`, `router`, `game-docs`, `free-llm-router`, `graphify` | Lire `router` uniquement pour détecter un moteur de jeu ; `multi-agent-coordination` uniquement sur mission multi-agents. |
| **Architecture, Frontend Web & Desktop** | `software-architecture`, `typescript-expert`, `react-patterns`, `react-best-practices`, `web-design-guidelines`, `tauri-v2-rust`, `vite` | Utiliser `typescript-expert` pour Web/React/Vite/Tauri (`typescript-best-practices` est réservée à Phaser). `react-patterns` pour structure/hooks/état, `react-best-practices` pour perf/waterfalls/re-renders, `web-design-guidelines` pour revue UI/a11y/motion. Charger `tauri-v2-rust` uniquement dès que `src-tauri/` ou l'IPC Desktop est impliqué. |
| **Backend (.NET vs Node) & Données** | `aspnetcore-csharp`, `efcore-postgresql`, `signalr-realtime`, `backend-dev-guidelines`, `database-design-sql`, `postgres-best-practices` | Choisir **une seule** famille backend : `aspnetcore-csharp` (+ `efcore-postgresql` si BDD / `signalr-realtime` si WebSocket) pour C#/.NET, **ou** `backend-dev-guidelines` pour Node.js/Express. N'ajouter `postgres-best-practices` que sur PostgreSQL. |
| **Infrastructure, Docker & CI/CD** | `docker-expert`, `github-actions-ci`, `devops-ci-cd`, `git-advanced-workflows` | `docker-expert` pour Dockerfiles/Compose/réseaux/hardening ; `github-actions-ci` pour `.github/workflows/*.yml` (.NET, Vite, Playwright, Tauri matrix, GHCR) ; `devops-ci-cd` uniquement pour cadrage général d'environnement/release. |
| **Sécurité** | `api-security-best-practices`, `frontend-security-coder`, `cookie-debugging` *(plugin)* | Choisir backend (`api-security-best-practices`) ou frontend (`frontend-security-coder`) selon la couche auditée. |
| **Tests, Qualité & Debug** | `test-driven-development`, `vitest`, `playwright-e2e`, `playwright-cli`, `playwright-component-testing`, `playwright-trace`, `systematic-debugging`, `code-review-quality`, `modern-web-guidance` *(plugin)*, `chrome-devtools` *(plugin)*, `a11y-debugging` *(plugin)*, `debug-optimize-lcp` *(plugin)*, `memory-leak-debugging` *(plugin)*, `game-testing`, `game-performance`, `performance-optimization` | Ne jamais empiler les 4 skills Playwright : `playwright-e2e` pour suites `@playwright/test` E2E, `playwright-cli` pour navigation shell interactive, `playwright-component-testing` pour composants isolés, `playwright-trace` pour lire un `trace.zip`. Choisir `vitest` pour tests unitaires TS/React et `game-testing` uniquement pour jeux Phaser. |
| **Création 2D & Assets** | `2d-art-sprites-tilesets`, `create-game-assets`, `pixelfx`, `asset-management`, `game-ui-ux` | Ne charger `pixelfx` que pour VFX pixel art ; ne charger les skills Unity sprites (`manage-sprite-atlas`, `sprite-editor`, `2d-pixel-perfect`, `create-tile-palette-or-rule-tiles`) **que** sur un projet Unity. |
| **Création 3D** | `3d-modeling-environments`, `3d-uv-pbr-texturing`, `3d-rigging-animation`, `blender-technical-pipeline`, `shader-programming`, `threejs-scene-setup`, `threejs-gltf-loading`, `threejs-materials-lighting` | Charger uniquement l'étape 3D concernée (ex. ne pas lire `3d-rigging-animation` pour un bâtiment statique). |
| **Audio, VFX & Narration** | `audio-design`, `audio-production-mixing`, `vfx-cinematics-production`, `narrative-world-quests`, `dialogue-systems`, `visual-novel`, `camera-systems`, `game-feel` | `audio-production-mixing` pour création/mixage/droits ; `audio-design` pour code bus/ducking/moteur. |
| **Moteurs de jeu (charger 1 seul moteur !)** | **Phaser** (`phaser-core`, `phaser-arcade-physics`, `phaser-4-api`) · **PixiJS** (`pixijs-rendering` v8.23.0 officiel) · **Godot** (`godot-*`) · **Unity** (`unity-*` + plugin `unity` : `ui`, `create-2d-physics`, `physics-3d-collision`, `initialize-ai-navigation`, `audio-setup-mixers`, `optimize-audio`, `urp-postprocessing`, …) · **Unreal** (`unreal-*`) · **Roblox** (`roblox-*`) · **Autres** (`threejs-*`, `bevy-ecs`, `defold-core`, `love2d-core`, `pygame-core`, `ebitengine-game`) | **Ne jamais charger de Skills d'un autre moteur** (Phaser uniquement sur projets Phaser, PixiJS uniquement sur projets PixiJS). Sur Phaser 4, `phaser-core` + `phaser-arcade-physics` couvrent scènes/config/Arcade et `phaser-4-api` route à la demande vers les 25 autres modules officiels v4.2.1. Sur Unity, privilégier le skill plugin Unity le plus précis plutôt que d'empiler son équivalent global générique (`unity-physics` vs `create-2d-physics`/`physics-3d-collision`, `unity-navmesh` vs `initialize-ai-navigation`, `unity-tilemap-2d` vs `create-tile-palette-or-rule-tiles`). |
| **Genres & Systèmes jeu** | `game-design`, `level-design`, `procedural-gen`, `game-ai`, `ai-behavior-trees-utility-ai`, `input-systems`, `physics-tuning`, `save-systems`, `rpg`, `roguelike`, `card-game`, `platformer`, `tower-defense`, `puzzle`, `fps-shooter`, `survival-crafting`, `prototype-fast`, `game-jam`, `itch-publish`, `steam-publish` | Charger **uniquement** le genre actif du projet. |

---

## 5. Matrice de sélection intelligente des MCP (5 serveurs configurés)

Règle d'or : **si une commande locale (`read_file`, `run_command`, Python/Pillow, `tsc`, `npm test`) résout le besoin proprement et plus vite, ne pas solliciter de MCP.** Lorsque le MCP est nécessaire, lire **uniquement** le schéma JSON de l'outil précis appelé (`~/.gemini/antigravity/mcp/<serveur>/<outil>.json`) au lieu de lire tout le répertoire.

| Serveur MCP | Quand l'utiliser | Quand l'ÉVITER (alternative locale plus légère) | État / Précaution connue |
| :--- | :--- | :--- | :--- |
| `chrome-devtools` | Debug console/réseau, audit Lighthouse, traces performance, heap snapshots / fuites mémoire, inspection CSS/a11y sur page live | Lecture de code source, tests unitaires Node/Vitest, ou simple preview interactive utilisateur (préférer sous-agent `browser` ou `playwright-cli` pour E2E scriptés — **ne pas cumuler les 3 sur la même vérif**) | Actif (`chrome-devtools-plugin`). |
| `aseprite-ai-artist` | Édition/dessin pixel art direct dans une fenêtre Aseprite ouverte ou batch headless Aseprite | Assets SVG/UI vectoriels, contrôle dimensions/alpha (Python + Pillow local suffit), génération de concepts (`image-generator`) | Appeler `preflight` en 1er ; binaire `aseprite` absent du `PATH` par défaut → basculer sur Pillow/SVG sans boucle d'échecs. |
| `gladekit-mcp` | Manipulation directe d'une scène Unity ou Godot connectée au pont local (`8765` / `8766`) | Projets Phaser, Web, Node.js, Python, ou lecture/édition pure de fichiers `.cs`/`.gd` déjà accessibles sur disque | Nécessite Unity/Godot bridge actif ; inutile hors Unity/Godot. |
| `robloxstudio-mcp` | Projets Roblox Studio actifs (instances, scripts Luau, playtest, screenshots Studio) | Tout projet hors Roblox | **Doublon partiel avec `Roblox_Studio`** : privilégier `robloxstudio-mcp` (61 outils structurés) ; ne jamais solliciter les deux en double. |
| `Roblox_Studio` | Uniquement si l'utilisateur demande explicitement le pont officiel `mcp.bat` | Tout projet hors Roblox ou déjà géré par `robloxstudio-mcp` | 0 outil lazy exposé tant que le pont local n'est pas connecté. |

*(Note : `~/.gemini/antigravity/mcp/context7_context7/` est un dossier de schémas orphelin non déclaré dans `mcp_config.json` — ne pas tenter de l'appeler).*

---

## 6. Micro-bilan de décision (à appliquer avant exécution non triviale)

Pour toute tâche non triviale, synthétiser mentalement (ou en 4–6 lignes dans la section 10/11 du prompt amélioré) :
- **Complexité :** `Niveau 0 | 1 | 2 | 3`
- **Agents retenus (minimum utile) :** `<Direct | liste réduite>` — *Écartés/non sollicités : tous les autres*
- **Skills ciblés à lire :** `<1 à 3 skills max>` *(+ Skills déjà en contexte réutilisés)*
- **MCP requis :** `<Aucun | serveur exact + outil précis>`
- **Optimisation appliquée :** `<réutilisation existante / absence de parallélisme inutile / solution locale priorisée>`
