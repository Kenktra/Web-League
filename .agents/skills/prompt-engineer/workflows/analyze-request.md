# Workflow 1 — Analyse approfondie et gestion des contradictions

Exécute cette procédure **avant** de rédiger le prompt amélioré ou de déclencher tout agent.

## 1. Grille d'analyse en 10 points

1. **Lire l'intégralité de la demande** : relever chaque exigence explicite et implicite sans rien tronquer.
2. **Identifier le résultat attendu** : quel état observable l'utilisateur veut-il obtenir à la fin ?
3. **Séparer objectifs principaux et secondaires** : cœur de la demande vs détails complémentaires.
4. **Recenser les contraintes techniques** : stack, versions épinglées (`package.json`, `tsconfig.json`, schéma BDD, moteur Phaser/Web), environnement OS, sécurité, compatibilité.
5. **Vérifier les règles établies du projet** : lire `<workspace>/.agents/project-context/decisions-and-rules.md`, `features.md`, `changelog-and-issues.md`, ainsi que les `README.md` / `ARCHITECTURE.md` / `AGENTS.md` présents.
6. **Consulter les fichiers réels concernés** : lire les modules, routes, composants UI, constantes et tests existants avant de supposer leur état. Ne jamais se fier uniquement au dernier message si des décisions antérieures de la conversation s'appliquent.
7. **Détecter les contradictions** : comparer la nouvelle demande avec les règles validées, l'existant dans le code et les décisions précédentes.
8. **Détecter les informations manquantes** : paramètres non précisés, cas limites, comportements d'erreur, impacts multi-utilisateurs ou de persistance.
9. **Évaluer les risques de régression** : fonctionnalités existantes, contrats d'API/Socket/événements, tests unitaires ou d'intégration susceptibles d'être cassés.
10. **Sélectionner les agents et Skills existants** : identifier quels agents déjà présents (`game-director`, sous-agents gamedev, `research`, `browser`, `image-generator`, `self`) et quels Skills installés dans `~/.gemini/config/skills/` doivent intervenir, sans créer d'agent superflu.

## 2. Classification obligatoire des écarts et contradictions

Pour chaque point qui recoupe une règle ou fonctionnalité existante, classe-le explicitement dans une seule catégorie :

| Catégorie | Définition | Action requise |
| :--- | :--- | :--- |
| **Contradiction véritable** | La demande s'oppose à une règle validée ou à une fonctionnalité existante et l'intention n'est pas clairement tranchée. | **Stopper sur ce point et poser une question précise à l'utilisateur** (avec options claires). Ne jamais trancher seul. |
| **Modification volontaire** | L'utilisateur demande explicitement de changer ou remplacer une règle/fonctionnalité existante. | Confirmer l'impact dans le plan (et mettre à jour `decisions-and-rules.md` une fois validé/exécuté). |
| **Nouvelle fonctionnalité** | Ajout orthogonal qui ne remet pas en cause les règles existantes. | Intégrer dans la section « Fonctionnalités à ajouter » et vérifier ses interactions. |
| **Précision sur l'existant** | Détail ou cas limite qui affine une fonctionnalité déjà définie sans la contredire. | Intégrer dans « Fonctionnalités à modifier » ou « Contraintes techniques » (Bloc B). |
| **Règle inchangée** | Invariant du projet à préserver impérativement. | Inscrire dans la section « Règles à ne pas modifier ». |

## 3. Si `<workspace>/.agents/project-context/` n'existe pas encore

- Vérifie si le projet possède déjà une autre documentation de décisions (ex. `docs/`, `ARCHITECTURE.md`, `GDD.md`).
- Propose d'initialiser `<workspace>/.agents/project-context/` à partir des modèles de `~/.gemini/config/skills/prompt-engineer/project-context/` (ou initialise-le en mode `auto` uniquement pour les faits observés dans le dépôt, sans inventer de décisions non validées).
