# Agent Responsibilities & File Ownership

> Règle absolue : **deux agents actifs en parallèle ne doivent JAMAIS modifier le même fichier.**

## Matrice d'attribution du projet

| Agent | Coordinateur | Rôle sur ce projet | Fichiers / Dossiers autorisés (ÉCRITURE EXCLUSIVE) | Fichiers en LECTURE SEULE | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `<ex. software-architect>` | `software-director` | Architecture & contrats | `docs/architecture.md`, `src/shared/contracts/` | Tout le reste | `ready` |
| `<ex. frontend-developer>` | `software-director` | UI Web & client API | `src/client/**` | `src/shared/contracts/`, `src/server/**` | `pending` |
| `<ex. backend-developer>` | `software-director` | API REST & services | `src/server/**` | `src/shared/contracts/`, `db/migrations/` | `pending` |
| `<ex. code-reviewer>` | `software-director` | Relecture qualité | **AUCUN (lecture seule)** | Tout le dépôt | `pending` |

## Fichiers partagés sensibles (accès séquencé ou propriétaire unique)
- `package.json` → propriétaire unique : `<agent / directeur>`
- `.agents/coordination/integration-contracts.md` → propriétaire unique : `<architecte / integration-specialist>`
- `.agents/project-context/decisions-and-rules.md` → réservé à `prompt-engineer` **uniquement après accord explicite utilisateur**.
