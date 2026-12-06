# Project Overview — Coordination Multi-Agents

> Source de vérité produit & règles validées : `.agents/project-context/decisions-and-rules.md` (prioritaire sur ce fichier).

## 1. Identité du projet
- **Nom :** `<Nom du projet>`
- **Type de projet :** `Jeu 2D | Jeu 3D | Web | Logiciel/Desktop | Graphique 2D | Production 3D | Mixte`
- **Stack / Moteur cible :** `<ex. TypeScript, Phaser 3.90, React 19, Node.js, PostgreSQL, Three.js>`
- **Statut global :** `initialisation | en cours | intégration | qa | livré`

## 2. Orientation inter-coordinateurs (`project-router`)
- **Directeur principal :** `<game-director | software-director | art-director | 3d-director>`
- **Directeurs collaborateurs :** `<liste ou Aucun>`
- **Équipes transversales actives :** `<integration-specialist, qa-tester, code-reviewer, security-auditor, performance-engineer, asset-manager, documentation-manager>`

## 3. Objectifs actifs (résumé fidèle du Bloc A)
- [ ] `<Exigence 1>`
- [ ] `<Exigence 2>`

## 4. Jalons clés
| Jalon | Propriétaire | Statut | Critère de validation |
| :--- | :--- | :--- | :--- |
| Architecture & contrats figés | `software-architect` / `game-architect` | `pending` | Contrats validés + `tsc --noEmit` |
| Production parallèle modules/assets | Directeurs concernés | `pending` | Toutes tâches `completed` |
| Intégration & contrôles transversaux | `integration-specialist` / `qa-tester` | `pending` | Build + tests + revue verts |
| Validation conformité Bloc A | `prompt-engineer` | `pending` | 100 % Bloc A vérifié |
