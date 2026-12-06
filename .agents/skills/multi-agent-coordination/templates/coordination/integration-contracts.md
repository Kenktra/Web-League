# Integration Contracts

> Contrats d'interface figés entre modules et entre domaines. Toute modification post-verrouillage exige notification du coordinateur et des consommateurs.

## 1. Contrats API (Frontend ↔ Backend)
| Endpoint | Méthode | Auth / Rôle | Request Schema | Response Schema (200/201) | Codes d'erreur | Producteur | Consommateur |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/v1/...` | `GET/POST` | `<public / bearer>` | `<type/DTO>` | `<type/DTO>` | `400, 401, 403, 404` | `backend-developer` | `frontend-developer` |

## 2. Contrats Données (Backend ↔ Base de données)
- **SGBD :** `<PostgreSQL | MySQL | SQLite>`
- **Migrations / Schéma de référence :** `<chemin>`
- **Contraintes critiques :** `<clés étrangères, index uniques, politique de suppression>`

## 3. Contrats Assets & Moteur (Art 2D / 3D / Audio ↔ Moteur)
| Clé logique | Chemin fichier | Type | Spécifications techniques (`frameW×H`, `axes`, `sampleRate`, `clips`) | Producteur | Consommateur |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `<ex. hero_walk>` | `assets/sprites/hero-walk.png` | `spritesheet` | `48x48`, 8 frames, 12 FPS, anchor `(24,46)` | `sprite-animator` | `phaser-specialist` |

## 4. Contrats Événements / Dialogues / Quêtes
| Identifiant / Flag | Type | Producteur | Consommateur(s) | Persistant en sauvegarde |
| :--- | :--- | :--- | :--- | :--- |
| `<ex. quest.bridge_repaired>` | `boolean` | `quest-designer` | `narrative-designer`, `level-designer` | `Oui` |
