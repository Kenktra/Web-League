# Mémoire de Projet (`project-context/`) — Modèle réutilisable

Ce dossier contient les modèles standards de mémoire de projet utilisés par `prompt-engineer` et les autres agents d'Antigravity.

## Convention par projet

Dans chaque projet (jeu vidéo, application web, logiciel, API, etc.), copier ces fichiers dans :

```text
<racine-du-projet>/.agents/project-context/
├── README.md
├── features.md
├── decisions-and-rules.md
└── changelog-and-issues.md
```

## Règles de gouvernance

- **Consulter avant d'agir :** `prompt-engineer` (et tout agent coordinateur) lit ces fichiers avant chaque nouvelle tâche importante pour détecter les contradictions et protéger les règles validées.
- **Validation obligatoire :** Aucune proposition du Bloc C ne doit être inscrite comme « Décision validée » sans accord explicite de l'utilisateur.
- **Un fait, une source :** Les décisions validées vivent dans `decisions-and-rules.md`, le cycle de vie des fonctionnalités dans `features.md`, l'historique et les risques/problèmes connus dans `changelog-and-issues.md`.
