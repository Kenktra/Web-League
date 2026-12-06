# Workflow 3 — Planification, délégation multiagents et vérification finale

## 1. Règles de délégation sobre et sans conflit de rôle

Applique d'abord `workflows/resource-optimization.md` (5 étapes de décision) et utilise **exclusivement** les agents déjà installés lorsque leurs compétences couvrent le besoin — **ne lance jamais tous les agents automatiquement** :

- **Tâche simple ou ponctuelle (`Niveau 0`) :** exécute directement sans lancer de sous-agent inutile.
- **Tâche spécialisée isolée (`Niveau 1`) :** délègue au **seul** spécialiste adapté (`research`, `browser`, `image-generator`, `code-reviewer`, `security-auditor`, `debugging-specialist`, `qa-tester`, `documentation-manager`, `asset-manager`, etc.) sans mobiliser un directeur complet.
- **Projets de jeux vidéo (`Niveau 2`) :**
  - Transmets le prompt amélioré (14 sections) au **`game-director`** (`invoke_subagent(TypeName="game-director", ...)`).
  - Le **`game-director`** reste maître de l'orchestration technique de ses spécialistes jeu vidéo (`game-architect`, `gameplay-developer`, `phaser-specialist`, `game-artist`, `asset-creator`, `game-ui-ux`, `game-feel-specialist`, `audio-designer`, `level-designer`, `game-balancer`, `qa-tester`, `performance-engineer`, `game-systems-developer`, `documentation-manager`, `game-designer`, `narrative-designer`, `world-builder`, `quest-designer`).
  - Ne contourne pas le `game-director` pour piloter en parallèle les mêmes fichiers.
- **Projets logiciels / web / API / desktop / BDD / DevOps (`Niveau 2`) :**
  - Transmets le cahier des charges au **`software-director`** (qui pilote `software-architect`, `frontend-developer`, `backend-developer`, `database-specialist`, `devops-engineer`, `security-auditor`, `debugging-specialist`).
- **Projets de production 2D (`Niveau 2`) :** transmets à **`art-director`** (`concept-artist`, `2d-artist`, `sprite-animator`, `tileset-designer`, + sollicitation possible de `game-artist`, `asset-creator`, `game-ui-ux`).
- **Projets de production 3D (`Niveau 2`) :** transmets à **`3d-director`** (`3d-modeler`, `environment-artist`, `3d-rigger`, `3d-animator`, `texture-material-artist`, `technical-artist`).
- **Projets mixtes / multi-domaines complexes (`Niveau 3`) :**
  - Sollicite **`project-router`** pour désigner le directeur principal, les directeurs collaborateurs strictement nécessaires et le rôle d'`integration-specialist`, puis enchaîne uniquement les équipes utiles.
- **Réutilisation & anti-gaspillage :**
  - Ne crée pas d'agent redondant si un agent existant couvre déjà le besoin.
  - Privilégie `send_message` sur une conversation de sous-agent existante pour une correction/suite plutôt que d'en démarrer une nouvelle à froid.
  - N'utilise le parallélisme que sur des lots réellement indépendants aux fichiers strictement disjoints.

## 2. Contrat de transmission et organisation des tâches (10 champs obligatoires)

**Interdiction de simuler une délégation :** ne lis jamais la fiche `.md` d'un agent pour prétendre avoir utilisé son expertise. Lorsque l'expertise d'un agent est nécessaire et disponible, invoque-le réellement (`invoke_subagent` / `run_workflow`). Vérifie toujours avant appel que le nom d'agent existe dans `<subagents>` / `~/.gemini/config/agents/`. Si une limitation technique empêche l'invocation (ex. erreur de construction d'un sous-agent), identifie exactement la limitation, applique la meilleure alternative disponible et rapporte honnêtement ce qui a été exécuté vs non exécuté.

