# Architecture Hiérarchique Complète des Agents Antigravity

Répertoire unique des agents personnalisés : `~/.gemini/config/agents/` (**48 agents personnalisés** sans doublon) + **4 agents natifs** (`research`, `browser`, `image-generator`, `self`) = **52 agents disponibles**.

## 1. Organigramme logique

```text
UTILISATEUR
|
+-- prompt-engineer [EXISTANT | mainAgent + subagent]
    |
    +-- project-router [NOUVEAU | mainAgent + subagent]
        |
        +-- game-director [EXISTANT | mainAgent + subagent]
        |   +-- Équipe Jeu Vidéo existante (14 spécialistes préservés) :
        |   |   game-architect, gameplay-developer, phaser-specialist, game-artist,
        |   |   asset-creator, game-ui-ux, game-feel-specialist, audio-designer,
        |   |   level-designer, game-balancer, qa-tester*, performance-engineer*,
        |   |   game-systems-developer, documentation-manager*
        |   +-- Équipe Game Design & Narration (4 nouveaux spécialistes) :
        |       game-designer, narrative-designer, world-builder, quest-designer
        |
        +-- software-director [NOUVEAU | mainAgent + subagent]
        |   +-- Équipe Programmation & Développement (7 nouveaux spécialistes) :
        |       software-architect, frontend-developer, backend-developer,
        |       database-specialist, devops-engineer, security-auditor [RO],
        |       debugging-specialist
        |
        +-- art-director [NOUVEAU | mainAgent + subagent]
        |   +-- Équipe Création 2D (4 nouveaux spécialistes) :
        |   |   concept-artist, 2d-artist, sprite-animator, tileset-designer
        |   +-- Sollicite également (sans duplication) :
        |       game-artist, asset-creator, game-ui-ux, image-generator [NATIF]
        |
        +-- 3d-director [NOUVEAU | mainAgent + subagent]
        |   +-- Équipe Création 3D (6 nouveaux spécialistes) :
        |       3d-modeler, environment-artist, 3d-rigger, 3d-animator,
        |       texture-material-artist, technical-artist
        |
        +-- Équipe Audio & VFX (4 nouveaux spécialistes — sollicitables par game/art/3d-director) :
        |   vfx-artist, music-composer, sound-engineer, cinematic-designer
        |
        +-- Équipe Transversale (3 nouveaux + 3 existants* réutilisés sans duplication) :
            code-reviewer [NOUVEAU | RO], integration-specialist [NOUVEAU],
            asset-manager [NOUVEAU], qa-tester [EXISTANT*],
            performance-engineer [EXISTANT*], documentation-manager [EXISTANT*]
```

> `[RO]` = lecture seule imposée par les outils autorisés (pas de `edit_file` ni `write_file`).  
> `*` = agent unique existant rattaché logiquement à l'équipe transversale sans aucun fichier dupliqué.

## 2. Frontières anti-redondance clés

| Paire d'agents proches | Frontière exacte |
| :--- | :--- |
| `prompt-engineer` vs `project-router` | `prompt-engineer` analyse la demande, vérifie les contradictions et rédige le cahier des charges 14 sections + valide la conformité finale. `project-router` classe les domaines, désigne le directeur principal et établit les relations inter-coordinateurs. |
| `game-architect` vs `software-architect` | `game-architect` conçoit l'architecture moteur de jeu (Phaser/scènes/simulation). `software-architect` conçoit l'architecture logicielle/web/API/desktop/BDD. |
| `game-ui-ux` vs `frontend-developer` | `game-ui-ux` conçoit HUD, menus in-game, inventaires et ergonomie manette. `frontend-developer` développe applications web/desktop/launchers (HTML/CSS/JS/TS/React + API). |
| `art-director` vs `game-artist` | `art-director` dirige la production 2D globale et pilote les 4 spécialistes 2D sur tous projets. `game-artist` intervient comme spécialiste DA jeu vidéo Phaser/lisibilité in-game. |
| `2d-artist` / `sprite-animator` vs `asset-creator` vs `asset-manager` | `2d-artist` crée l'art 2D ; `sprite-animator` crée les cycles et spritesheets animés ; `asset-creator` conditionne/emballe techniquement pour Phaser ; `asset-manager` tient l'inventaire global (2D+3D+audio), nommage, versions, doublons, références et licences. |
| `music-composer` vs `sound-engineer` vs `audio-designer` | `music-composer` compose thèmes/stems/transitions et garantit les droits ; `sound-engineer` crée/traite/mixe/spatialise/optimise le signal SFX & audio ; `audio-designer` écrit l'intégration moteur (Phaser/WebAudio, bus, événements). |
| `vfx-artist` vs `game-feel-specialist` | `vfx-artist` produit particules, shaders et spritesheets VFX 2D/3D (`pixelfx`, Niagara, shaders) ; `game-feel-specialist` orchestre le ressenti d'interaction (trauma shake, hit-stop, tweens, knockback). |
| `game-designer` vs `game-balancer` vs `level-designer` | `game-designer` spécifie boucles, mécaniques, règles et rôles conceptuels ; `game-balancer` calibre les formules, courbes et simulations chiffrées ; `level-designer` conçoit cartes, rythmes spatiaux et connectivité anti-softlock. |
| `code-reviewer` vs `security-auditor` vs `debugging-specialist` vs `qa-tester` | `code-reviewer` (RO) vérifie qualité/conventions/lisibilité ; `security-auditor` (RO) audite vulnérabilités/auth/dépendances ; `debugging-specialist` reproduit les bugs et trouve la cause racine ; `qa-tester` exécute compilations/tests automatisés/E2E et non-régression. |

## 3. Matrice de routage rapide (`project-router`)

| Type de projet | Directeur principal | Directeurs collaborateurs | Équipe transversale minimale |
| :--- | :--- | :--- | :--- |
| Script / outil CLI simple | `software-director` | — | `qa-tester` (si tests requis) |
| App web / API / SaaS / Desktop | `software-director` | `art-director` (si identité visuelle/icônes) | `integration-specialist`, `code-reviewer`, `security-auditor`, `qa-tester` |
| Jeu 2D (Phaser/Godot/Unity) | `game-director` | `art-director` (sprites/tilesets/DA), Audio/VFX selon besoin | `asset-manager`, `integration-specialist`, `qa-tester`, `performance-engineer` |
| Jeu 3D + launcher web | `game-director` | `3d-director`, `software-director`, `art-director`, Audio/VFX | `integration-specialist`, `asset-manager`, `code-reviewer`, `security-auditor`, `qa-tester`, `performance-engineer` |
| Pack graphique 2D / Spritesheet / Tileset | `art-director` | — | `asset-manager`, `qa-tester` |
| Modèle / personnage / décor 3D | `3d-director` | `art-director` (`concept-artist` si nouveau design) | `asset-manager`, `qa-tester` |
| Univers / Narration / Quêtes | `game-director` | `art-director` (si concepts associés) | `documentation-manager`, `qa-tester` |
