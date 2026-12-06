# Pipelines de Production Adaptatifs

Règle d'or : **n'active que les étapes strictement nécessaires à la demande réelle.** Un prop statique ne passe ni par `3d-rigger` ni par `3d-animator` ; une icône isolée ne passe pas par `sprite-animator` ; un script utilitaire de 80 lignes ne mobilise pas toute l'équipe logicielle.

---

## 1. Pipeline de production 2D

```text
DEMANDE (Bloc A validé)
  |
  v
art-director (verrouillage DA, palette, grille, formats)
  |
  v
[SI nouveau sujet / design complexe] concept-artist (variantes, turnarounds, prompts image-generator)
  |
  +--------------------------------------+
  |                                      |
  v                                      v
2d-artist (sprites, props, UI, décors)   tileset-designer (grilles, autotiling, transitions)
  |
  v
[SI animé] sprite-animator (cycles, ancres constantes, spritesheets, métadonnées)
  |
  v
[SI jeu Phaser / atlas technique] asset-creator (normalisation Phaser, QA alpha)
  |
  v
asset-manager (inventaire, nommage, SHA256 doublons, licences)
  |
  v
qa-tester / art-director (contrôle visuel + dimensions/alpha/alignement)
  |
  v
integration-specialist / coordinateur cible (intégration moteur ou web)
```

---

## 2. Pipeline de production 3D

```text
DEMANDE (Bloc A + contraintes moteur/budget)
  |
  v
3d-director (fiche technique : axes, échelle, LOD, poly/VRAM budget, format)
  |
  v
[SI nouveau design] art-director -> concept-artist (turnarounds orthogonaux)
  |
  +------------------------------------+
  |                                    |
  v                                    v
3d-modeler (personnage/prop/arme)      environment-artist (kit modulaire / décor)
  |                                    |
  +-----------------+------------------+
                    |
                    v
         === JALON GEL GÉOMÉTRIQUE === (bloquant)
                    |
        +-----------+-----------+
        | (parallèle possible)  |
        v                       v
texture-material-artist     [SI animé] 3d-rigger
(UV, baking, PBR, ORM)      (squelette, IK/FK, skinning, tests déformation)
        |                       |
        |                       v
        |              === JALON GEL ARMATURE === (bloquant)
        |                       |
        |                       v
        |                   [SI animé] 3d-animator
        |                   (cycles, clips NLA, marqueurs d'événements)
        |                       |
        +-----------+-----------+
                    |
                    v
technical-artist (bpy, LODs, collisions, shaders, export glTF/FBX, contrôle technique)
                    |
                    v
asset-manager (inventaire, versions, licences, références)
                    |
                    v
qa-tester / performance-engineer (import moteur, poly/VRAM/FPS)
                    |
                    v
integration-specialist / coordinateur cible (INTÉGRATION)
```

---

## 3. Pipeline de production logicielle (Web / API / Desktop / CLI)

```text
DEMANDE
  |
  v
prompt-engineer (analyse 10 points, 14 sections, A/B/C, validation)
  |
  v
project-router -> software-director
  |
  v
[SI multi-modules / structurant] software-architect (architecture + contrats d'interface figés)
  |
  v
DÉCOMPOSITION EN TÂCHES (fichiers disjoints + contrats verrouillés)
  |
  +-------------------------+-------------------------+
  | (parallèle après        |                         |
  |  contrats figés)        v                         v
  v                    database-specialist       [SI CI/Docker/scripts]
frontend-developer     (schéma, index,           devops-engineer
(UI, état, client API)  migrations sûres)        (CI/CD, env, build)
  |                         |                         |
  |                         v                         |
  |                    backend-developer              |
  |                    (API, services, auth,          |
  |                     validation, repos)            |
  +-------------+-----------+-------------------------+
                |
                v
      integration-specialist (assemblage, contrats, build global)
                |
        +-------+-------+
        | (parallèle RO)|
        v               v
  code-reviewer   security-auditor
        |               |
        +-------+-------+
                |
    [SI anomalies -> retour aux développeurs propriétaires + contre-vérification]
                |
                v
            qa-tester (compilation, tests unitaires/intégration/E2E/UI réels)
                |
                v
      software-director -> prompt-engineer (VALIDATION FINALE Bloc A)
```

---

## 4. Pipeline Audio, VFX & Cinématiques (transversal)

- **Audio :** `Demande → music-composer (compositions/stems/droits) || sound-engineer (SFX/mixage/LUFS/spatialisation) → audio-designer (intégration moteur/bus) → asset-manager → qa-tester`.
- **VFX :** `Demande → art-director (DA) → vfx-artist (particules/pixelfx/shaders) → game-feel-specialist (timing/hit-stop/shake) → performance-engineer (budget GPU/overdraw) → asset-manager`.
- **Cinématiques :** `narrative-designer (dialogues/flags) + world-builder → cinematic-designer (shot list + timeline + contrat skip) → [animateurs 2D/3D + vfx-artist + music-composer + sound-engineer] → integration-specialist → qa-tester (lecture complète + test skip)`.