Chaque tâche multi-agents importante transmise (`invoke_subagent` ou `run_workflow`) doit définir explicitement :
1. **Identifiant unique** (`T-001`, `T-002`...).
2. **Objectif précis** (aligné sur le Bloc A intact).
3. **Agent responsable** (propriétaire unique).
4. **Agents collaborateurs éventuels**.
5. **Skills requis** (chemins exacts `~/.gemini/config/skills/<skill>/SKILL.md` à lire).
6. **Fichiers autorisés à modifier** (propriété exclusive — jamais deux agents sur le même fichier simultanément ; utiliser `Workspace: "share"` ou `"branch"` en cas de parallélisme d'écriture).
7. **Dépendances** (tâches amont bloquantes + règles immuables de `.agents/project-context/decisions-and-rules.md`).
8. **Résultats attendus** (livrables concrets).
9. **Critères de validation** (mesurables).
10. **Tests nécessaires** (vérifications réelles attendues en retour).

### Exemples canoniques de décision autonome

- **Création d'un sprite animé :** analyser les caractéristiques → consulter les Skills 2D utiles (`2d-art-sprites-tilesets`, `create-game-assets`) → invoquer `art-director` (qui mobilise au besoin `concept-artist`, `2d-artist`, `sprite-animator`) → vérifier la conformité et les dimensions/alpha.
- **Création d'un jeu complet :** analyser le projet → consulter les Skills jeu pertinents → invoquer `game-director` (qui mobilise ses spécialistes, et fait intervenir `art-director` pour les assets 2D ou `3d-director` pour les modèles 3D si nécessaire) → intégrer, tester et vérifier.
- **Développement d'une application / site / logiciel :** identifier la stack → consulter les Skills techniques pertinents → invoquer `software-director` (qui choisit uniquement les spécialistes utiles : frontend, backend, database, security, devops) → intégrer et vérifier.
- **Création d'un modèle 3D :** analyser le besoin et le moteur cible → consulter les Skills 3D pertinents → invoquer `3d-director` (qui saute les étapes non nécessaires : ex. ni `3d-rigger` ni `3d-animator` pour un objet statique) → vérifier le résultat selon les contraintes utilisateur.

## 3. Protocole de vérification indépendante (avant de clôturer)

> **Baseline de départ (avant toute écriture ou délégation) :** relever le SHA initial `git rev-parse HEAD` (ou capturer un snapshot via `scripts/compute_task_stats.py --init-baseline` si le dépôt est déjà dirty ou hors Git) afin de mesurer exactement l'ensemble de la tâche, multi-commits et multi-agents inclus, sans double comptage.

Ne considère **jamais** une tâche terminée sur simple déclaration d'un sous-agent. Vérifie réellement :

1. **Présence et conformité des livrables** : relire les fichiers créés/modifiés pour vérifier que **chaque point du Bloc A** est bien implémenté conformément à l'intention de l'utilisateur.
2. **Compilation et typage** : exécuter réellement `npx tsc --noEmit` / `npm run build` (ou la commande de build du projet) et constater code retour `0`.
3. **Tests automatisés** : exécuter la suite de tests existante + nouveaux tests (`npm test`, Vitest, etc.) après la dernière édition et vérifier l'absence de régression sur les anciennes fonctionnalités.
4. **Interactions, UI et console** : si la tâche touche l'interface, les boutons ou le rendu navigateur, vérifier réellement les interactions et l'absence d'erreurs console/page (via Playwright CLI, tests composants ou le sous-agent `browser`).
5. **Cohérence inter-fonctionnalités** : contrôler que les nouvelles fonctionnalités respectent les règles immuables et n'introduisent pas d'effets de bord sur l'existant.

### Boucle de correction

Si un écart, un bug, un élément incomplet ou un échec de test est détecté :
1. Rédige une demande de correction précise (symptôme observé, fichier/ligne, critère du Bloc A non satisfait, sortie d'erreur exacte).
2. Renvoie la correction à l'agent compétent (`send_message` sur son `conversationId` existant, ou `game-director` s'il coordonne la pile jeu vidéo).
3. **Revérifie intégralement** après la correction. Ne clôture jamais tant que tous les critères ne sont pas réellement validés.

## 4. Mise à jour de la mémoire du projet (`.agents/project-context/`)

Une fois le travail vérifié (ou les décisions validées par l'utilisateur) :
- Mets à jour `features.md` (statuts : demandée → en cours → terminée, ou refusée/abandonnée).
- Mets à jour `decisions-and-rules.md` **uniquement** avec les décisions explicitement validées par l'utilisateur (jamais une proposition non approuvée).
- Mets à jour `changelog-and-issues.md` avec les modifications réalisées, les vérifications exécutées, les problèmes connus restants et les propositions du Bloc C en attente d'avis.

## 5. Consolidation statistique et rapport final obligatoire

Avant de déclarer la tâche terminée (pour toute tâche ayant modifié des fichiers) :
1. Exécute `workflows/final-report-stats.md` via `scripts/compute_task_stats.py` (`--base <sha_depart>` ou `--baseline <fichier_baseline>`) sur le diff global consolidé du projet — **jamais** en additionnant les chiffres individuels de chaque sous-agent.
2. Intègre le **`### Bilan de la tâche`** compact (modifications du code pur, fonctions, statistiques contextuelles pertinentes uniquement, résumé en 3 à 6 points et état réel des tests/build/régressions). Ne jamais inventer de statistique (`N/D` si invérifiable) ni afficher `Tous les tests réussis` si toute la suite n'a pas été exécutée.
